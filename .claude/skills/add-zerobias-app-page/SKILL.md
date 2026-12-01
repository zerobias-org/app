---
name: add-zerobias-app-page
description: Add a page (route + component + nav item) to a ZeroBias app made with create-app, using scripts/add-page.mjs, then build the page. Use when someone asks to add a page, route, screen or tab to an app under package/<org>/<app>/.
---

# Add a page to a ZeroBias app

`scripts/add-page.mjs` adds the three pieces a page needs, so they stay in step:

1. the component, `src/app/pages/<page>/<page>.ts` (+ a spec), a starter with a heading and an empty state;
2. its route in `src/app/app.routes.ts`, above the `// zb:routes` marker;
3. its nav item in `src/app/core/nav.ts`, above the `// zb:nav` marker (the left rail, and a page in the portal nav);

then runs `zb-gen-nav` so `generated_nav/` includes it.

## 1. Ask

- **Which app**: its name (e.g. `acme-floor-tracker`) or folder. If there's only one app they've been working on, say
  which you'll use.
- **Page name**: lowercase with hyphens, e.g. `audit-log` → class `AuditLogPage`.
- Optional (sensible defaults): the **label** (rail + heading; default: the name title-cased), the **path** (default:
  the page name; segments allowed, e.g. `reports/archived`, which nests under `/reports` in the portal nav), the rail
  **icon** (a Material Symbols name; default `article`), and whether it belongs in the **nav** (a detail page reached
  from another page usually doesn't: `--no-nav`).

Nav paths can't have route params (`:id`). For a detail page with a param, add it with `--no-nav` and a static
path, then change the route's `path` to e.g. `reports/:reportId` by hand.

## 2. Run it

From the repo root:

```bash
node scripts/add-page.mjs <app> <page> --json [--label "Audit log"] [--path audit-log] [--icon history] [--no-nav]
```

- `--json` prints `{ app, page, className, path, label, icon, nav, genNav, files, warnings }`.
- Exit code 1 means nothing was written (the page or path exists, a bad name, or a marker is missing). If a marker
  (`// zb:routes` / `// zb:nav`) was deleted, put it back inside the array where entries go, or add the entries by hand
  in the same shape as the existing ones.
- `genNav` is `updated`, `failed`, `not installed` (run `npm install` in the app, then `npm run gen:nav`) or `skipped`.

## 3. Build the page

The script only makes a starter. Build what the user asked for in that component:

- Use `@zerobias-org/ngx-library` components first (tables, panels, chips, empty states); check its exports before
  hand-rolling anything.
- Lists: copy the pattern in `src/app/boilerplate/remote-table-example.ts` (`zb-remote-table`,
  `ZbRemoteTableContainerComponent`, `list()` → `setData()`).
- Platform calls: `inject(ZbSessionService).api()`, then e.g. `api.platformClient.getBoundaryApi()...`; ids as
  strings, `api.toUUID(id)` at the call. See `src/app/boilerplate/api-calls-example.ts`.
- Modern Angular: standalone, `ChangeDetectionStrategy.OnPush`, signals, `inject()`, `@if`/`@for`.
- Colours and spacing from CSS variables (`var(--zb-text)`, `var(--zb-spacing-md)`, …); no hardcoded colours, no
  `!important`.
- Update the page's spec to cover what you built.

## 4. Check it

In the app folder:

```bash
npm test
npm run gen:nav:check
npm run build
```

## Rules

- Add pages through the script so the route, nav item and portal nav stay in step.
- Don't commit or push unless asked; commit `generated_nav/` with the page when they do.
- To try the script without touching the repo, add `--dest <temp-dir>` (an app created there with create-app's `--dest`).
