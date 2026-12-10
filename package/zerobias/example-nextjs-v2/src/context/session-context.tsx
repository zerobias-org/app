"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Subscription } from "rxjs";
import type { Org, WhoAmI } from "@zerobias-com/dana-sdk";
import type { ZerobiasClientApi } from "@zerobias-com/zerobias-client";
import { getZerobiasAppService } from "@/lib/zerobias-app-service";
import { PortalNavigation } from "@/lib/portal-nav";
import { APP_NAME } from "@/lib/app";
import { env } from "@/lib/env";

type SessionState = {
  /** True once the client has initialized and the first whoAmI has resolved. */
  ready: boolean;
  user: WhoAmI | undefined;
  org: Org | undefined;
  /** Direct SDK access for feature pages. Undefined until ready. */
  api: ZerobiasClientApi | undefined;
  /** Moving around: in-app routes, other apps, resources; in the portal's iframe or on its own. Undefined until ready. */
  nav: PortalNavigation | undefined;
  selectOrg: (org: Org) => Promise<void>;
  logout: () => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within <SessionProvider>");
  }
  return ctx;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<WhoAmI | undefined>(undefined);
  const [org, setOrg] = useState<Org | undefined>(undefined);
  const [api, setApi] = useState<ZerobiasClientApi | undefined>(undefined);
  const [nav, setNav] = useState<PortalNavigation | undefined>(undefined);

  useEffect(() => {
    let mounted = true;
    const subs: Subscription[] = [];

    getZerobiasAppService()
      .then((service) => {
        if (!mounted) return;
        setApi(service.api);
        setNav(new PortalNavigation(service.api, { isLocalDev: env.isLocalDev, portalOrigin: env.portalOrigin,
          localPortalOrigin: env.localPortalOrigin }, APP_NAME));

        subs.push(service.app.getWhoAmI().subscribe((u) => mounted && setUser(u)));
        subs.push(
          service.app.getCurrentOrg().subscribe((o) => mounted && setOrg(o)),
        );
        setReady(true);
      })
      .catch((err) => {
        // init() failure (network, etc). In prod a missing session redirects
        // rather than rejecting, so a reject here is a genuine bootstrap error.
        console.error("ZeroBias client bootstrap failed", err);
      });

    return () => {
      mounted = false;
      subs.forEach((s) => s.unsubscribe());
    };
  }, []);

  const value = useMemo<SessionState>(
    () => ({
      ready,
      user,
      org,
      api,
      nav,
      // Switch org, then restart the app at its entry URL: everything loaded belongs to the old org, and a deep link
      // into its data wouldn't resolve in the new one.
      selectOrg: async (next: Org) => {
        const service = await getZerobiasAppService();
        const current = org?.id?.toString();
        await service.app.selectOrg(next);
        if (next.id?.toString() !== current) {
          // A full reload on purpose (not router.push): it drops everything loaded for the old org. An absolute URL, at
          // the app's base path.
          window.location.assign(new URL(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`, window.location.origin).href);
        }
      },
      logout: () => {
        void getZerobiasAppService().then((service) => service.app.onLogout());
      },
    }),
    [ready, user, org, api, nav],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
