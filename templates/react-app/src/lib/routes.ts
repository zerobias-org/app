/**
 * The app's routes, for the portal nav generator (`npm run gen:nav`). Next.js routes by folder (src/app/<path>/page.tsx),
 * so this list repeats them; src/lib/routes.test.ts fails if the two drift apart.
 */
export const ROUTES = [
  { path: "" },
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  // zb:routes
] as const;
