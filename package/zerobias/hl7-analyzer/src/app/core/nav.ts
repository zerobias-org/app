import type { ZbPortalNavItem } from '../frame/zb-portal-app-shell/zb-portal-app-shell';

/**
 * The side rail (shown standalone; in the portal, its own nav takes over). Two tools, one landing page — the app
 * does exactly two things, and the nav says so rather than dressing them up as a suite.
 *
 * Each item is also a page in the portal nav: `npm run gen:nav` (zb-gen-nav) reads this list, so every `path` must
 * be a route in app.routes.ts.
 */
export const NAV_ITEMS: readonly ZbPortalNavItem[] = [
  { label: 'Overview', path: '/overview', icon: 'home' },
  { label: 'Messages', path: '/messages', icon: 'search' },
  { label: 'Channels', path: '/channels', icon: 'compare_arrows' },
  // New pages go above the marker; keep the marker.
  // zb:nav
];
