"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Header } from "./Header";
import { EmptyState } from "./EmptyState";
import { useSession } from "@/context/session-context";
import { NAV_ITEMS } from "@/lib/nav";
import { APP_NAME } from "@/lib/app";
import { appRoute, useInPortal, usePortalNav, type PortalNavigation } from "@/lib/portal-nav";

/**
 * The app's frame around its pages:
 *
 *  - On its own: the portal-styled header (account menu: org switcher, theme, API key, sign out) and a left rail of
 *    NAV_ITEMS, with an empty state while there are none.
 *  - In the portal's iframe: just the pages (the portal shows its own header and nav), with the route and its query
 *    kept in step with the portal's URL (usePortalNav).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { nav } = useSession();
  const inPortal = useInPortal();
  const pathname = appRoute(usePathname());
  // usePortalNav reads the query (useSearchParams), which a static export can only do under a Suspense boundary.
  const sync = (
    <Suspense fallback={null}>
      <PortalNavSync nav={nav} />
    </Suspense>
  );

  if (inPortal) {
    return (
      <>
        {sync}
        <main className="content in-portal">{children}</main>
      </>
    );
  }

  return (
    <>
      {sync}
      <Header />
      <div className="app-shell">
        <nav className="app-rail" aria-label="Navigation">
          {NAV_ITEMS.length ? (
            <ul>
              {NAV_ITEMS.map((item) => {
                const active = item.path === "/" ? pathname === "/" : pathname === item.path || pathname.startsWith(`${item.path}/`);
                return (
                  <li key={item.path}>
                    <Link href={item.path} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
                      <span className="material-symbols-outlined" aria-hidden>{item.icon}</span>
                      <span className="app-rail-label">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            // No pages yet: what each one needs. Gone once src/lib/nav.ts has an item.
            <EmptyState icon="add_circle_outline" title="No pages yet" testId="shell-rail-empty">
              <span className="hint">Each page here needs:</span>
              <ol>
                <li>a page in <code>src/app/&lt;path&gt;/page.tsx</code></li>
                <li>its path in <code>src/lib/routes.ts</code></li>
                <li>a nav item in <code>src/lib/nav.ts</code></li>
              </ol>
            </EmptyState>
          )}
        </nav>
        <main className="content">{children}</main>
      </div>
    </>
  );
}

/** Keeps the route and the portal's URL in step (renders nothing). */
function PortalNavSync({ nav }: { nav: PortalNavigation | undefined }) {
  usePortalNav(nav, APP_NAME);
  return null;
}
