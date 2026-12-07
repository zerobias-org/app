import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ZerobiasClientApiService } from '@zerobias-com/zerobias-angular-client';
import { ZerobiasClientOrgId } from '@zerobias-com/zerobias-client';
import { PhysicalDataService, type PhysicalPlanLinks, controlLabel, groupLinkedPlans } from './physical-data.service';

const T3 = 'zerobias_zerobias_base_schema_';
const PLAN = 'plan-a/floorplan';

/** An AuditGraph object as the boundary object search returns it. */
const obj = (id: string, type: string, data: any) => ({ object: { id, type, name: data.name, data } });

describe('PhysicalDataService — loading a level', () => {
  let service: PhysicalDataService;
  let graphql: { boundaryExecuteQuery: ReturnType<typeof vi.fn>; boundaryExecuteRawQuery: ReturnType<typeof vi.fn> };
  let search: ReturnType<typeof vi.fn>;
  const classes: Record<string, { id: string; extensions: string[] }> = {
    FloorPlan: { id: 'class-plan', extensions: [] },
    Drawable: { id: 'class-drawable', extensions: [] },
    File: { id: 'class-file', extensions: [] },
    DynamicFloorPlan: { id: 'c1', extensions: ['FloorPlan'] },
    DynamicPhysicalSpace: { id: 'c2', extensions: ['PhysicalSpace', 'PhysicalObject'] },
    DynamicPhysicalAsset: { id: 'c3', extensions: ['PhysicalAsset', 'PhysicalObject'] },
  };

  // Two pipelines collected the same workbook: every object exists twice, under the same source ids.
  const room = { id: 'plan-a/space/kitchen', name: 'Kitchen', plans: [{ id: PLAN, [T3 + 'planPosition']: { x: 1, y: 2, width: 3, height: 4 } }] };
  const sink = { id: 'plan-a/object/sink', name: 'Sink', placedIn: { id: 'plan-a/space/kitchen', [T3 + 'placement']: { x: 1, y: 1 } } };
  const elsewhere = { id: 'plan-b/object/desk', name: 'Desk', placedIn: { id: 'plan-b/space/office' } };
  const searchResults: Record<string, any[]> = {
    'class-plan': [obj('plan-obj-1', 'DynamicFloorPlan', { id: PLAN, name: 'Plan A', file: 'plan-a/file/drawing' }), obj('plan-obj-2', 'DynamicFloorPlan', { id: PLAN, name: 'Plan A (copy)' })],
    'class-drawable': [
      obj('room-1', 'DynamicPhysicalSpace', room), obj('room-2', 'DynamicPhysicalSpace', room),
      obj('sink-1', 'DynamicPhysicalAsset', sink), obj('sink-2', 'DynamicPhysicalAsset', sink),
      obj('desk-1', 'DynamicPhysicalAsset', elsewhere),
    ],
    'class-file': [obj('file-1', 'DynamicFile', { id: 'plan-a/file/drawing', name: 'drawing.webp', fileVersionId: 'v-9' })],
  };

  beforeEach(() => {
    graphql = {
      boundaryExecuteQuery: vi.fn().mockResolvedValue({ data: { FloorPlan: [{ id: PLAN, name: 'Plan A', metadata: { objectId: 'plan-obj-1' }, drawables: [] }] } }),
      boundaryExecuteRawQuery: vi.fn().mockResolvedValue({ data: {} }),
    };
    search = vi.fn(async (_boundaryId: string, classId: string) => ({ items: searchResults[classId] ?? [] }));
    const client = {
      toUUID: (id: string) => id,
      graphqlClient: { getBoundaryApi: () => graphql },
      portalClient: { getAuditgraphApi: () => ({ boundaryObjectSearchByClass: search }) },
      platformClient: {
        getClassApi: () => ({ getClass: async (name: string) => ({ classInfo: { id: classes[name]?.id }, extensions: classes[name]?.extensions ?? [] }) }),
        getObjectApi: () => ({ getVersionByObjectIdOrVersionId: vi.fn().mockResolvedValue(null) }),
      },
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: ZerobiasClientApiService, useValue: client },
      { provide: ZerobiasClientOrgId, useValue: { getCurrentOrgId: () => 'org-1' } },
    ] });
    service = TestBed.inject(PhysicalDataService);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  it('falls back to the object search when GraphQL has nothing drawn on the plan', async () => {
    const view = await service.loadLevel('boundary-1', PLAN, null, 'plan-obj-1');

    expect(search).toHaveBeenCalled();
    expect(view!.level.PhysicalSpace.map((s) => s.id)).toEqual(['plan-a/space/kitchen']);
    expect(view!.level.PhysicalAsset.map((a) => a.id)).toEqual(['plan-a/object/sink']); // one per source id; not the other plan's desk
    expect(view!.level.FloorPlan[0].spaces).toEqual([{ id: 'plan-a/space/kitchen', [T3 + 'planPosition']: { x: 1, y: 2, width: 3, height: 4 } }]);
    // An <img> can't send the org header, so the drawing URL carries the current org.
    expect(view!.drawingUrl).toBe(`${location.origin}/api/file-service/files/v-9/raw?dana-org-id=org-1`);
  });

  it('opens the plan object asked for when several share its source id', async () => {
    const view = await service.loadLevel('boundary-1', PLAN, null, 'plan-obj-2');

    expect(view!.objects[PLAN].id).toBe('plan-obj-2');
    expect(view!.level.FloorPlan[0].name).toBe('Plan A (copy)');
  });

  it('stays on GraphQL when the plan has drawables', async () => {
    graphql.boundaryExecuteQuery.mockResolvedValue({ data: { FloorPlan: [{
      id: PLAN, name: 'Plan A', metadata: { objectId: 'plan-obj-1' },
      drawables: [{ _via: [], id: 'plan-a/space/kitchen', _Canvas_planPosition: { x: 1, y: 2, width: 3, height: 4 }, metadata: { objectId: 'room-1', className: 'DynamicPhysicalSpace' } }],
    }] } });

    const view = await service.loadLevel('boundary-1', PLAN, null, 'plan-obj-1');

    expect(search).not.toHaveBeenCalled();
    expect(view!.level.PhysicalSpace.map((s) => s.id)).toEqual(['plan-a/space/kitchen']);
  });
});

