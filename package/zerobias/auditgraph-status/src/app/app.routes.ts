import { Routes } from '@angular/router';

/** The app's pages. Add a route here and a matching item in core/nav.ts for each page you build. */
export const routes: Routes = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  {
    path: 'map',
    loadComponent: () => import('./pages/map/map').then((m) => m.MapPage),
    title: 'Map · AuditGraph Status',
  },
  // zb:routes
  { path: '', redirectTo: 'map', pathMatch: 'full' },
  { path: '**', redirectTo: '' },
];
