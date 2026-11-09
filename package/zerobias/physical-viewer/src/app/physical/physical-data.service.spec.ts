import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ZerobiasClientApiService } from '@zerobias-com/zerobias-angular-client';
import { ZerobiasClientOrgId } from '@zerobias-com/zerobias-client';
import { PhysicalDataService } from './physical-data.service';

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