describe('groupLinkedPlans — the floor switcher', () => {
  const plan = (id: string, over: Partial<PhysicalPlanLinks> = {}): PhysicalPlanLinks => ({
    id, name: id, level: null, objectId: `${id}-obj`, drawables: [], file: null, ...over,
  });

  it('links two floors that share a stair, in level order, labelled by level', () => {
    const floors = groupLinkedPlans([
      plan('home/level-2', { level: '2', drawables: ['home/space/stair', 'home/space/bed-2'] }),
      plan('home/level-1', { level: '1', drawables: ['home/space/stair', 'home/space/living'] }),
      plan('office/plan', { drawables: ['office/space/lobby'] }),
    ], 'home/level-2');
    expect(floors.map((f) => [f.id, f.label])).toEqual([['home/level-1', 'Level 1'], ['home/level-2', 'Level 2']]);
  });

  it('links plans drawn on the same drawing file, and chains links into one building', () => {
    const floors = groupLinkedPlans([
      plan('b/l1', { file: 'b/sheet' }),
      plan('b/l2', { file: 'b/sheet', drawables: ['b/elevator'] }),
      plan('b/l3', { drawables: ['b/elevator'] }),
    ], 'b/l3');
    expect(floors.map((f) => f.id)).toEqual(['b/l1', 'b/l2', 'b/l3']);
  });

  it('sorts levels numerically and names floors without their shared prefix when there is no level', () => {
    expect(groupLinkedPlans([
      plan('t/10', { level: '10', file: 'f' }), plan('t/2', { level: '2', file: 'f' }),
    ], 't/2').map((f) => f.id)).toEqual(['t/2', 't/10']);
    expect(groupLinkedPlans([
      plan('r/1', { name: 'RESIDENCE - PLAN F - FIRST FLOOR', file: 'f' }),
      plan('r/2', { name: 'RESIDENCE - PLAN F - SECOND FLOOR', file: 'f' }),
    ], 'r/1').map((f) => f.label)).toEqual(['FIRST FLOOR', 'SECOND FLOOR']);
  });

  it('is empty for a plan that stands alone, and counts a plan collected twice once', () => {
    expect(groupLinkedPlans([plan('a', { drawables: ['x'] }), plan('b', { drawables: ['y'] })], 'a')).toEqual([]);
    expect(groupLinkedPlans([plan('a', { objectId: 'a1', drawables: ['x'] }), plan('a', { objectId: 'a2', drawables: ['x'] })], 'a')).toEqual([]);
    const floors = groupLinkedPlans([
      plan('a', { objectId: 'a1', drawables: ['s'] }), plan('a', { objectId: 'a2', drawables: ['s'] }), plan('b', { drawables: ['s'] }),
    ], 'a', 'a2');
    expect(floors.map((f) => f.objectId)).toEqual(['a2', 'b-obj']);
  });
});

