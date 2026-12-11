# App Template

A ZeroBias app (Angular 21), made with `node scripts/create-app.mjs`: the ZeroBias app frame, three starter pages, and
empty states for when you've removed them.

## What you get

- **The frame** (`src/app/frame/`): standalone, the portal-styled toolbar, account menu (org switcher, theme, API key,
  sign out) and a left rail; inside the portal's iframe, just your pages, with routes kept in step with the portal URL.
  See `src/app/frame/README.md`.
- **Starter pages** (`src/app/boilerplate/`): **Read me** (how the app is put together and what to do next),
  **Remote table** (`zb-remote-table` over a server-paged, sortable, filterable endpoint) and **API calls** (platform
  calls through the client, run live). They're for you, not your users, and aren't in the portal nav. To remove them,
  delete the folder and the `...BOILERPLATE_ROUTES` / `...BOILERPLATE_NAV` lines.
- **Empty states:** without the starter pages, the rail shows "No pages yet" and the home page shows the next steps.
- **Portal nav:** `npm run gen:nav` (`zb-gen-nav`) writes the platform nav YAML from your nav items and routes.
- **Metadata** (`metadata/`): `ABOUTME.md` (the app in words: what it does, who it's for, features, data, what an
  org needs), `screenshots/` (images and videos) and a `README.md` with the conventions. Not built or
  deployed.
- **App icons:** `public/images/nav/{color,white}/app_app_template.svg`, the default icons. The portal tile uses
  them, and so does the toolbar. Replace them with your own (same names).

## Run it

```bash
export ZB_TOKEN='<a ZeroBias API key>'   # npm install reads @zerobias-* packages with it
npm install
export API_KEY='<your CI ZeroBias API key>'
npm start                                # http://localhost:4200/app-template/
npm test
```

Local dev talks to `https://ci.zerobias.com` through `proxy.conf.js`, which adds your `API_KEY`.

## Add a page

From the repo root, `node scripts/add-page.mjs app-template <page-name>` (e.g. `reports`, `--icon description`) adds
the component, its route and its nav item, and updates `nav/`. Then build the page. By hand:

1. Build it in `src/app/pages/` (use `@zerobias-org/ngx-library` components: tables, panels, empty states).
2. Add its route in `src/app/app.routes.ts`.
3. Add a nav item in `src/app/core/nav.ts`: `{ label: 'Reports', path: '/reports', icon: 'description' }`.
4. Run `npm run gen:nav` and commit `nav/`. CI runs `npm run gen:nav:check`.

The portal nav needs at least one nav item, so `gen:nav` fails until you add your first page.

## Commands

| Where | Command | What |
| --- | --- | --- |
| repo root | `node scripts/create-app.mjs --org <org> --app <app>` | A new app, `package/<org>/<app>/`, from this boilerplate (`--framework react` for the React one) |
| repo root | `node scripts/add-page.mjs app-template <page>` | A page: component, route, nav item, portal nav (`--label`, `--path`, `--icon`, `--no-nav`) |
| repo root | `node --test scripts/app-scripts.test.mjs` | The scripts' tests |
| this app | `npm start` / `npm test` / `npm run build` | Run, test, build |
| this app | `npm run gen:nav` / `npm run gen:nav:check` | Write / check the portal nav YAML |

The repo scripts take `--help`, and `--json` for scripts and AI agents.

## AI skills

The repo's `.claude/skills/` has two skills an AI agent can follow (Claude Code picks them up; point other agents at
the `SKILL.md` files):

- **`create-zerobias-app`**: asks for your org slug, app name and framework, runs `create-app`, checks the app tests and builds.
- **`add-zerobias-app-page`**: runs `add-page`, builds the page you asked for, runs the tests, nav check and build.

## Before you publish

- `package.json` → `zerobias.nav`: `name`, `description`, `appOrder` (tile position) and `tileForegroundColor` (your
  accent; pick one no other app uses).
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
