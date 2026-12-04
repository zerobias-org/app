import { describe, expect, it } from 'vitest';

import { RoomItem, RoomLayout, emptyLayout, linkItem, toSceneLevel } from './room-layout';

const T3 = 'zerobias_zerobias_base_schema_';

const item = (over: Partial<RoomItem> = {}): RoomItem => ({
  id: 'i1', label: 'Thing', specId: null, assetTag: null, x: 5, y: 5, width: 2, depth: 4, height: 3, yaw: 0,
  confidence: 'high', photos: [], notes: '', ...over,
});

const layoutWith = (over: Partial<RoomLayout>): RoomLayout => ({ ...emptyLayout(), ...over });

describe('toSceneLevel', () => {
  it('places an unrotated item by its top-left corner', () => {
    const level = toSceneLevel(layoutWith({ items: [item()] }));
    expect(level.PhysicalAsset[0].placedIn[T3 + 'placement']).toMatchObject({ x: 4, y: 3, yaw: 0, unit: 'FOOT' });
  });

  it('keeps the centre when the item is rotated 90°', () => {
    const p = toSceneLevel(layoutWith({ items: [item({ yaw: 90 })] })).PhysicalAsset[0].placedIn[T3 + 'placement'];
    // Corner + the rotated half-size (width along +y, depth along -x) lands back on the centre.
    const a = Math.PI / 2;
    expect(p.x + (1 * Math.cos(a) - 2 * Math.sin(a))).toBeCloseTo(5);
    expect(p.y + (1 * Math.sin(a) + 2 * Math.cos(a))).toBeCloseTo(5);
  });

  it('puts the room on the plan at the origin, 12 px per foot', () => {
    const level = toSceneLevel(layoutWith({ room: { name: 'R', width: 10, depth: 12, height: 9 } }));
    expect(level.FloorPlan[0].spaces[0][T3 + 'planPosition']).toEqual({ x: 0, y: 0, width: 120, height: 144 });
    expect(level.PhysicalSpace[0].extent).toMatchObject({ width: 10, depth: 12, height: 9 });
  });

  it('sets a door into its wall', () => {
    const level = toSceneLevel(layoutWith({
      room: { name: 'R', width: 10, depth: 12, height: 9 },
      openings: [{ id: 'd', type: 'DOOR', wall: 'E', offset: 2, width: 3.5 }],
    }));
    const door = level.PhysicalOpening[0];
    expect(door.extent).toMatchObject({ width: 0.5, depth: 3.5 });
    expect(door.placedIn[T3 + 'placement']).toMatchObject({ x: 9.75, y: 2 });
  });
});

describe('linkItem', () => {
  it('takes the spec size and keeps position', () => {
    const linked = linkItem(item(), 'bed');
    expect(linked).toMatchObject({ specId: 'bed', width: 3.3, depth: 7.5, height: 2.5, x: 5, y: 5 });
  });

  it('unlinks without changing the size', () => {
    expect(linkItem(item({ specId: 'bed' }), null)).toMatchObject({ specId: null, width: 2, depth: 4 });
  });
});

describe('parseLayoutJson', () => {
  it('fills ids and defaults on a raw rough-in', async () => {
    const { parseLayoutJson } = await import('./room-layout');
    const layout = parseLayoutJson(JSON.stringify({
      room: { name: 'R', width: 12, depth: 14, height: 9 },
      openings: [{ type: 'WINDOW', wall: 'E', offset: 3, width: 6 }],
      items: [{ label: 'Bed', specId: 'bed', x: 6, y: 4, width: 3.3, depth: 7.5, height: 2.5, yaw: -90 }, { specId: 'nope', x: 1, y: 1 }],
    }));
    expect(layout.openings[0]).toMatchObject({ id: 'opening-1', type: 'WINDOW', wall: 'E' });
    expect(layout.items[0]).toMatchObject({ id: 'item-1', specId: 'bed', yaw: 270, confidence: 'medium' });
    expect(layout.items[1]).toMatchObject({ id: 'item-2', specId: null, label: 'Item 2' });
  });

  it('reads a downloaded { layout, physical } file', async () => {
    const { parseLayoutJson } = await import('./room-layout');
    const layout = parseLayoutJson(JSON.stringify({ layout: emptyLayout(), physical: {} }));
    expect(layout.room.name).toBe('Patient room');
  });

  it('rejects something that is not a layout', async () => {
    const { parseLayoutJson } = await import('./room-layout');
    expect(() => parseLayoutJson('{"hello":1}')).toThrow(/room layout/);
  });
});
