import { Routes } from '@angular/router';

import { FloorPlanTiles } from './pages/floor-plan-tiles';

/**
 * The app's routes: a page per nav item (`floor-plans`), the app root redirecting to the first. A plan is
 * `floor-plans/<planId>`, the plan's AuditGraph object id; the page finds the plan's boundary itself.
 */
export const routes: Routes = [
  { path: '', redirectTo: 'floor-plans', pathMatch: 'full' },
  { path: 'floor-plans', component: FloorPlanTiles, title: 'Floor plans · Example Physical Viewer' },
  {
    path: 'floor-plans/:planId',
    loadComponent: () => import('./pages/plan-viewer').then((m) => m.PlanViewer),
    title: 'Floor plan · Example Physical Viewer',
  },
  // The old plan URL (`boundaries/<boundaryId>/plan?id=<sourceId>&object=<objectId>`), for links made before.
  {
    path: 'boundaries/:boundaryId/plan',
    redirectTo: ({ queryParams }) => (queryParams['object'] ? `/floor-plans/${queryParams['object']}` : '/floor-plans'),
  },
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  // zb:routes
  { path: '**', redirectTo: 'floor-plans' },
];
