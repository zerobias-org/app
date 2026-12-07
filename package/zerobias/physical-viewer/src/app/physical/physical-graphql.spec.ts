import { describe, it, expect } from 'vitest';
import {
  PHYSICAL_FILE_QUERY, PHYSICAL_LEVEL_TEMPLATE, PHYSICAL_LOCATE_TEMPLATE, fillQueryTemplate, flattenPhysicalLevel, plansFromLocate,
  toPhysicalSourceRecord,
} from './physical-graphql';

const T3 = 'zerobias_zerobias_base_schema_';

// Shaped like the new physical schema's flat `drawables` (trimmed): parents come from `_via`; rows directly on the
// plan carry `_Canvas_planPosition`, nested rows `_Drawable_placement`.
const plan: any = {
  id: 'plan-a/floorplan',
  name: 'PLAN A',
  drawables: [
    {
      _via: [], id: 'plan-a/space/open-area', spaceType: 'ROOM',
      metadata: { objectId: 'obj-open', className: 'DynamicPhysicalSpace' },
      _Canvas_planPosition: { x: 537, y: 553, width: 900, height: 600 }, _Drawable_placement: null,
    },
    {
      _via: ['plan-a/space/open-area'], id: 'plan-a/space/kitchen', spaceType: 'ZONE',
      metadata: { objectId: 'obj-kitchen', className: 'DynamicPhysicalSpace' },
      _Canvas_planPosition: null, _Drawable_placement: { x: 12.4, y: 0, z: null, unit: 'FOOT' },
    },
    {
      _via: ['plan-a/space/open-area', 'plan-a/space/kitchen'], id: 'plan-a/object/sink', kind: 'FIXTURE',
      metadata: { objectId: 'obj-sink', className: 'DynamicPhysicalAsset' },
      _Drawable_placement: { x: 2, y: 3, unit: 'FOOT' },
    },
    {
      _via: ['plan-a/space/open-area'], id: 'plan-a/opening/front-door', entryType: 'DOOR', operation: 'SWING',
      metadata: { objectId: 'obj-door', className: 'DynamicPhysicalOpening' },
      _Drawable_placement: { x: 10, y: -0.5, unit: 'FOOT' },
      connects: [{ id: 'plan-a/space/open-area', _PhysicalOpening_spaceAccess: { side: 'INSIDE', hinge: 'LEFT', swing: 'INWARD' } }],
    },
  ],
};

describe('physical GraphQL query templates', () => {
  it('match the catalog queries: ids as ${…} placeholders in the text', () => {
    expect(PHYSICAL_LOCATE_TEMPLATE).toContain('Drawable(id: "${objectSourceId}")');
    expect(PHYSICAL_LOCATE_TEMPLATE).toContain('canvases(_transitive: true)');
    expect(PHYSICAL_LEVEL_TEMPLATE).toContain('FloorPlan(id: "${planSourceId}")');
    expect(PHYSICAL_LEVEL_TEMPLATE).toContain('drawables(_transitive: true)');
    expect(PHYSICAL_FILE_QUERY).toContain('File(id: $fileSourceId)');
  });

  it('fill each placeholder with its value, escaped for a GraphQL string', () => {
    const filled = fillQueryTemplate(PHYSICAL_LOCATE_TEMPLATE, { objectSourceId: 'plan-a/object/"sink"' });
    expect(filled).toContain('Drawable(id: "plan-a/object/\\"sink\\"")');
    expect(filled).not.toContain('${');
  });

  it('fill a placeholder with no value as empty', () => {
    const filled = fillQueryTemplate(PHYSICAL_LEVEL_TEMPLATE, { planSourceId: 'plan-a/floorplan' });
    expect(filled).toContain('FloorPlan(id: "plan-a/floorplan")');
    expect(filled).toContain('# File(id: "")');
  });
});

