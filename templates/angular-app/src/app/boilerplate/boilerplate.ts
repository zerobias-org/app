import type { Routes } from '@angular/router';

import type { ZbPortalNavItem } from '../frame/zb-portal-app-shell/zb-portal-app-shell';

/**
 * The boilerplate's pages: a read-me and two worked examples. They're for you, not your users: delete this folder and
 * the two lines that spread these arrays (app.routes.ts, core/nav.ts) when you no longer need them, and the app goes
 * back to its empty states.
 *
 * They aren't in the portal nav: `zb-gen-nav` only reads the literal items in core/nav.ts, not this spread.
 */
export const BOILERPLATE_ROUTES: Routes = [
  { path: '', redirectTo: 'readme', pathMatch: 'full' },
  { path: 'readme', loadComponent: () => import('./readme').then((m) => m.Readme), title: 'Read me · App Template' },
  {
    path: 'examples/remote-table',
    loadComponent: () => import('./remote-table-example').then((m) => m.RemoteTableExample),
    title: 'Remote table · App Template',
  },
  {
    path: 'examples/api-calls',
    loadComponent: () => import('./api-calls-example').then((m) => m.ApiCallsExample),
    title: 'API calls · App Template',
  },
];

export const BOILERPLATE_NAV: readonly ZbPortalNavItem[] = [
  { label: 'Read me', path: '/readme', icon: 'menu_book' },
  { label: 'Remote table', path: '/examples/remote-table', icon: 'table_rows' },
  { label: 'API calls', path: '/examples/api-calls', icon: 'api' },
];
