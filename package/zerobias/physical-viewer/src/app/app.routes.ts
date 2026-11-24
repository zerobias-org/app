import { Routes } from '@angular/router';

import { PORTAL_TEST_ENABLED } from './core/nav';
import { FloorPlanTiles } from './pages/floor-plan-tiles';

export const routes: Routes = [
  { path: '', component: FloorPlanTiles, title: 'Floor plans · Physical Viewer' },
  {
    path: 'boundaries/:boundaryId/plan',
    loadComponent: () => import('./pages/plan-viewer').then((m) => m.PlanViewer),
    title: 'Floor plan · Physical Viewer',
  },
  {
    path: 'room-capture',
    loadComponent: () => import('./pages/room-capture').then((m) => m.RoomCapture),
    title: 'Room capture · Physical Viewer',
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
  { path: '**', redirectTo: '' },
];
