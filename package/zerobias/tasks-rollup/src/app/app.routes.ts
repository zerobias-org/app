import { Routes } from '@angular/router';

import { Home } from './pages/home';

/** The app's pages. Add a route here and a matching item in core/nav.ts for each page you build. */
export const routes: Routes = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  {
    path: 'rollup',
    loadComponent: () => import('./pages/rollup/rollup').then((m) => m.RollupPage),
    title: 'Rollup · Tasks Rollup',
  },
  // zb:routes
  { path: '', redirectTo: 'rollup', pathMatch: 'full' },
  // Without the starter pages, the root is an empty state with the next steps.
  { path: '', component: Home, title: 'Tasks Rollup' },
  { path: '**', redirectTo: '' },
];