describe('controlLabel', () => {
  it('shows a control code when there is one, else the element name', () => {
    expect(controlLabel('pes-12', 'Access To Critical Systems')).toBe('PES-12');
    expect(controlLabel('pes-12-1', 'Lockable Physical Casings')).toBe('PES-12-1');
    expect(controlLabel('__164_310_a__1_', 'Standard: Facility access controls')).toBe('Facility access controls');
    expect(controlLabel(null, 'Some element')).toBe('Some element');
    expect(controlLabel('9.2.1', 'Physical access monitored')).toBe('9.2.1');
    expect(controlLabel('A.7.4', 'Physical security monitoring')).toBe('A.7.4');
    expect(controlLabel('AC-2(1)', 'Automated account management')).toBe('AC-2(1)');
    expect(controlLabel('Physical', 'Physical security')).toBe('Physical security');
  });
});

describe('PhysicalDataService — alert links', () => {
  it('links the alert, its bot and its controls through the portal, by route or by resource id', async () => {
    const alertBots = [{ id: 'bot1', triggerId: 't1', name: 'Locked rooms', elements: [
      { id: 'e1', code: 'pes-12', name: 'Access To Critical Systems', standardName: 'SCF' },
      { code: 'x', name: 'No id', standardName: 'SCF' },
    ] }];
    const alerts = [{ id: 'a1', title: 'Unlocked', severity: 'High', triggerId: 't1', subjects: [{ objectId: 'room-1' }] }];
    const boundaryApi = {
      listAlertBots: vi.fn().mockResolvedValue({ items: alertBots }),
      listBoundaryAlerts: vi.fn().mockResolvedValue({ items: alerts }),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: ZerobiasClientApiService, useValue: { toUUID: (id: string) => id, platformClient: { getBoundaryApi: () => boundaryApi } } },
      { provide: ZerobiasClientOrgId, useValue: { getCurrentOrgId: () => 'org-1' } },
      { provide: 'environment', useValue: { portalOrigin: 'https://app.zerobias.com' } },
    ] });
    const [alert] = await TestBed.inject(PhysicalDataService).loadAlerts('b1');
    expect(alert.alertLink).toEqual({
      href: 'https://app.zerobias.com/boundary-manager-app/boundaries/b1/alerts/a1',
      crossApp: 'boundary-manager-app', path: ['boundaries', 'b1', 'alerts', 'a1'],
    });
    expect(alert.botLink).toEqual({
      href: 'https://app.zerobias.com/governance-app/boundaries/b1/alert-bots/bot1/overview',
      crossApp: 'governance-app', path: ['boundaries', 'b1', 'alert-bots', 'bot1', 'overview'],
    });
    expect(alert.controls.map((c) => c.link)).toEqual([{ href: 'https://app.zerobias.com/resource/e1', resourceId: 'e1' }, null]);
  });
});

