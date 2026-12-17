"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SessionProvider } from "@/context/session-context";
import { CurrentUserProvider } from "@/context/CurrentUserContext";
import { AuthGate } from "@/components/AuthGate";
import { ActionForms } from "@/components/ActionForms";
import { isPublicRoute } from "@/lib/launcher";

/**
 * Every page needs a ZeroBias session, except the public ones (PUBLIC_ROUTES: /download).
 * Those render without the client: starting it would send a visitor with no session to the
 * login, and the launcher download must open for anyone.
 */
export function AppShell({ children }: { children: ReactNode }) {
  if (isPublicRoute(usePathname())) return <>{children}</>;
  return (
    <SessionProvider>
      <AuthGate>
        <CurrentUserProvider>
          {children}
          <ActionForms />
        </CurrentUserProvider>
      </AuthGate>
    </SessionProvider>
  );
}
