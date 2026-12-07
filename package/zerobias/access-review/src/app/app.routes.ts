import { Routes } from '@angular/router';

/** The app's pages. Add a route here and a matching item in core/nav.ts for each page you build. */
export const routes: Routes = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  {
    path: 'review',
    loadComponent: () => import('./pages/review/review').then((m) => m.ReviewPage),
    title: 'Review · Access Review',
  },
  {
    path: 'summary',
    loadComponent: () => import('./pages/summary/summary').then((m) => m.SummaryPage),
    title: 'Summary · Access Review',
  },
  // zb:routes
  { path: '', redirectTo: 'review', pathMatch: 'full' },
  { path: '**', redirectTo: '' },
];
