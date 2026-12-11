/**
 * The app's routes, for the portal nav generator (`npm run gen:nav`). Next.js routes by folder (src/app/<path>/page.tsx),
 * so this list repeats them; src/lib/routes.test.ts fails if the two drift apart.
 *
 * The detail pages take their record from the query string (`/projects/detail?id=…`): a static export can't have path
 * params. The portal's URL carries the query too (see usePortalNav in src/lib/portal-nav.ts).
 */
export const ROUTES = [
  { path: "" },
  { path: "home" },
  { path: "products" },
  { path: "pkv" },
  { path: "projects" },
  { path: "projects/detail" },
  { path: "boards" },
  { path: "boards/detail" },
  // The task drawer opens from ?selectedTask=<id>: gen:nav lists <app>/tasks?selectedTask={{taskId}} in the
  // resource_map, so the portal can open a task here.
  { path: "tasks", resourceQuery: { selectedTask: "task" } },
  { path: "module" },
] as const;
