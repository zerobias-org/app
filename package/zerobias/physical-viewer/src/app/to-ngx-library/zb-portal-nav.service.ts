import { DestroyRef, Injectable, inject, type ProviderToken } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { ZerobiasClientAppService } from '@zerobias-com/zerobias-angular-client';
import { BrowserUtils, ZeroBiasMessageType, type ZbEnvironment } from '@zerobias-com/zerobias-client';
import { filter } from 'rxjs';

/**
 * TO MOVE → ngx-library (see ./README.md). Self-contained: no imports from the app.
 *
 * Keeps an app's route and the portal's URL in step when the app runs in the portal's iframe — the same
 * `app_ready` / `app_nav` contract the ui apps follow (zb-ui-lib ZerobiasAppRoot + NavigationService):
 *
 *   app → portal  `app_ready { app }`    once booted; the portal then sends the route it wants (a deep link)
 *   portal → app  `app_nav { pathname }` the app-relative route to show (`/boundaries/<id>/plan?id=…`)
 *   app → portal  `app_nav { pathname }` after each in-app navigation, prefixed with the app name, so the
 *                                        portal's URL — the one people refresh, bookmark and share — follows
 *
 * The portal owns deep links: it always loads the iframe at the app's entry URL and hands the route over, so the
 * CDN never sees a sub-route. Standalone (not in an iframe) `start()` does nothing; the URL is the app's own.
 * `ZbPortalAppShellComponent` calls `start()` — an app using the shell gets this for free.
 */
@Injectable({ providedIn: 'root' })
export class ZbPortalNavService {
  private readonly router = inject(Router);
  private readonly zbApp = inject(ZerobiasClientAppService);
  /** The client's environment — the same `'environment'` token the Angular client's services inject. */
  private readonly environment = inject('environment' as unknown as ProviderToken<ZbEnvironment>);
  private readonly destroyRef = inject(DestroyRef);
  /** Set while showing a route the portal asked for, so it isn't echoed back. */
  private fromPortal = false;
  private started = false;

  /** Start syncing (once). `appName` is the app's portal URL segment — its `<base href>` without slashes. */
  start(appName: string): void {
    if (this.started || !BrowserUtils.isIframeApp()) {
      return;
    }
    this.started = true;

    const onMessage = (event: MessageEvent) => {
      if (!event.isTrusted || event.origin !== this.portalOrigin() || event.data?.type !== ZeroBiasMessageType.APP_NAV) {
        return;
      }
      this.fromPortal = true;
      void this.router.navigateByUrl(this.appUrl(event.data.pathname), { replaceUrl: true })
        .finally(() => (this.fromPortal = false));
    };
    window.addEventListener('message', onMessage);
    this.destroyRef.onDestroy(() => window.removeEventListener('message', onMessage));

    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => {
        // Not the boot navigation (the entry URL — the portal is about to send the real route) and not a route
        // the portal just sent: only the user's own moves around the app.
        if (e.id === 1 || this.fromPortal) {
          return;
        }
        this.post({ type: ZeroBiasMessageType.APP_NAV, pathname: `/${appName}${e.urlAfterRedirects}` });
      });

    this.post({ type: ZeroBiasMessageType.APP_READY, app: appName });
  }

  /** Through the client (it targets the portal origin). The portal reads `pathname` / `app` off the message itself. */
  private post(message: { type: ZeroBiasMessageType; [key: string]: unknown }): void {
    this.zbApp.postMessage(message);
  }

  /** The portal's pathname as an app route: leading slash, and decoded when the portal sent it fully encoded. */
  private appUrl(pathname: unknown): string {
    let url = String(pathname ?? '');
    if (!url.includes('/') && url.includes('%')) {
      url = decodeURIComponent(url);
    }
    return `/${url.replace(/^\/+/, '')}`;
  }

  /** The origin the client posts to and accepts from (ZerobiasClientApp.getPortalOriginRoot, which is private). */
  private portalOrigin(): string {
    return this.environment.isLocalDev ? this.environment.localPortalOrigin ?? '' : location.origin;
  }
}
