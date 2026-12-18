import {
  InjectionToken,
  importProvidersFrom,
  inject,
  provideAppInitializer,
  type EnvironmentProviders,
  type Provider,
} from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { MatIconRegistry } from '@angular/material/icon';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ZbThemeService, provideZbDefaults } from '@zerobias-org/ngx-library';
import {
  ZerobiasClientApiService,
  ZerobiasClientAppService,
  ZerobiasClientOrgIdService,
  ZerobiasClientSessionIdService,
} from '@zerobias-com/zerobias-angular-client';
import {
  ZbEnvironment,
  ZerobiasClientApi,
  ZerobiasClientApp,
  ZerobiasClientOrgId,
  ZerobiasClientSessionId,
} from '@zerobias-com/zerobias-client';

import { ZbClientService } from './zb-client.service';
import { ZbSessionService } from './zb-session.service';

/**
 * The app frame (see ./README.md).
 *
 * What an app tells the frame about itself — the only app-specific input to `provideZbApp()`.
 */
export interface ZbAppConfig {
  production: boolean;
  /** `ng serve`: the dev proxy authenticates `/api` (API key) instead of the platform session cookie + SSO. */
  isLocalDev: boolean;
  /** Local dev only: the origin of the portal the app is iframed in (postMessage target / check). */
  localPortalOrigin?: string;
  /**
   * The portal, where links out of the app (other apps, resources) open when it runs standalone. Unset: the local
   * portal in dev, else this page's origin (the app is served beside the portal). Read by the client's NavigationService.
   */
  portalOrigin?: string;
  /** Shown in the account menu. */
  version?: string;
}

/** The app's `ZbAppConfig`, for frame pieces that need it (e.g. the account menu's version). */
export const ZB_APP_CONFIG = new InjectionToken<ZbAppConfig>('ZB_APP_CONFIG');

/**
 * Everything a ZeroBias app needs before its first page, in one call — so an app's `app.config.ts` is just this plus
 * its routes:
 *
 *   providers: [provideRouter(routes), ...provideZbApp(environment)]
 *
 *  - `@zerobias-com/zerobias-angular-client`: its root services, plus the vanilla-class and `'environment'` tokens
 *    they inject (mapped `useExisting`, so injecting `ZerobiasClientApiService` or `ZerobiasClientApi` is one client)
 *  - ngx-library: animations, HttpClient, `provideZbDefaults()`, TranslateService (+ its components' English strings)
 *  - Material Symbols Outlined as the `<mat-icon>` font set
 *  - the theme (ngx-library `ZbThemeService`): the saved preference standalone, the portal's in its iframe
 *  - an initializer that establishes the session (SSO redirect when deployed; the dev proxy's API key locally) and
 *    starts `ZbSessionService`; the client starts in the user's saved default org
 */
export function provideZbApp(config: ZbAppConfig): (Provider | EnvironmentProviders)[] {
  const environment: ZbEnvironment = {
    production: config.production,
    // The live session WebSocket. Local dev has no ws server, so the client would reconnect-spam the console
    // forever; empty disables the socket there.
    socketUrlPath: config.isLocalDev ? '' : '/session',
    isLocalDev: config.isLocalDev,
    localPortalOrigin: config.localPortalOrigin ?? '',
    portalOrigin: config.portalOrigin || undefined,
  };
  return [
    { provide: ZB_APP_CONFIG, useValue: config },
    { provide: 'environment', useValue: environment },
    { provide: ZerobiasClientOrgId, useExisting: ZerobiasClientOrgIdService },
    { provide: ZerobiasClientSessionId, useExisting: ZerobiasClientSessionIdService },
    { provide: ZerobiasClientApi, useExisting: ZerobiasClientApiService },
    { provide: ZerobiasClientApp, useExisting: ZerobiasClientAppService },
    // ngx-library components use the Angular animations API (NG05105 without it), HttpClient, Material defaults,
    // and the `translate` pipe (TranslateService only comes from forRoot(); no loader — strings are set below).
    provideAnimationsAsync(),
    provideHttpClient(),
    ...provideZbDefaults(),
    importProvidersFrom(TranslateModule.forRoot()),
    provideAppInitializer(async () => {
      // Synchronous UI wiring first (before the async session bootstrap can suspend).
      inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-outlined');
      // The theme, created up front rather than by whatever component first injects it (the account menu, which the
      // shell hides in the portal's iframe): standalone it applies the saved light / dark preference; in the iframe it
      // listens for the portal's theme message, which the portal sends on `app_ready`.
      inject(ZbThemeService);
      const translate = inject(TranslateService);
      translate.setTranslation('en', ZB_LIBRARY_STRINGS, true);
      translate.setDefaultLang('en');
      translate.use('en');

      const client = inject(ZbClientService);
      const session = inject(ZbSessionService);
      await client.init();
      session.connect();
    }),
  ];
}

/**
 * English for ngx-library's own components — the package ships no dictionary (the portal apps load zb-ui-lib's
 * en.json). Verbatim from zb-ui-lib/src/lib/assets/i18n/en.json → "ZbRemoteTable". In the library this belongs with
 * the components themselves.
 */
const ZB_LIBRARY_STRINGS = {
  ZbRemoteTable: {
    All: 'All',
    Apply: 'Apply',
    Cancel: 'Cancel',
    Contains: 'Contains',
    FilterBy: 'Filter by',
    Filters: 'Filters',
    NoDataFound: 'No Items Found',
    Search: 'Search',
    SearchByKey: 'Search: {{label}}',
    SearchEllipsis: 'Search...',
    SeeMore: 'See more',
    SeeLess: 'See less',
    SortBy: 'Sort by',
  },
  Zb: {
    SideDrawer: { Close: 'Close' },
  },
};
