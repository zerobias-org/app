import type { ZbPortalNavItem } from '../to-ngx-library/zb-portal-app-shell/zb-portal-app-shell';

/** The side rail's links (shown standalone; in the portal its own nav takes over). */
/**
 * TEMP — the stand-in portal (pages/portal-test.ts: to-ngx-library's test harness around this app). Off: no route and no
 * rail link. Flip on to test the shell + route / theme sync in an iframe; remove before merge.
 */
export const PORTAL_TEST_ENABLED = false;

export const NAV_ITEMS: readonly ZbPortalNavItem[] = [
  { label: 'Floor plans', path: '/', icon: 'architecture' },
  ...(PORTAL_TEST_ENABLED ? [{ label: 'Portal test', path: '/portal-test', icon: 'web_asset' }] : []),
];
