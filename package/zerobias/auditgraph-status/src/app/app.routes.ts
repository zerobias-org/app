import { Routes } from '@angular/router';

/** The app's pages. Add a route here and a matching item in core/nav.ts for each page you build. */
export const routes: Routes = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  {
    path: 'status',
    loadComponent: () => import('./pages/status/status').then((m) => m.StatusPage),
    title: 'Status · AuditGraph Status',
  },
  // zb:routes
  { path: '', redirectTo: 'status', pathMatch: 'full' },
  { path: '**', redirectTo: '' },
];
