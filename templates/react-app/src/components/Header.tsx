"use client";

import Link from "next/link";
import { UserMenu } from "./UserMenu";
import { APP_NAME, APP_TITLE } from "@/lib/app";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * The portal-styled top bar, shown when the app runs on its own: the app's tile icon, "ZeroBias", the app's title and
 * the account menu. In the portal's iframe the portal shows its own (see AppShell).
 */
export function Header() {
  return (
    <>
      <header className="app-header">
        <div className="app-header-left">
          <Link href="/" className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="brand-icon" src={`${BASE_PATH}/images/nav/color/app_${APP_NAME.replace(/-/g, "_")}.svg`}
              alt="" width={36} height={36} />
            <span className="brand-name">ZeroBias</span>
            <span className="brand-sub">{APP_TITLE}</span>
          </Link>
        </div>
        <div className="app-header-right">
          <UserMenu />
        </div>
      </header>
      {/* The portal's 4px accent strip, a separate element so the bar stays 64px. */}
      <div className="zb-ui-bar" />
    </>
  );
}
