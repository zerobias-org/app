import { Routes } from '@angular/router';

import { BOILERPLATE_ROUTES } from './boilerplate/boilerplate';
import { Home } from './pages/home';

/**
 * The app's pages. Add a route here and a matching item in core/nav.ts for each page you build.
 *
 * A page for one platform resource ends in `:<resourceType>Id`, every param named so (`standards/:standardId`,
 * `standards/:standardId/elements/:elementId`): `npm run gen:nav` lists it in the app's resource_map, and the portal
 * opens that resource type on it, filling each param from the resource. Resource pages aren't nav items.
 * A list page that opens one in a drawer or dialog from a query param declares it:
 * `data: { resourceQuery: { selectedTask: 'task' } }` (see the add-zerobias-app-page skill).
 */
export const routes: Routes = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker, and with the first one a redirect of the
  // root to it (the app opens on its first page); keep the marker.
  // zb:routes
  // The starter pages (Read me, examples). Remove this line and boilerplate/ when you're done with them.
  ...BOILERPLATE_ROUTES,
  // Before your first page, and without the starter pages, the root is an empty state with the next steps.
  { path: '', component: Home, title: 'App Template' },
  { path: '**', redirectTo: '' },
];