describe('flattenPhysicalLevel', () => {
  it('returns one record per source id', () => {
    const records = flattenPhysicalLevel(plan);
    expect([...records.keys()].sort()).toEqual([
      'plan-a/object/sink', 'plan-a/opening/front-door', 'plan-a/space/kitchen', 'plan-a/space/open-area',
    ]);
    const kitchen = records.get('plan-a/space/kitchen')!;
    expect(kitchen.objectId).toBe('obj-kitchen');
    expect(kitchen.className).toBe('DynamicPhysicalSpace');
  });

  it('takes each row\'s parent from the last id in its _via', () => {
    const records = flattenPhysicalLevel(plan);
    expect(records.get('plan-a/object/sink')!.node['placedIn']).toEqual({ id: 'plan-a/space/kitchen' });
    expect(records.get('plan-a/space/kitchen')!.node['placedIn']).toEqual({ id: 'plan-a/space/open-area' });
    expect(records.get('plan-a/opening/front-door')!.node['placedIn']).toEqual({ id: 'plan-a/space/open-area' });
  });

  it('leaves a row directly on the plan without a parent', () => {
    expect(flattenPhysicalLevel(plan).get('plan-a/space/open-area')!.node['placedIn']).toBeUndefined();
  });

  it('merges a row that comes back twice, first non-null wins', () => {
    const twice = { ...plan, drawables: [...plan.drawables, { _via: [], id: 'plan-a/space/kitchen', _Canvas_planPosition: { x: 899, y: 551, width: 452, height: 398 } }] };
    const kitchen = flattenPhysicalLevel(twice).get('plan-a/space/kitchen')!.node;
    expect(kitchen['_Drawable_placement']).toEqual({ x: 12.4, y: 0, z: null, unit: 'FOOT' });
    expect(kitchen['_Canvas_planPosition']).toEqual({ x: 899, y: 551, width: 452, height: 398 });
    expect(kitchen['placedIn']).toEqual({ id: 'plan-a/space/open-area' });
  });

  it('reads _via entries given as { id } too', () => {
    const records = flattenPhysicalLevel({ id: 'p', drawables: [{ _via: [{ id: 'room' }], id: 'desk' }] });
    expect(records.get('desk')!.node['placedIn']).toEqual({ id: 'room' });
  });
});

describe('toPhysicalSourceRecord', () => {
  const records = flattenPhysicalLevel(plan);

  it('turns placement into the placedIn link document', () => {
    const kitchen = toPhysicalSourceRecord(records.get('plan-a/space/kitchen')!.node, 'plan-a/floorplan');
    expect(kitchen.placedIn).toEqual({ id: 'plan-a/space/open-area', [T3 + 'placement']: { x: 12.4, y: 0, z: null, unit: 'FOOT' } });
    expect(kitchen.plans).toBeUndefined();
    expect(kitchen.spaceType).toBe('ZONE');
    expect(kitchen.metadata).toBeUndefined();
    expect(kitchen._via).toBeUndefined();
    expect(kitchen._Drawable_placement).toBeUndefined();
  });

  it('turns plan position into the plans link document for a row on the plan', () => {
    const room = toPhysicalSourceRecord(records.get('plan-a/space/open-area')!.node, 'plan-a/floorplan');
    expect(room.placedIn).toBeUndefined();
    expect(room.plans).toEqual([{ id: 'plan-a/floorplan', [T3 + 'planPosition']: { x: 537, y: 553, width: 900, height: 600 } }]);
    expect(room._Canvas_planPosition).toBeUndefined();
  });

  it('carries the door side on each connected space', () => {
    const door = toPhysicalSourceRecord(records.get('plan-a/opening/front-door')!.node, 'plan-a/floorplan');
    expect(door.connects).toEqual([{ id: 'plan-a/space/open-area', [T3 + 'spaceAccess']: { side: 'INSIDE', hinge: 'LEFT', swing: 'INWARD' } }]);
  });
});

describe('plansFromLocate', () => {
  it('keeps the nearest plans: the smallest _depth', () => {
    const located: any = {
      metadata: { objectId: 'obj-sink' },
      canvases: [
        { _depth: 3, id: 'plan-a/floorplan', name: 'Plan A', level: '1', metadata: { objectId: 'obj-plan' } },
        { _depth: 5, id: 'site/overview', name: 'Site', metadata: { objectId: 'obj-site' } },
      ],
    };
    expect(plansFromLocate(located)).toEqual([{ id: 'plan-a/floorplan', objectId: 'obj-plan', name: 'Plan A', level: '1' }]);
  });

  it('lists every floor of a space that spans several, once each', () => {
    const located: any = {
      canvases: [
        { _depth: 1, id: 'tower/level-1', name: 'Level 1', level: '1', metadata: { objectId: 'obj-l1' } },
        { _depth: 1, id: 'tower/level-2', name: 'Level 2', level: '2', metadata: { objectId: 'obj-l2' } },
        { _depth: 1, id: 'tower/level-1', name: 'Level 1', level: '1', metadata: { objectId: 'obj-l1' } },
      ],
    };
    expect(plansFromLocate(located).map((p) => p.id)).toEqual(['tower/level-1', 'tower/level-2']);
  });

  it('is empty when the object is on no plan', () => {
    expect(plansFromLocate({ id: 'x', canvases: [] } as any)).toEqual([]);
    expect(plansFromLocate({ id: 'x' } as any)).toEqual([]);
  });
});
