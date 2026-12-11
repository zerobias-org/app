# example-physical-viewer

A cleaned-up copy of `../physical-viewer` to fork: the same floor plans and viewer, without the demo extras (room
capture, effect themes, the portal test harness, the hidden app theme).

See a boundary's floor plans and the physical objects on them — rooms, zones, doors and windows, assets, objects and
security devices — in 2D and 3D, straight from the boundary's AuditGraph.

- **Floor plans**, by boundary → open one (`/floor-plans/<planId>`) → the **viewer**.
- The viewer: 2D / 3D, the plan's drawing underneath, an outline of everything on the plan, a details panel (full
  object data + raw JSON), layers, a colour legend, four colour themes (kind, room, height, alerts), a selection
  highlight.

Built on the ZeroBias **v2 client** + `@zerobias-org/ngx-library` (Angular 21), from `../example-angular-v2`.
Agent / contributor guide: **[AGENTS.md](./AGENTS.md)**.

## Routes

| Route | Page |
| --- | --- |
| `/` | redirects to `/floor-plans`, the first nav page, as every app's root does |
| `/floor-plans` | the floor plans, by boundary |
| `/floor-plans/<planId>` | a plan in the viewer; `<planId>` is the plan's AuditGraph object id, and the page finds its boundary |
| `/boundaries/<boundaryId>/plan?object=<planId>` | the old plan URL, redirected to `/floor-plans/<planId>` |

Inside the portal the frame keeps the portal's URL in step with these routes, so a plan's link survives a refresh.

## Run it locally

```bash
export ZB_TOKEN='<platform api key>'          # private registry, for npm install
npm install
export API_KEY='<CI api key>'                 # the dev proxy signs /api calls to ci.zerobias.com with it
npm start                                      # http://localhost:4200/example-physical-viewer/
```

The physical test data lives on **CI** (boundary "Physical Space").

## Build & test

```bash
npm run build   # static bundle in dist/ (baseHref /example-physical-viewer/) — what CI deploys
npm test        # Vitest
```

## As a platform app

This folder is also a platform app package: `index.yml` (the app in the catalog), `nav/` (its tile and pages),
`metadata/` (what the app picker shows about it) and the tile icons in `public/images/nav/`. After changing the nav
items (`src/app/core/nav.ts`), the routes or `zerobias.nav` in `package.json`, regenerate the nav:

```bash
npm run gen:nav
```
