# physical-viewer

See a boundary's floor plans and the physical objects on them — rooms, zones, doors and windows, assets, objects and
security devices — in 2D and 3D, straight from the boundary's AuditGraph.

- **Boundaries** → pick one → **Floor plans** → open one → the **viewer**.
- The viewer: 2D / 3D, the plan's drawing underneath, an outline of everything on the plan, a details panel (full
  object data + raw JSON), layers, a colour legend, themes, a selection highlight.

Built on the ZeroBias **v2 client** + `@zerobias-org/ngx-library` (Angular 21), from `../example-angular-v2`.
About the app (for its listing): **[metadata/ABOUTME.md](./metadata/ABOUTME.md)**, with screenshots in `metadata/screenshots/`.
Agent / contributor guide: **[AGENTS.md](./AGENTS.md)**.

## Run it locally

```bash
export ZB_TOKEN='<platform api key>'          # private registry, for npm install
npm install
export API_KEY='<CI api key>'                 # the dev proxy signs /api calls to ci.zerobias.com with it
npm start                                      # http://localhost:4200/physical-viewer/
```

The physical test data lives on **CI** (boundary "Physical Space").

## Build & test

```bash
npm run build   # static bundle in dist/ (baseHref /physical-viewer/) — what CI deploys
npm test        # Vitest
```
