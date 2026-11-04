import type { PhysicalBoundaryPlans, PhysicalPlanTile } from '../physical/physical-data.service';

/**
 * TEMP — remove before merge. A fake boundary with enough floor plans to overflow its carousel row (CI has one real
 * plan), for finishing the tiles page. The cards borrow a real plan's drawing; opening one loads nothing.
 */
export const MOCK_FLOOR_PLAN_BOUNDARY = false;

const BOUNDARY_ID = 'mock-boundary';
const BOUNDARY_NAME = 'Mock Campus (fake data)';

const PLANS: [name: string, level: string, revision: string, width: number, depth: number][] = [
  ['HQ — Ground Floor', 'L1', 'C', 210.5, 140.2],
  ['HQ — Second Floor', 'L2', 'B', 210.5, 140.2],
  ['HQ — Third Floor', 'L3', 'B', 198, 140.2],
  ['HQ — Roof & Mechanical', 'Roof', 'A', 120, 80],
  ['Data Center — Hall A', 'L1', 'D', 300, 180.5],
  ['Data Center — Hall B', 'L1', 'C', 300, 180.5],
  ['Warehouse East', 'L1', 'A', 420, 260],
  ['Parking Structure P1', 'P1', 'B', 260, 260],
  ['Parking Structure P2', 'P2', 'B', 260, 260],
  ['Lab Building — Basement', 'B1', 'A', 150.8, 96],
  ['Lab Building — Level 1', 'L1', 'C', 150.8, 96],
  ['Guard House', 'L1', 'A', 24, 18],
];

/** The fake boundary and its plans (no object / version ids: nothing below them). */
export function mockFloorPlanBoundary(): PhysicalBoundaryPlans {
  return {
    boundaryId: BOUNDARY_ID,
    boundaryName: BOUNDARY_NAME,
    plans: PLANS.map(([name, level, revision, width, depth], i): PhysicalPlanTile => ({
      id: `mock/plan-${i + 1}`,
      name,
      level,
      revision,
      extent: { width, depth, unit: 'FOOT' },
      objectId: null,
      versionId: null,
      boundaryId: BOUNDARY_ID,
      boundaryName: BOUNDARY_NAME,
    })),
  };
}
