import { Routes } from '@angular/router';
import { Home } from './pages/home/home';

const TITLE = 'HL7 Analyzer';

/**
 * The app's pages: a page per nav item, the app root redirecting to the first (Overview). Add a route here and a
 * matching item in core/nav.ts for each page you build.
 */
export const routes: Routes = [
  { path: '', redirectTo: 'overview', pathMatch: 'full' },
  { path: 'overview', component: Home, title: `Overview · ${TITLE}` },
  {
    path: 'messages',
    loadComponent: () => import('./pages/messages/messages').then((m) => m.Messages),
    title: `Messages · ${TITLE}`,
  },
  {
    // `?id=<controlId>` rather than a path param: the control id is free-form HL7 text (MSH-10 can
    // legitimately contain `/`), so it belongs in a query string where it is unambiguously encoded.
    path: 'messages/detail',
    loadComponent: () => import('./pages/messages/message-detail').then((m) => m.MessageDetail),
    title: `Message · ${TITLE}`,
  },
  {
    path: 'channels',
    loadComponent: () => import('./pages/channels/channels').then((m) => m.Channels),
    title: `Channels · ${TITLE}`,
  },
  // New pages go above the marker; keep the marker.
  // zb:routes
  { path: '**', redirectTo: '' },
];
