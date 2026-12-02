import { Routes } from '@angular/router';

import { BOILERPLATE_ROUTES } from './boilerplate/boilerplate';
import { Home } from './pages/home';

/** The app's pages. Add a route here and a matching item in core/nav.ts for each page you build. */
export const routes: Routes = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  // zb:routes
  // The starter pages (Read me, examples). Remove this line and boilerplate/ when you're done with them.
  ...BOILERPLATE_ROUTES,
  // Without the starter pages, the root is an empty state with the next steps.
  { path: '', component: Home, title: 'App Template' },
  { path: '**', redirectTo: '' },
];
