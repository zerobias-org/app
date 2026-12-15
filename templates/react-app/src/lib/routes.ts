/**
 * The app's routes, for the portal nav generator (`npm run gen:nav`). Next.js routes by folder (src/app/<path>/page.tsx),
 * so this list repeats them; src/lib/routes.test.ts fails if the two drift apart.
 *
 * A list page that opens a platform resource in a drawer or dialog from a query param declares it on its entry,
 * `{ path: "<list page>", resourceQuery: { selectedTask: "task" } }`: `npm run gen:nav` lists it in the app's resource_map
 * (`<app>/<list page>?selectedTask={{taskId}}`), so the portal can open a task there. The page must open the panel from the
 * param on load and keep the param in step with the selection (see the add-zerobias-app-page skill).
 */
export const ROUTES = [
  { path: "" },
  // Your pages. `node scripts/add-page.mjs` adds each one above the marker; keep the marker.
  // zb:routes
] as const;
