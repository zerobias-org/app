import type { ZbPortalNavItem } from '../frame/zb-portal-app-shell/zb-portal-app-shell';

/**
 * The side rail's links (shown standalone; in the portal, its own nav takes over).
 *
 * Each item is also a page in the portal nav: `npm run gen:nav` (zb-gen-nav) reads this list, so every `path` must be
 * a route in app.routes.ts.
 *
 *   { label: 'Reports', path: '/reports', icon: 'description' },
 */
export const NAV_ITEMS: readonly ZbPortalNavItem[] = [
  { label: 'Floor plans', path: '/floor-plans', icon: 'architecture' },
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  // zb:nav
];
