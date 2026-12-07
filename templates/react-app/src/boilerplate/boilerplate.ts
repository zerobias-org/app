import type { NavItem } from "@/lib/nav";

/**
 * The starter pages: a read-me and two worked examples. They're for you, not your users. To remove them, delete this
 * folder, their page folders (src/app/readme/, src/app/examples/), and the `...BOILERPLATE_NAV` line in
 * src/lib/nav.ts; src/app/page.tsx then shows the empty home page.
 *
 * They aren't in the portal nav: the generator only reads the literal items in src/lib/nav.ts, not this spread.
 */
export const BOILERPLATE_ROUTES = [
  { path: "readme" },
  { path: "examples/remote-table" },
  { path: "examples/api-calls" },
] as const;

export const BOILERPLATE_NAV: readonly NavItem[] = [
  { label: "Read me", path: "/readme", icon: "menu_book" },
  { label: "Remote table", path: "/examples/remote-table", icon: "table_rows" },
  { label: "API calls", path: "/examples/api-calls", icon: "api" },
];

/** Where the app opens while the starter pages are in. */
export const BOILERPLATE_HOME = "/readme";
