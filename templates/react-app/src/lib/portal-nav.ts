"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BrowserUtils,
  NavigationClient,
  ZeroBiasMessageType,
  type ZbEnvironment,
  type ZeroBiasMessage,
  type ZerobiasClientApi,
} from "@zerobias-com/zerobias-client";

type Router = ReturnType<typeof useRouter>;

/**
 * The client's NavigationClient with the Next.js router for moves inside the app. The React counterpart of the angular
 * client's NavigationService:
 *
 *  - `navigate(path, { queryParams, crossApp })` and `navigateToResource(id)` work in the portal's iframe and on their
 *    own: a route in this app goes through the router; another app or a resource goes through the portal (in the
 *    iframe, a message; on its own, a new tab on the portal).
 *  - `start()` keeps the app's route and the portal's URL in step while the app is in the portal's iframe:
 *
 *      app → portal  `app_ready { app }`    once booted; the portal then sends the route it wants (a deep link)
 *      portal → app  `app_nav { pathname }` the app-relative route to show
 *      app → portal  `app_nav { pathname }` after each move in the app, prefixed with the app name, so the portal's
 *                                           URL (the one people refresh, bookmark and share) follows
 */
export class PortalNavigation extends NavigationClient {
  private router: Router | null = null;

  constructor(api: ZerobiasClientApi, environment: Partial<ZbEnvironment>, appName: string) {
    super(api, { environment, appName });
  }

  setRouter(router: Router): void {
    this.router = router;
  }

  /** In the portal's iframe. */
  inPortal(): boolean {
    return this.isInPortal();
  }

  /** Report moves to the portal (from start()). */
  reportRouteChanges(): void {
    this.reportsRouteChanges = true;
  }

  /** Is this message the portal's, asking for a route? */
  isPortalNav(event: MessageEvent): boolean {
    return event.isTrusted && event.origin === originOf(this.messageOrigin()) && event.data?.type === ZeroBiasMessageType.APP_NAV;
  }

  post(message: ZeroBiasMessage): void {
    this.postToPortal(message);
  }

  protected override navigateInApp(url: string, opts: { replaceUrl: boolean }): void {
    if (!this.router) {
      super.navigateInApp(url, opts);
    } else if (opts.replaceUrl) {
      this.router.replace(url);
    } else {
      this.router.push(url);
    }
  }
}

/** A URL's origin (`http://localhost:3000/` → `http://localhost:3000`), as MessageEvent.origin gives it. */
export function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

/** The portal's pathname as an app route: one leading slash, decoded when the portal sent it fully encoded. */
export function portalRoute(pathname: unknown): string {
  let url = String(pathname ?? "");
  if (!url.includes("/") && url.includes("%")) url = decodeURIComponent(url);
  return `/${url.replace(/^\/+/, "")}`;
}

/** A Next pathname as the app route the portal shows: no trailing slash (trailingSlash is on), except the root. */
export function appRoute(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/**
 * Keep the route and the portal's URL in step (only in the portal's iframe; a no-op on its own). Call once, in the
 * shell, after the session is ready.
 */
export function usePortalNav(nav: PortalNavigation | undefined, appName: string): void {
  const router = useRouter();
  const pathname = usePathname();
  const fromPortal = useRef(false);
  const booted = useRef(false);
  const readySent = useRef(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!nav) return;
    nav.setRouter(router);
    if (!nav.inPortal()) return;
    nav.reportRouteChanges();
    const onMessage = (event: MessageEvent) => {
      if (!nav.isPortalNav(event)) return;
      fromPortal.current = true;
      router.replace(portalRoute(event.data.pathname));
    };
    window.addEventListener("message", onMessage);
    // Once, even when React runs this effect twice (StrictMode in dev): the portal answers each with the route.
    if (!readySent.current) {
      readySent.current = true;
      nav.post({ type: ZeroBiasMessageType.APP_READY, app: appName } as ZeroBiasMessage);
      setStarted(true);
    }
    return () => window.removeEventListener("message", onMessage);
  }, [nav, router, appName]);

  useEffect(() => {
    if (!nav || !started) return;
    // Not the boot route (the entry URL; the portal is about to send the real route) and not a route the portal just
    // sent: only the user's own moves around the app.
    if (!booted.current) {
      booted.current = true;
      return;
    }
    if (fromPortal.current) {
      fromPortal.current = false;
      return;
    }
    nav.post({ type: ZeroBiasMessageType.APP_NAV, pathname: `/${appName}${appRoute(pathname)}` } as ZeroBiasMessage);
  }, [nav, started, pathname, appName]);
}

const noSubscribe = () => () => {};

/** In the portal's iframe (false during the static prerender). It never changes while the page is open. */
export function useInPortal(): boolean {
  return useSyncExternalStore(noSubscribe, () => BrowserUtils.isIframeApp(), () => false);
}
