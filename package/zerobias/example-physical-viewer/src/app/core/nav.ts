import type { ZbPortalNavItem } from '../frame/zb-portal-app-shell/zb-portal-app-shell';

/** The side rail's links (shown standalone; in the portal its own nav takes over). */
export const NAV_ITEMS: readonly ZbPortalNavItem[] = [
  { label: 'Floor plans', path: '/', icon: 'architecture' },
];
