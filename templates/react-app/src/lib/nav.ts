import { BOILERPLATE_NAV } from "@/boilerplate/boilerplate";

/** One link in the shell's left rail. */
export type NavItem = {
  readonly label: string;
  /** App route, e.g. `/reports` (no base path). Must be in ROUTES (src/lib/routes.ts) and have a page. */
  readonly path: string;
  /** Material Symbols name. */
  readonly icon: string;
};

/**
 * The rail's links (shown standalone; in the portal, its own nav takes over). It starts with the starter pages only;
 * without them the rail shows an empty state until you add pages.
 *
 * Each item is also a page in the portal nav: `npm run gen:nav` reads this list, so every `path` must be in ROUTES.
 *
 *   { label: "Reports", path: "/reports", icon: "description" },
 */
export const NAV_ITEMS: readonly NavItem[] = [
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  // zb:nav
  // The starter pages (not in the portal nav). Remove this line and src/boilerplate/ when you're done with them.
  ...BOILERPLATE_NAV,
];
