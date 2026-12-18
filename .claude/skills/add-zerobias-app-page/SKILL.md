---
name: add-zerobias-app-page
description: Add a page (route + component + nav item) to a ZeroBias app made with create-app (Angular or React/Next.js), using scripts/add-page.mjs, then build the page. Use when someone asks to add a page, route, screen or tab to an app under package/<org>/<app>/.
---

# Add a page to a ZeroBias app

> ## ⛔ CHANGE SHARED FILES IN zerobias-org/app ONLY. zerobias-com/app GETS THEM BY SYNC ONLY.
>
> zerobias-org/app is the one source of the app tooling. This includes `templates/`, the skills in `.claude/`,
> `scripts/`, the CI in `.github/`, the Gradle files, `AGENTS.md` and `CLAUDE.md`.
>
> - Make every change to a shared file in a PR to zerobias-org/app.
> - Never edit a shared file in zerobias-com/app. The next sync overwrites the edit or deletes the file.
> - zerobias-com/app gets shared files only from `scripts/sync-tooling.mjs`. Run it there on a branch named
>   `chore/sync-tooling`, from `dev`, and open the PR by hand.
> - In zerobias-com/app, change only `package/`, `README.md`, `REPO.md` and the `name` line of `zbb.yaml`.
> - Do not copy a shared file between the two repos by hand.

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

Nav paths can't have route params. A page for one item is a **resource page** when the item is a platform resource
(a standard, an element, a boundary, a task, a catalog app…): see *Resource pages* below. React (static export, no
`[id]` folders) can't have route params: add the page with `--no-nav` at a fixed path such as `reports/detail` and read
the id from a query parameter (`useSearchParams()`, `/reports/detail?id=…`).

### Resource pages (Angular)

The portal opens a resource (a deep link, "open" on a task's link…) at a page that shows it, and an app can offer
such pages. Its routes say which, and `zb-gen-nav` writes them into the app's `nav/app/<key>.yml` as `resource_map`
for the portal to merge with its own. So the param names are the contract:

- The route's **last** param names the resource type, `:<resourceType>Id` in camelCase: `:standardId` → `standard`,
  `:catalogAppId` → `catalog_app`, `:boundaryId` → `boundary`.
- The portal fills **every** param in the route from the resource and its parents, by the same names, so each one is
  `:<type>Id` too: `standards/:standardId/elements/:elementId` opens an element under its own standard;
  `:boundaryId` takes the boundary the resource is in. A param named anything else (`:id`, `:slug`) can't be filled:
  add-page refuses it and zb-gen-nav leaves such a route out of the map with a warning.
- Use the platform's resource type names (the `type` of the resource in its API), not the app's own words.
- Add each level with `--no-nav --path <list>/:<type>Id[/...]`, and link to it from the list page above it. Read the
  params with `ActivatedRoute.paramMap`; nest under a componentless parent route (`path: 'standards/:standardId',
  children: [...]`) so the children inherit its params, or keep the full path on each route; both give the same map.
- Worked example: `package/zerobias/example-angular-v2` (Standards → a standard → its elements → an element), its
  `src/app/app.routes.ts` and `nav/app/example_angular_v2.yml`.

### Panels and dialogs: a resource opened from a query param (Angular and React)

When a list page shows one item in a drawer, panel or dialog, the id is a query param, not a route param: a task list
opening `/tasks?selectedTask=<id>`, as the portal's own task drawer does. Routes can't say that, so the page declares
it on its route, and zb-gen-nav writes `<app>/tasks?selectedTask={{taskId}}` into the resource_map:

```ts
// Angular, src/app/app.routes.ts
{ path: 'tasks', loadComponent: …, data: { resourceQuery: { selectedTask: 'task' } } },
// React, src/lib/routes.ts (a static export, so this is the only kind of resource page it has)
{ path: "tasks", resourceQuery: { selectedTask: "task" } },
```

- `{ <query key>: '<resource type>' }`: the key is the app's own (use `selected<Type>`); the type is the platform's,
  in snake_case (`task`, `catalog_app`). Path params on the same route follow the `:<type>Id` rule.
- add-page writes it for either framework: `--resource-query selectedTask=task` (repeatable).
- The page must make the URL the state:
  1. **On load**, read the param and open the panel for that id (and say so if it can't load it).
  2. **However it closes** (its button, Escape, a backdrop), take the param out of the URL; otherwise selecting the
     same item again changes nothing.
  3. **When the selection changes**, set the param (`router.navigate([], { queryParams: { selectedTask: id },
     queryParamsHandling: 'merge' })`), so Back, a shared link and the portal all open the same item.
- Several templates for one type keep route order, and the portal takes the first it can fill: put the route you
  prefer first (a dedicated `tasks/:taskId` page before a panel, or the other way round).
- Worked examples: the Tasks page of example-angular-v2 and of example-nextjs-v2 (`?selectedTask=` opens the task
  drawer). React: read the param with `useSearchParams()` in a component under a `<Suspense>` boundary (a static
  export needs it), and navigate with `router.push("/tasks?selectedTask=…", { scroll: false })`.

## 2. Run it

From the repo root:

```bash
node scripts/add-page.mjs <app> <page> --json [--label "Audit log"] [--path audit-log] [--icon history] [--no-nav]
```

A list page that opens a task in a drawer from `?selectedTask=` (Angular or React):

```bash
node scripts/add-page.mjs <app> tasks --json --icon checklist --resource-query selectedTask=task
```

A resource page (Angular), e.g. a standard and its elements:

```bash
node scripts/add-page.mjs <app> standards --json --icon menu_book
node scripts/add-page.mjs <app> standard --json --no-nav --path 'standards/:standardId'
node scripts/add-page.mjs <app> element --json --no-nav --path 'standards/:standardId/elements/:elementId'
```

- `--json` prints `{ app, framework, page, className, path, label, icon, resourceType, resourceQuery, nav, opensHere,
  genNav, files, warnings }`. `resourceType` is the type a resource page shows (`standard` for
  `standards/:standardId`), else null; `resourceQuery` the `--resource-query` pairs (`{ selectedTask: 'task' }`).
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
- Library components (ngx-library, and zerobias-angular-client's entry points such as `/markdown-viewer`) show
  translation keys only. Add the keys of each one the page uses with `npx zb-i18n add <selector or class>` (they land
  in `src/i18n/en.json` with the library's English) and run `npm run i18n:check`.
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

After adding a resource page, look at `resource_map` in `nav/app/<key>.yml`: each resource page should be there under
its type, with the app's path in front (`<app>/standards/{{standardId}}`). A route missing from it got a warning from
`npm run gen:nav`.

(React also: `npm run typecheck` and `npm run lint`.)

## Rules

- Add pages through the script so the route, nav item and portal nav stay in step.
- Don't commit or push unless asked; commit `nav/` with the page when they do.
- To try the script without touching the repo, add `--dest <temp-dir>` (an app created there with create-app's `--dest`).
