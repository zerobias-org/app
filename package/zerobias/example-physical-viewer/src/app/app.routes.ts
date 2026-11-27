import { Routes } from '@angular/router';

import { FloorPlanTiles } from './pages/floor-plan-tiles';

export const routes: Routes = [
  { path: '', component: FloorPlanTiles, title: 'Floor plans · Example Physical Viewer' },
  {
    path: 'boundaries/:boundaryId/plan',
    loadComponent: () => import('./pages/plan-viewer').then((m) => m.PlanViewer),
    title: 'Floor plan · Example Physical Viewer',
  },
  { path: '**', redirectTo: '' },
];
