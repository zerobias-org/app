# App Template

A ZeroBias app (React 19, Next.js 16, static export), made with
`node scripts/create-app.mjs --framework react`: the ZeroBias app frame, three starter pages, and empty states for
when you've removed them. It works with `@zerobias-com/zerobias-client` (the vanilla client) only.

## What you get

- **The frame** (`src/components/AppShell.tsx`, `Header.tsx`, `UserMenu.tsx`, `OrgSwitcher.tsx`): on its own, the
  portal-styled header, the account menu (org switcher, theme, API key, sign out) and a left rail; inside the portal's
  iframe, just your pages, with the route kept in step with the portal URL (`src/lib/portal-nav.ts`).
- **The session** (`src/context/session-context.tsx`): `useSession()` gives `user`, `org`, `api` (every platform API)
  and `nav` (routes here, other apps, resources; in the portal or on its own).
- **Starter pages** (`src/boilerplate/`, routed from `src/app/readme/` and `src/app/examples/`): **Read me**,
  **Remote table** (`RemoteTable` over a server-paged, sortable, filterable endpoint) and **API calls** (platform calls,
  run live). They're for you, not your users, and aren't in the portal nav.
- **Empty states:** without the starter pages, the rail shows "No pages yet" and the home page shows the next steps.
- **Portal nav:** `npm run gen:nav` writes the platform nav YAML from `src/lib/nav.ts` and `src/lib/routes.ts`
  (`scripts/gen-nav.mjs`, a copy of the angular client's `zb-gen-nav` until it moves into the vanilla client).
- **Metadata** (`metadata/`): `ABOUTME.md` (the app in words: what it does, who it's for, features, data, what an
  org needs), `screenshots/` (images and videos) and a `README.md` with the conventions. Not built or
  deployed.
- **App icons:** `public/images/nav/{color,white}/app_app_template.svg`, the default icons. The portal tile uses them,
  and so does the header. Replace them with your own (same names).
- **The portal's look:** its design tokens (`src/styles/_tokens.generated.scss`, from `@zerobias-org/ngx-library` via
  example-nextjs-v2's `npm run ingest:tokens`) and a light/dark theme that follows the portal's.

## Run it

```bash
export ZB_TOKEN='<a ZeroBias API key>'   # npm install reads @zerobias-* packages with it
npm install
export API_KEY='<your CI ZeroBias API key>'
npm run dev                              # http://localhost:3000/
npm test
```

Local dev talks to `https://ci.zerobias.com` (`.env.development`, committed: the key comes from `$API_KEY`, never
the file) and sends your key with each request. `npm run build` writes the static export to `dist/`, served at
`/app-template/` (`.env.production`); a deployed app uses the platform session.

## Commands

| Where | Command | What |
| --- | --- | --- |
| repo root | `node scripts/create-app.mjs --org <org> --app <app> --framework react` | A new app, `package/<org>/<app>/`, from this boilerplate |
| repo root | `node scripts/add-page.mjs app-template <page>` | A page: `page.tsx`, route, nav item, portal nav (`--label`, `--path`, `--icon`, `--no-nav`) |
| repo root | `node --test scripts/app-scripts.test.mjs` | The scripts' tests |
| this app | `npm run dev` / `npm test` / `npm run build` | Run, test, build |
| this app | `npm run typecheck` / `npm run lint` | Types and lint |
| this app | `npm run gen:nav` / `npm run gen:nav:check` | Write / check the portal nav YAML |

## Add a page

From the repo root, `node scripts/add-page.mjs app-template <page-name>` (e.g. `reports`, `--icon description`) adds
the page, its route and its nav item, and updates `nav/`. Then build the page. By hand:

1. Add `src/app/<path>/page.tsx` (Next.js routes by folder).
2. Add `{ path: "<path>" }` to `ROUTES` in `src/lib/routes.ts` (the nav generator reads it; `routes.test.ts` checks it
   matches the folders).
3. Add a nav item in `src/lib/nav.ts`: `{ label: "Reports", path: "/reports", icon: "description" }`.
4. Run `npm run gen:nav` and commit `nav/`. CI runs `npm run gen:nav:check`.

A detail page with an id: static export can't prerender `[id]` folders, so use a fixed path and a query parameter
(`/reports/detail?id=…`, read with `useSearchParams()`), added with `--no-nav`. In the portal the query goes into its
URL with the route, so a refresh or a shared link comes back to the same record.

The portal nav needs at least one nav item of your own, so `gen:nav` fails until you add your first page.

## AI skills

The repo's `.claude/skills/` has two skills an AI agent can follow (Claude Code picks them up; point other agents at
the `SKILL.md` files): **`create-zerobias-app`** (asks for your org slug, app name and framework, runs `create-app`,
checks the app) and **`add-zerobias-app-page`** (runs `add-page`, builds the page, runs the checks).

## Remove the starter pages

Delete `src/boilerplate/`, `src/app/readme/`, `src/app/examples/` and `src/styles/_boilerplate.scss` (and its `@use`
in `main.scss`), the `...BOILERPLATE_NAV` line in `src/lib/nav.ts`, the `BOILERPLATE_ROUTES` import and spread in
`src/lib/routes.test.ts`, and the starter-pages import in `src/app/page.tsx` (set `START` to `null`).

## Before you publish

- `package.json` → `zerobias.nav`: `name`, `description`, `appOrder` (tile position) and `tileForegroundColor` (your
  accent; pick one no other app uses). `baseHref` is your app's path; create-app sets it.
- `package.json` → `zerobias.package` is the app's code in the platform; leave it as create-app set it. Once the app
  is loaded there, the orgs that added it are tied to that code (the repo's `AGENTS.md`, *The platform package*).
- `index.yml` is the app as the platform's catalog lists it: write its `description` and `publisher`, and keep its
  `name` the same as `zerobias.nav.name`. Leave its `id` alone: the app's reviews are tied to it.
- Replace the default icons: `node scripts/make-icon.mjs <app> --glyph <file> --accent '#rrggbb'` from the repo root
  draws both in the platform's style (see the `make-zerobias-app-icon` skill and `scripts/icon-glyphs/`).
- Fill in `metadata/ABOUTME.md`, and with the app running, take its screenshots:
  `node scripts/app-screenshots.mjs <app> --origin <dev server>` (the `take-zerobias-app-screenshots` skill).
- Stage the app (`git add`), run `zbb gate` in its folder and commit the `gate-stamp.json` it writes: publishing
  refuses a stale stamp. Which loader the gate checks the app with, and when it needs `DATALOADER_ENV=dev`, is in
  the repo's `AGENTS.md`, *zbb and Gradle*. `build.gradle.kts` is what makes the app a package zbb knows; leave it.
- To publish the app for your org alone, set `zerobias.orgId` and run `zbb publishOrg` (same section).
- One app per PR: see the repo's `AGENTS.md`.
