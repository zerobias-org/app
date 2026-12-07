import { Routes } from '@angular/router';

import { PORTAL_TEST_ENABLED } from './core/nav';
import { FloorPlanTiles } from './pages/floor-plan-tiles';

/**
 * The portal's app routes: a page per nav item (`floor-plans`, `room-capture`), the app root redirecting to the first.
 * A plan is `floor-plans/<planId>`, the plan's AuditGraph object id; the page finds the plan's boundary itself.
 */
export const routes: Routes = [
  { path: '', redirectTo: 'floor-plans', pathMatch: 'full' },
  { path: 'floor-plans', component: FloorPlanTiles, title: 'Floor plans · Physical Viewer' },
  {
    path: 'floor-plans/:planId',
    loadComponent: () => import('./pages/plan-viewer').then((m) => m.PlanViewer),
    title: 'Floor plan · Physical Viewer',
  },
  {
    path: 'room-capture',
    loadComponent: () => import('./pages/room-capture').then((m) => m.RoomCapture),
    title: 'Room capture · Physical Viewer',
  },
  // The old plan URL (`boundaries/<boundaryId>/plan?id=<sourceId>&object=<objectId>`), for links made before.
  {
    path: 'boundaries/:boundaryId/plan',
    redirectTo: ({ queryParams }) => (queryParams['object'] ? `/floor-plans/${queryParams['object']}` : '/floor-plans'),
  },
  // TEMP — a stand-in portal that iframes this app, for testing the frame's shell + route sync. Off unless
  // PORTAL_TEST_ENABLED (core/nav.ts); remove before merge.
  ...(PORTAL_TEST_ENABLED
    ? [{
      path: 'portal-test',
      loadComponent: () => import('./pages/portal-test').then((m) => m.PortalTest),
      title: 'Portal test · Physical Viewer',
    }]
    : []),
  { path: '**', redirectTo: 'floor-plans' },
];
