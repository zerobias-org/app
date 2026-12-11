import { Routes } from '@angular/router';

/** The app's pages. Add a route here and a matching item in core/nav.ts for each page you build. */
export const routes: Routes = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  {
    path: 'overview',
    loadComponent: () => import('./pages/overview/overview').then((m) => m.OverviewPage),
    title: 'Overview · Pipeline Health',
  },
  {
    path: 'pipelines',
    loadComponent: () => import('./pages/pipelines/pipelines').then((m) => m.PipelinesPage),
    // The panel opens a pipeline from ?pipeline=<id>: zb-gen-nav lists <app>/pipelines?pipeline={{pipelineId}} in the
    // resource_map, so the portal can open a pipeline here.
    data: { resourceQuery: { pipeline: 'pipeline' } },
    title: 'Pipelines · Pipeline Health',
  },
  // zb:routes
  { path: '', redirectTo: 'overview', pathMatch: 'full' },
  { path: '**', redirectTo: '' },
];
