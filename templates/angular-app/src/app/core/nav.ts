import { BOILERPLATE_NAV } from '../boilerplate/boilerplate';
import type { ZbPortalNavItem } from '../frame/zb-portal-app-shell/zb-portal-app-shell';

/**
 * The side rail's links (shown standalone; in the portal, its own nav takes over). It starts with the starter pages
 * only; without them the rail shows an empty state until you add pages.
 *
 * Each item is also a page in the portal nav: `npm run gen:nav` (zb-gen-nav) reads this list, so every `path` must be
 * a route in app.routes.ts. Add at least one before you publish the app.
 *
 *   { label: 'Reports', path: '/reports', icon: 'description' },
 */
export const NAV_ITEMS: readonly ZbPortalNavItem[] = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  // zb:nav
  // The starter pages (not in the portal nav). Remove this line and boilerplate/ when you're done with them.
  ...BOILERPLATE_NAV,
];
