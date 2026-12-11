/** One link in the shell's left rail. */
export type NavItem = {
  readonly label: string;
  /** App route, e.g. `/products` (no base path). Must be in ROUTES (src/lib/routes.ts) and have a page. */
  readonly path: string;
  /** Material Symbols name. */
  readonly icon: string;
};

/**
 * The rail's links (shown standalone; in the portal, its own nav takes over), in rail order: Home, then one per demo.
 *
 * Each item is also a page in the portal nav: `npm run gen:nav` reads this list without running any code, so it stays
 * a plain literal and every `path` must be in ROUTES. It repeats the demo registry's links (DEMOS in src/lib/demos.ts,
 * which drives the home page's cards); src/lib/routes.test.ts fails if the two drift apart.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Home", path: "/home", icon: "home" },
  { label: "Products", path: "/products", icon: "inventory_2" },
  { label: "Key-Value", path: "/pkv", icon: "key" },
  { label: "Projects", path: "/projects", icon: "account_tree" },
  { label: "Boards", path: "/boards", icon: "space_dashboard" },
  { label: "Tasks", path: "/tasks", icon: "checklist" },
  { label: "Module", path: "/module", icon: "extension" },
];