describe('PhysicalDataService — crosswalk', () => {
  const control = { id: 'e1', standardId: 'scf', label: 'PES-12', name: 'Access To Critical Systems', standard: 'SCF', link: null };
  let baselines: ReturnType<typeof vi.fn>;
  let search: ReturnType<typeof vi.fn>;

  function setUp() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: ZerobiasClientApiService, useValue: {
        toUUID: (id: string) => id,
        platformClient: { getBoundaryApi: () => ({ listStandardBaselines: baselines }) },
        portalClient: { getStandardApi: () => ({ searchElementCrosswalkElements: search }) },
      } },
      { provide: ZerobiasClientOrgId, useValue: { getCurrentOrgId: () => 'org-1' } },
      { provide: 'environment', useValue: { portalOrigin: 'https://app.zerobias.com' } },
    ] });
    return TestBed.inject(PhysicalDataService);
  }

  beforeEach(() => {
    baselines = vi.fn().mockResolvedValue({ items: [{ standardId: 'pci' }, { standardId: 'iso' }, { standardId: 'scf' }] });
    search = vi.fn().mockResolvedValue({ items: [
      { id: 'iso-a74', code: 'A.7.4', name: 'Physical security monitoring', standardId: 'iso', standardName: 'ISO 27001:2022', relationshipType: 'subset' },
      { id: 'pci-921', code: '9.2.1', name: 'Physical access monitored', standardId: 'pci', standardName: 'PCI DSS v4', relationshipType: 'equal' },
      { id: 'pci-921', code: '9.2.1', name: 'Physical access monitored', standardId: 'pci', standardName: 'PCI DSS v4', relationshipType: 'equal' },
      { id: 'scf-other', code: 'pes-05', name: 'Same standard', standardId: 'scf', standardName: 'SCF' },
    ] });
  });

  it("asks for direct mappings into the boundary's other adopted standards, once per element", async () => {
    const physical = setUp();
    const maps = await physical.crosswalk('b1', control);
    expect(search).toHaveBeenCalledWith('scf', 'e1', { depth: 1, standards: ['pci', 'iso'] }, 1, 100);
    // Deduplicated, the control's own standard left out, sorted by standard.
    expect(maps.map((m) => [m.standard, m.label, m.relationship])).toEqual([['ISO 27001:2022', 'A.7.4', 'subset'], ['PCI DSS v4', '9.2.1', 'equal']]);
    expect(maps[0].link).toEqual({ href: 'https://app.zerobias.com/resource/iso-a74', resourceId: 'iso-a74' });
    await physical.crosswalk('b1', control);
    expect(search).toHaveBeenCalledTimes(1);
    expect(baselines).toHaveBeenCalledTimes(1);
  });

  it('searches every standard when the boundary has adopted none', async () => {
    baselines.mockResolvedValue({ items: [] });
    await setUp().crosswalk('b1', control);
    expect(search).toHaveBeenCalledWith('scf', 'e1', { depth: 1 }, 1, 100);
  });

  it("skips the lookup when the boundary adopted only the control's own standard, or the control has no standard", async () => {
    baselines.mockResolvedValue({ items: [{ standardId: 'scf' }] });
    const physical = setUp();
    expect(await physical.crosswalk('b1', control)).toEqual([]);
    expect(await physical.crosswalk('b1', { ...control, id: 'e2', standardId: null })).toEqual([]);
    expect(search).not.toHaveBeenCalled();
  });

  it('returns nothing on failure and tries again next time', async () => {
    search.mockRejectedValueOnce(new Error('boom'));
    const physical = setUp();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await physical.crosswalk('b1', control)).toEqual([]);
    expect((await physical.crosswalk('b1', control)).length).toBe(2);
  });
});

describe('PhysicalDataService — locating a plan by its object id', () => {
  let service: PhysicalDataService;
  let listBoundaries: ReturnType<typeof vi.fn>;
  let rawQuery: ReturnType<typeof vi.fn>;
  let plansByBoundary: Record<string, any[]>;

  beforeEach(() => {
    plansByBoundary = {
      b1: [{ id: 'res/level-1', name: 'Level 1', metadata: { objectId: 'obj-1' } }],
      b2: [{ id: 'res/level-1', name: 'Other building', metadata: { objectId: 'obj-2' } }],
    };
    listBoundaries = vi.fn().mockResolvedValue({ items: [{ id: 'b1', name: 'One' }, { id: 'b2', name: 'Two' }] });
    rawQuery = vi.fn(async (boundaryId: string) => ({ data: { FloorPlan: plansByBoundary[boundaryId] ?? [] } }));
    const client = {
      toUUID: (id: string) => id,
      graphqlClient: { getBoundaryApi: () => ({ boundaryExecuteRawQuery: rawQuery }) },
      platformClient: { getBoundaryApi: () => ({ listBoundaries }) },
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: ZerobiasClientApiService, useValue: client },
      { provide: ZerobiasClientOrgId, useValue: { getCurrentOrgId: () => 'org-1' } },
    ] });
    service = TestBed.inject(PhysicalDataService);
  });

  it('finds the plan and its boundary, even when another boundary has the same source id', async () => {
    const plan = await service.locatePlan('obj-2');
    expect(plan).toMatchObject({ id: 'res/level-1', objectId: 'obj-2', boundaryId: 'b2', boundaryName: 'Two' });
  });

  it("reuses the tiles page's list, and loads it again once when the plan is new", async () => {
    await service.listBoundaryFloorPlans();
    expect(await service.locatePlan('obj-1')).toMatchObject({ boundaryId: 'b1' });
    expect(listBoundaries).toHaveBeenCalledTimes(1);

    plansByBoundary['b1'].push({ id: 'res/level-2', name: 'Level 2', metadata: { objectId: 'obj-3' } });
    expect(await service.locatePlan('obj-3')).toMatchObject({ boundaryId: 'b1', id: 'res/level-2' });
    expect(listBoundaries).toHaveBeenCalledTimes(2);
  });

  it('is null for a plan no boundary has', async () => {
    expect(await service.locatePlan('nope')).toBeNull();
  });
});
