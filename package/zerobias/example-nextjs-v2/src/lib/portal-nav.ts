"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
 *
 *    A route's query string travels with it, inside `pathname` (`/my-app/items/detail?id=…`), the way
 *    NavigationClient.navigate sends `queryParams`: a static export has no path params, so a detail page's record is
 *    in the query, and the portal's URL needs it to come back to the same record.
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

/**
 * The portal's pathname as an app route: one leading slash, decoded when the portal sent it fully encoded. A query
 * string (`/items/detail?id=1`) stays on it, so the router lands on the same record.
 */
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
 * An app route with its query (`/items/detail?id=1`), in one form whichever way it was written: the pathname through
 * appRoute, the query without its `?` (none when empty). For telling whether two routes are the same place.
 */
export function routeWithQuery(pathname: string, search = ""): string {
  const query = search.replace(/^\?/, "");
  return `${appRoute(pathname)}${query ? `?${query}` : ""}`;
}

/** An app route as one string (`/items/detail/?id=1` → `/items/detail?id=1`), for comparing it with the current one. */
export function normalRoute(route: string): string {
  const at = route.indexOf("?");
  return at < 0 ? routeWithQuery(route) : routeWithQuery(route.slice(0, at), route.slice(at + 1));
}

/** What `app_nav` tells the portal: the app's name, then its route and query (`/my-app/items/detail?id=1`). */
export function portalPath(appName: string, pathname: string, search = ""): string {
  return `/${appName}${routeWithQuery(pathname, search)}`;
}

/**
 * Keep the route (path and query) and the portal's URL in step (only in the portal's iframe; a no-op on its own). Call
 * once, in the shell, after the session is ready. It reads the query with useSearchParams, so the component that calls
 * it must sit under a <Suspense> boundary (a static export can't prerender the query); see AppShell's PortalNavSync.
 */
export function usePortalNav(nav: PortalNavigation | undefined, appName: string): void {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const route = routeWithQuery(pathname, search);
  // The route the portal just sent, until the app has moved there: that move isn't reported back.
  const fromPortal = useRef<string | null>(null);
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
      const target = portalRoute(event.data.pathname);
      fromPortal.current = normalRoute(target);
      router.replace(target);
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
    // sent: only the user's own moves around the app, a new query on the same page included.
    if (!booted.current) {
      booted.current = true;
      return;
    }
    if (fromPortal.current !== null) {
      const sent = fromPortal.current;
      fromPortal.current = null;
      if (sent === route) return;
    }
    nav.post({ type: ZeroBiasMessageType.APP_NAV, pathname: portalPath(appName, pathname, search) } as ZeroBiasMessage);
  }, [nav, started, route, pathname, search, appName]);
}

const noSubscribe = () => () => {};

/** In the portal's iframe (false during the static prerender). It never changes while the page is open. */
export function useInPortal(): boolean {
  return useSyncExternalStore(noSubscribe, () => BrowserUtils.isIframeApp(), () => false);
}
