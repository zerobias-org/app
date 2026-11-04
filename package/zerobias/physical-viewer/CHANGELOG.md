# Changelog

## 0.1.0 — 2026-10-16

- First version, scaffolded from `example-angular-v2` (v2 client bootstrap, SSO, org switcher, user menu kept; the
  demo pages removed).
- Home: a carousel row per boundary (all boundaries; ones without plans show an empty slot) of its floor plans as
  `mat-card`s (drawing as the card image; search narrows the
  cards and drops boundaries with no match) → floor plan viewer, with
  path routing. In the portal's iframe the route syncs
  both ways over the portal's `app_ready` / `app_nav` messages, so deep links live in the portal's URL and the CDN only
  ever serves the app's entry URL; the app's toolbar and rail hide there (the portal has its own). Both come from
  `<zb-portal-app-shell>` in `src/app/to-ngx-library/`, staged to move to ngx-library: hosting plumbing we provide,
  not something an external app should write.
- Physical viewer ported from the portal's `zb-physical-viewer`: 2D / 3D three.js scene over the plan's drawing,
  outline, resizable / collapsible details panel (full object data + raw JSON), layers, legend, themes (By kind,
  By room, By height, ZeroBias, Architect sketch, and the rest of the portal's themes), selection outline / halo / ring, hover outline.
- Data from the boundary GraphQL (queries with variables), trimmed to what the viewer draws.
- Local dev proxies `/api` to CI with `API_KEY`.
- `@zerobias-com/zerobias-angular-client` 2.0.49 (the Angular wrapper of the v2 client, as the portal apps use) instead
  of building the vanilla client by hand; current SDKs, `types-core-js` pinned to the SDKs' 2.0.4. Starts in the user's
  saved default org (`dana pkvs/default-org`) instead of the last org in the list.
