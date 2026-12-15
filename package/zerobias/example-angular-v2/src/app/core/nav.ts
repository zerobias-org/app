import type { ZbPortalNavItem } from '../frame/zb-portal-app-shell/zb-portal-app-shell';

/**
 * The demo nav — one entry per demo, driving the frame's side rail (shown standalone; in the portal,
 * its own nav takes over), mirroring the React app's `src/lib/demos.ts`.
 *
 * Each item is also a page in the portal nav: `npm run gen:nav` (zb-gen-nav) reads this list, so
 * every `path` must be a route in app.routes.ts.
 */
export const NAV_ITEMS: readonly ZbPortalNavItem[] = [
  { label: 'Home', path: '/home', icon: 'home' },
  { label: 'Products', path: '/products', icon: 'inventory_2' },
  { label: 'Key-Value', path: '/pkv', icon: 'key' },
  { label: 'Projects', path: '/projects', icon: 'account_tree' },
  { label: 'Boards', path: '/boards', icon: 'space_dashboard' },
  { label: 'Tasks', path: '/tasks', icon: 'checklist' },
  { label: 'Standards', path: '/standards', icon: 'menu_book' },
  { label: 'Module', path: '/module', icon: 'hub' },
  // New pages go above the marker; keep the marker.
  // zb:nav
];
