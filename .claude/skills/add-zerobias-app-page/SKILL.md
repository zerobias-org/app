---
name: add-zerobias-app-page
description: Add a page (route + component + nav item) to a ZeroBias app made with create-app (Angular or React/Next.js), using scripts/add-page.mjs, then build the page. Use when someone asks to add a page, route, screen or tab to an app under package/<org>/<app>/.
---

# Add a page to a ZeroBias app

`scripts/add-page.mjs` adds the three pieces a page needs, so they stay in step. It tells the frameworks apart by
`next.config.ts`:

| | Angular | React (Next.js) |
| --- | --- | --- |
| the page | `src/app/pages/<page>/<page>.ts` (+ spec) | `src/app/<path>/page.tsx` |
| its route, above `// zb:routes` | `src/app/app.routes.ts` | `src/lib/routes.ts` (`ROUTES`) |
| its nav item, above `// zb:nav` | `src/app/core/nav.ts` | `src/lib/nav.ts` |

Each page starts with a heading and an empty state. Then it regenerates `nav/` (the left rail's item is
also a page in the portal nav).

## 1. Ask

- **Which app**: its name (e.g. `acme-floor-tracker`) or folder. If there's only one app they've been working on, say
  which you'll use.
- **Page name**: lowercase with hyphens, e.g. `audit-log` → class `AuditLogPage`.
- Optional (sensible defaults): the **label** (rail + heading; default: the name title-cased), the **path** (default:
  the page name; segments allowed, e.g. `reports/archived`, which nests under `/reports` in the portal nav), the rail
  **icon** (a Material Symbols name; default `article`), and whether it belongs in the **nav** (a detail page reached
  from another page usually doesn't: `--no-nav`).

Nav paths can't have route params. For a detail page with an id: Angular, add it with `--no-nav` and a static path,
then change the route's `path` to e.g. `reports/:reportId` by hand; React (static export, no `[id]` folders), add
it with `--no-nav` at a fixed path such as `reports/detail` and read the id from a query parameter
(`useSearchParams()`, `/reports/detail?id=…`).

## 2. Run it

From the repo root:

```bash
node scripts/add-page.mjs <app> <page> --json [--label "Audit log"] [--path audit-log] [--icon history] [--no-nav]
```

- `--json` prints `{ app, framework, page, className, path, label, icon, nav, opensHere, genNav, files, warnings }`.
- `opensHere: true` means this is the app's first nav page, so the app now opens on it: the root (`''`) redirects to
  it (Angular, above `// zb:routes`; React, `START` in `src/app/page.tsx`). Later pages leave the root alone; to open
  the app on another page, change that redirect. Never give a nav item the path `/`.
- Exit code 1 means nothing was written (the page or path exists, a bad name, or a marker is missing). If a marker
  (`// zb:routes` / `// zb:nav`) was deleted, put it back inside the array where entries go, or add the entries by hand
  in the same shape as the existing ones.
- `genNav` is `updated`, `failed`, `not installed` (run `npm install` in the app, then `npm run gen:nav`) or `skipped`.

## 3. Build the page

The script only makes a starter. Build what the user asked for in that page.

**Angular:**

- Use `@zerobias-org/ngx-library` components first (tables, panels, chips, empty states); check its exports before
  hand-rolling anything.
- Lists: copy `src/app/boilerplate/remote-table-example.ts` (`zb-remote-table`, `ZbRemoteTableContainerComponent`,
  `list()` → `setData()`).
- Platform calls: `inject(ZbSessionService).api()`, then e.g. `api.platformClient.getBoundaryApi()...`; ids as
  strings, `api.toUUID(id)` at the call. See `src/app/boilerplate/api-calls-example.ts`.
- Modern Angular: standalone, `ChangeDetectionStrategy.OnPush`, signals, `inject()`, `@if`/`@for`.
- Update the page's spec to cover what you built.

**React (Next.js):**

- Pages that call the API are client components (`"use client"`); the app is a static export, so no server code,
  no `[id]` folders.
- Use the app's components first (`src/components/`: `RemoteTable`, `EmptyState`, `Spinner`, `StatusDot`, …).
- Lists: copy `src/boilerplate/RemoteTableExample.tsx` (query state → `load()` → `RemoteTable`).
- Platform calls: `const { api } = useSession();` then e.g. `api.platformClient.getBoundaryApi()...`; ids as strings,
  `api.toUUID(id)` at the call. Moving to another app or a resource: `useSession().nav`. See
  `src/boilerplate/api-calls.ts`.
- Pure logic goes in `src/lib/` with a Vitest test beside it.

**Both:** colours and spacing from CSS variables (`var(--zb-text)`, …); no hardcoded colours, no `!important`.

**The app's metadata:** if the page adds something users will see, add it to **Features** in `metadata/ABOUTME.md`
(and **Data it uses**, if it reads or writes something new), in the same plain style. Offer a screenshot for
`metadata/screenshots/` (next number, e.g. `04-reports.png`; test data only), but don't take one unless asked.

## 4. Check it

In the app folder:

```bash
npm test
npm run gen:nav:check
npm run build
```

(React also: `npm run typecheck` and `npm run lint`.)

## Rules

- Add pages through the script so the route, nav item and portal nav stay in step.
- Don't commit or push unless asked; commit `nav/` with the page when they do.
- To try the script without touching the repo, add `--dest <temp-dir>` (an app created there with create-app's `--dest`).
