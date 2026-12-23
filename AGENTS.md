# AGENTS.md — ZeroBias app repo

> ## ⛔ CHANGE SHARED FILES IN zerobias-org/app ONLY. zerobias-com/app GETS THEM BY SYNC ONLY.
>
> zerobias-org/app is the one source of the app tooling. This includes `templates/`, the skills in `.claude/`,
> `scripts/`, the CI in `.github/`, the Gradle files, `AGENTS.md` and `CLAUDE.md`.
>
> - Make every change to a shared file in a PR to zerobias-org/app.
> - Never edit a shared file in zerobias-com/app. The next sync overwrites the edit or deletes the file.
> - zerobias-com/app gets shared files only from `scripts/sync-tooling.mjs`. Run it there on a branch named
>   `chore/sync-tooling`, from `dev`, and open the PR by hand.
> - In zerobias-com/app, change only `package/`, `README.md`, `REPO.md`, the root `.npmrc` and the `name` line of
>   `zbb.yaml`.
> - Do not copy a shared file between the two repos by hand.
> - A customer's app repo gets shared files the same way. It lists its own other top-level files and folders in
>   `.sync-keep`, and the sync leaves those alone.

This repo hosts **ZeroBias platform apps**. What this repo holds, its package scope and its notable apps are in
[REPO.md](./REPO.md). Each app is an
independent SPA, built to a static bundle and deployed to S3/CloudFront per
environment. This file is the authoritative, general guide for the **repo as a
whole** — how apps are laid out, created, and deployed. **AGENTS.md is the
source of truth**; the app repo's `CLAUDE.md` is only a pointer here.

Scope split:
- **This file (repo root)** = overall, general instructions for using the repo.
- **Each app folder** (`package/<org>/<app>/`) = that app's own `AGENTS.md` +
  `docs/`, holding **package-specific** instructions and reference. Start there
  for anything about a specific app (`package/<org>/<app>/AGENTS.md`).

## Repository overview

The **ZeroBias Community Apps Monorepo** lets developers build custom UIs on top
of the ZeroBias platform without owning the auth or hosting infrastructure:

- **Create custom UIs** without implementing authentication or hosting yourself.
- **Leverage the ZeroBias client + SDKs** and community-generated module SDKs.
- **Deploy automatically** — a PR merged to an environment branch publishes the
  changed app's package and then deploys the app to that environment. **One app
  per PR** — see [Deploy](#deploy).
- **Access platform capabilities** — connections, modules, schemas, queries, and
  more, through the client.

## Deployment modes

Apps run in one of two modes; both are handled by the ZeroBias client:

- **Embedded (iframe in the portal)** — inherits the portal session and
  coordinates via `postMessage`. The primary mode for platform-integrated apps.
- **Standalone** — served at its own `*.zerobias.com` URL; the client redirects
  to platform SSO to establish a session. (Local dev uses an API key, since a
  `localhost` browser can't share the platform's session cookie.)

## Directory & naming convention

Every app lives at exactly:

```
package/<org-slug>/<app-name>/
```

| Segment | What it is | Rules |
|---|---|---|
| `<org-slug>` | The **ZeroBias platform org slug** that owns the app | Must be a real org slug: `zerobias`, `w3geekery`, `raghu`, `miraxr`, … Reuse an existing folder or add one named for the owning org. It is the **org**, never the app name. |
| `<app-name>` | The app directory | By default also the app's **URL path**, `app-<env>-zerobias.com/<app-name>/`. An app made with `create-app` is served at `/<org-slug>-<app-name>/` instead, so two orgs can use the same app name: its `package.json` declares that path (`zerobias.nav.baseHref`) and the deploy reads it. The app's `basePath` must be its URL path. `package.json` `name` equals `<app-name>`, except in a [platform app package](#the-platform-package-indexyml-and-zerobias-in-packagejson), where `name` is the package's name. |

### Notable apps

This repo's notable apps and the reference app for new work are in [REPO.md](./REPO.md).

### Why the depth and the org-slug matter

The publish and the deploy (`scripts/ci-published-apps.mjs`, `settings.gradle.kts`)
find an app by the **first three path segments** of a changed file,
`package/<org>/<app>`. Consequences:

- The app must be **exactly two levels** under `package/`. Shallower or deeper
  nesting is not detected/deployed.
- **Anti-pattern:** `package/<app>/<app>/` (double-nesting, e.g.
  `package/auditcrowd/auditcrowd/`). It technically deploys, but the group
  segment is meant to be the **owning org slug**, not a repeated app name. Place
  it under the org that owns it, e.g. `package/raghu/auditcrowd/`.
- The **URL path** is one namespace for every org's apps and the portal's own
  paths, and it is one path segment. The deploy step takes it from the app's
  `package.json` (`zerobias.nav.baseHref`) and passes it to `deploy.yml` as
  `url-name`; without one it is the folder name, which is how the apps made by
  hand are served.

## Starting a new app

**Use the scripts, don't copy apps by hand** (Angular and React).

- `node scripts/create-app.mjs --org <org-slug> --app <app-name> --framework <angular|react> --yes --json` creates
  `package/<org-slug>/<app-name>/` from `templates/angular-app/` or `templates/react-app/` (Next.js static
  export, vanilla client): the app frame, starter pages, empty states, default app icons, a portal nav generator,
  local dev against CI. **Ask the user for the org slug, the app name and the framework**. The app's name is
  `<org>-<app>`: its URL path and its nav key, which are shared by every org's apps, so the org in front keeps them
  unique. The script checks the name is free and runs `npm install` (`ZB_TOKEN`).
- `node scripts/add-page.mjs <app> <page-name> --json [--label] [--path] [--icon] [--no-nav]` adds a page's
  component, route (above `// zb:routes`) and nav item (above `// zb:nav`), and updates `nav/`. The first nav page
  it adds also becomes where the app opens (see *Where an app opens* below).
- `node scripts/make-icon.mjs <app> --glyph <file> --accent '#rrggbb' [--example] --json` draws the app's tile icons
  (colour tile and white nav icon) in the platform's style from a glyph, and refuses an accent another app has.
  Example glyphs: `scripts/icon-glyphs/`.
- `node scripts/app-screenshots.mjs <app> --origin <dev server> --json` takes the app's `metadata/screenshots/`
  from its running dev server (every nav page, or a `--plan`), with the signed-in user's name and email replaced.
- Step-by-step agent instructions: `.claude/skills/create-zerobias-app/SKILL.md`,
  `.claude/skills/add-zerobias-app-page/SKILL.md`, `.claude/skills/make-zerobias-app-icon/SKILL.md` and
  `.claude/skills/take-zerobias-app-screenshots/SKILL.md` (plain Markdown; any agent can follow them).
- **Where an app opens.** Every nav item is a real page, and the app's root (`''`) redirects to the first one:
  pipeline-health opens on `/overview`, the physical viewers on `/floor-plans`. Don't put a nav item at `/`: in the
  portal nav that page's URL would be the bare app path. `add-page` sets the redirect when it adds the first nav
  page (Angular: `{ path: '', redirectTo: '<page>', pathMatch: 'full' }` above `// zb:routes`; React: `START` in
  `src/app/page.tsx`); keep the `**` route sending unknown paths to the root.
- **Resource pages: name route params for the resource type.** The portal opens a resource (a deep link, "open"
  on a task's link…) at a page that shows it. An app's route whose last param is `:<resourceType>Id` in camelCase is
  that type's page (`standards/:standardId` → `standard`, `apps/:catalogAppId` → `catalog_app`), and the portal fills
  every param in it from the resource and its parents by those names (`standards/:standardId/elements/:elementId`).
  `zb-gen-nav` writes them into `nav/app/<key>.yml` as `resource_map`; a param named anything else (`:id`) is left out.
  `add-page --no-nav --path 'standards/:standardId'` adds one (Angular only; React's static export has no route
  params). A list page that opens one in a drawer or dialog from a query param declares it on its route (Angular:
  `data: { resourceQuery: { selectedTask: 'task' } }`; React: `resourceQuery` on its `src/lib/routes.ts` entry;
  `add-page --resource-query selectedTask=task` for both), opens the panel from the param on load, and keeps the param
  in step with the selection (removed on any close). Examples: `example-angular-v2`'s Standards pages, and the Tasks
  drawer in both examples. Details: the add-zerobias-app-page skill.
- **Every app has `metadata/`**: `ABOUTME.md` (the app in words, for its listing), `screenshots/` (images and
  videos) and `README.md` (the conventions). The templates start it; keep `ABOUTME.md` current. It isn't deployed.
- **Every app has an `index.yml` and a `zerobias` section in its `package.json`**, which make it a platform app
  package: see [The platform package](#the-platform-package-indexyml-and-zerobias-in-packagejson). The templates
  start them, and `create-app` fills in the app's id, name and package code.
- Keep both templates building: they are real apps (`npm install && npm test && npm run build` in each). The
  scripts' tests: `node --test scripts/app-scripts.test.mjs` (they write only to temp folders, via `--dest`).

The rest of this section is the hand-made Next.js path.

Clone the v2 reference and re-home it under your org slug:

```bash
cp -r package/zerobias/example-nextjs-v2 package/<org-slug>/<app-name>
```

Then in the new folder:
1. `package.json` → set `name` to `<app-name>`.
2. Set the app's `basePath` / `NEXT_PUBLIC_BASE_PATH` to `/<app-name>`.
3. Follow that app's `README.md` + `AGENTS.md`.

## The platform package (`index.yml` and `zerobias` in `package.json`)

The platform's dataloader loads an app as an **app package**: its `nav/` (the tile and pages), its `metadata/` (what
the app picker shows about it) and its tile icons. An org then adds the app from the app picker, and the app shows
only for the orgs that added it. Two files describe the package, as in the platform's other content artifacts:

- **`index.yml`** is the app as the catalog lists it (a `catalog_app` resource): what the picker shows, and what tags,
  links, documentation and reviews attach to.
- **`package.json`** names the package, and its `zerobias` section is what the loader reads.

### `index.yml`

| Key | Required | What it is |
|---|---|---|
| `id` | yes | The app's id in the catalog, a UUID. `create-app` makes one. **Never change it:** the app's reviews, tags and links are tied to it. |
| `name` | yes | The app's name. It must equal `zerobias.nav.name` in `package.json`, so the picker and the app's tile show one name; the platform refuses a package where they differ. |
| `description` | yes | What the app does, in a sentence or two. |
| `publisher` | no | Who publishes the app, as the picker shows it. `create-app` starts it with the org slug. |
| `keywords` | no | A list of other words the app is found by. |
| `tags`, `links`, `documentation` | no | As in other content artifacts' `index.yml`. Without `documentation`, the app's `README.md` documents it. |

### `package.json`

The name and the package code follow the pattern of the platform's other content artifacts
(`@<scope>/<type>-<segments>` and `<segments>.<type>`), with the app's two folders as the segments: the org
slug and `<name>`, the app's folder name with `_` for `-`. `<scope>` is the scope of `name` in this repo's `zbb.yaml`:

| Key | Value | What it is |
|---|---|---|
| `name` (top level) | `@<scope>/app-<org-slug>-<name>` | The package's name, e.g. `@zerobias-org/app-zerobias-physical_viewer` in zerobias-org/app. It is not the app's URL path. |
| `import-artifact` | `app` | The kind of package. |
| `dataloader-version` | `1.0.0` | The lowest dataloader version that may load the package. Required; always `1.0.0`, as the platform's own content declares. |
| `package` | `<org-slug>.<name>.app` | The app's code in the platform, e.g. `zerobias.physical_viewer.app`. **Never change it once the app is loaded:** the orgs that added the app, and its reviews, are tied to it. |
| `catalog-files` | `["public/images/nav/**"]` | Package files the platform stores and serves: the tile icons. |
| `nav` | see the app's README or `docs/portal-nav.md` | What `npm run gen:nav` reads. `nav.key` is the app's key in the nav, unique across all apps (`create-app` sets `<org>_<name>`); set it, because the generator's default comes from `name`. `nav.baseHref` is the app's URL path, which the deploy reads. `nav.icons` names the tile icons by their path in the package. |

- **Tile icons:** the portal shows the `color` and `white` icons. `nav.icons` points all four variants at the app's
  own files in `public/images/nav/`, because the default paths (`images/nav/<variant>/app_<key>.svg`) exist only for
  the platform's own apps.
- **Don't copy `nav/` into the platform's own nav content.** That shows the app to every org, and the platform then
  refuses the app's package.
- **Publishing the package** is done by `zbb`, through Gradle: see [zbb and Gradle](#zbb-and-gradle). The deploy
  still ships only the built app to S3.
- **Not yet:** `zb-gen-nav` reading the name and description from `index.yml`. Until it does, they are written in
  both files.

## zbb and Gradle

An app that is a platform app package is also a **Gradle project**, and `zbb` runs its lifecycle, as it does for the
platform's other content repos (product, framework, module, …). What makes it one is a one-line `build.gradle.kts`
in the app's folder, which `create-app` writes:

```kotlin
plugins { id("zb.content") }
```

An app without that file (the older examples, `data-explorer`) is not a Gradle project: it is built and deployed as
before and nothing in this section touches it.

### Commands

Run them from the app's folder, in a zbb slot that has this repo's stack: `zbb slot create <slot>` once, then
`zbb --slot <slot> stack add .` from the repo root, then `zbb --slot <slot> <command>`. From the repo root a command
covers every app package. zbb first checks the tools the repo needs: a global `dataloader` of 2.0.179 or later
(`npm i -g @zerobias-com/platform-dataloader`).

| Command | What it does |
|---|---|
| `zbb build` | `npm ci`, the validator and nav check, then the app's `build` script (the static bundle in `dist/`). |
| `zbb test` | The build, then the dataloader check below and the app's `test` script. |
| `zbb gate` | Everything a change must pass, then writes the app's `gate-stamp.json`. **Commit the stamp.** |
| `zbb gate --check` | Checks that the committed stamp matches the committed files. Cheap; run it before pushing. |
| `zbb publish` | Publishes the platform package. **CI only**: see [CI](#ci). |
| `zbb publishOrg` | Publishes an org's own app, for that org: see [An org's own app](#an-orgs-own-app). |

What the gate runs, in order:

1. **Validate.** The app validator (root `build.gradle.kts`): the folder, the npm name and `zerobias.package` agree
   (`package/<org>/<app>/` ↔ `@<scope>/app-<org>-<name>` ↔ `<org>.<name>.app`), `index.yml`, `nav/` and
   `metadata/` are there, `zerobias.orgId` and `zerobias.visibility` make sense, and no two apps share an id, a nav
   key or a URL path. Then `npm run gen:nav:check`: `nav/` is what the app's nav config generates.
   Then, for an app with `src/i18n/en.json`, `zb-i18n check` (the app's `npm run i18n:check`). It checks that the
   file has the keys of every ZeroBias library component the app uses, with the same `{{parameters}}`. A missing
   key fails the gate. An empty value only warns. `zb-i18n` ships with `@zerobias-org/ngx-library`.
   `npx zb-i18n add <component>` adds the keys of one component.
2. **Lint, build and unit tests:** the app's `lint`, `build` and `test` scripts, each skipped when the app has none.
   They run with `CI=true`, so `test` must run once and exit (no watch mode).
3. **The dataloader check.** The platform's dataloader loads the app's platform package into a throwaway copy of
   the catalog database, as it will when the package is published. It needs `ZB_TOKEN`.

**Stage a new app before its first gate (`git add`).** The stamp covers the files git knows about, so one written
before that covers nothing and fails the check.

**Which loader checks the app.** The dataloader check runs the loader production runs, unless `DATALOADER_ENV=dev`
(or `qa`) names an environment: it then runs that environment's loader on that environment's database schema. A
stamp from such a gate is accepted on the `dev` and `qa` branches only, so `zbb gate --check` refuses it on any other
branch, a feature branch included (the pull request's check judges it as the branch it goes into). Apps need
loader 2.0.179. **Until production runs it, gate with `DATALOADER_ENV=dev zbb gate`**, and an app's platform package
cannot be published to `uat` or `main`.

### The platform package

What the platform loads of an app is a small part of its folder, and that part is **staged on its own**
(`build/platform-package/`):

- `package.json` with only its name, version, description and `zerobias` section. **No dependencies, scripts or
  `private`:** a load installs a package's dependencies, and an app's are its framework's.
- `index.yml`, `nav/`, `metadata/`, the files `zerobias.catalog-files` names (the tile icons), `README.md` and
  `CHANGELOG.md`.
- An `.npmrc` with the app's registries and token, and `legacy-peer-deps` off. The gate runs the loader with `npx`
  from this folder, and a loader installed under an app's own `legacy-peer-deps=true` does not start.

The dataloader check loads that folder, and publish ships it, so what was checked is what is published. An app
therefore keeps an ordinary `package.json`: its dependencies where its framework puts them, and `"private": true`,
which stops a stray `npm publish` of the whole app.

### An org's own app

An app an org publishes for itself is offered to that org alone, or also to the orgs it shares the app with. In the
app's `package.json`:

```json
"zerobias": {
  "orgId": "<the org's id>",
  "visibility": "gated"
}
```

- Put both at the **top** of the `zerobias` section, before `nav`: `zbb publishOrg` does not find an `orgId` that
  comes after a nested value, and the validator says so.
- `orgId` alone makes the app **private**: only that org sees it in its app picker.
- `"visibility": "gated"` also lets the org **share** it, from Governance > Publications in the platform. Each org it
  is shared with then sees the app in its picker. Taking a share back removes the app from that org.
- Publish it with `zbb publishOrg`, from the app's folder, as an admin of that org (`ZB_TOKEN` is your API key). It
  publishes the platform package under a version only that org's loads accept
  (`<version>-rc.<org id>.<n>`), with no dist-tag, and queues its load on the platform: production, unless `ZB_ENV`
  names another environment.
- The app's icons and screenshots are stored as that org's own files and served to whoever may see the app.
- This publishes the platform package only. **The built app still has to be served at its URL path**, which the
  deploy does for the environments' CDN.

### CI

- **`gate.yml`** runs on a pull request that changes an app package. It checks each changed package's
  `gate-stamp.json` as the branch the pull request goes into, runs the gate for those that are stale, and pushes
  the new stamps to the PR branch (`chore: refresh gate-stamps [ci-gate]`), so fetch before pushing again. Gating
  locally and committing the stamp keeps that to a check of seconds. A pull request into `dev` or `qa` is checked
  with that environment's loader. Apps that are not packages are left alone (`scripts/ci-gate-scope.mjs` names
  them for the shared workflow), and a pull request from a fork is not gated, as it gets no secrets.
- **`publish.yml`** runs on a push to `dev`, `qa`, `uat` or `main`, in two steps:
  1. **Publish.** For each changed app package it publishes the platform package with that environment's dist-tag
     and announces the release, and the environment's platform loads it. On `main` it also bumps the app's version,
     writes its `CHANGELOG.md` from the conventional commits, tags the release (`<org>-<app>-v<version>`) and pushes
     that commit.
  2. **Deploy.** Only when every package published, it starts `deploy.yml` for each of those apps
     (`scripts/ci-published-apps.mjs` lists them). `deploy.yml` builds the app and puts its bundle on the CDN.
- **An app that is not a package is neither published nor deployed by a push.** That is every app without a
  `build.gradle.kts`: the examples, and any app not yet made a package. Run **Deploy App** (`deploy.yml`) by hand
  for one.
- **A publish that fails stops the deploy:** a stale or missing `gate-stamp.json`, for one. Fix the publish and the
  deploy follows.
- Both new workflows call `zerobias-org/devops`'s reusable ones (`zbb-gate-reusable.yml`,
  `zbb-publish-reusable.yml`). Those use the org's `ZB_TOKEN` and `VAULT_ADDR` secrets, the `publishing-role` in
  Vault and the `github-actions-publishing-role` in AWS, which are not the roles `deploy.yml` uses. They also copy
  the repo's root `.npmrc` to the runner's user config, and the publish job replaces the app's own `.npmrc` with it
  before installing: an app whose dependencies only install with `legacy-peer-deps` fails that install.

### The pieces

| File | What it is |
|---|---|
| `zbb.yaml` | The repo's zbb stack: its lifecycle commands and the environment they need. |
| `.npmrc` (root) | The npm config the CI workflows install zbb and the dataloader with, and publish with. Not synced: each repo keeps its own, because zerobias-com/app publishes `@zerobias-com` to GitHub Packages (pkg.zerobias.org refuses publishes in that scope). Each app keeps its own `.npmrc` too. |
| `scripts/ci-gate-scope.mjs` | For `gate.yml`: which changed apps are packages. Its tests: `node --test scripts/ci-gate-scope.test.mjs`. |
| `scripts/ci-published-apps.mjs` | For `publish.yml`: the apps to deploy once their packages are published. Its tests: `node --test scripts/ci-published-apps.test.mjs`. |
| `settings.gradle.kts` | Finds the app packages: every `package/<org>/<app>/build.gradle.kts`. |
| `build.gradle.kts` (root) | The app validator, the app's install, build and test tasks, and the platform package's staging. |
| `package/<org>/<app>/build.gradle.kts` | Makes the app a Gradle project. |
| `package/<org>/<app>/gate-stamp.json` | What the last gate covered and how it went. Committed; publish refuses a stale one. |
| `gradle.properties`, `gradle-ci.properties`, `gradlew`, `gradle/` | Gradle's own. |

## ZeroBias platform integration

### Module ecosystem

The platform exposes modules that apps consume through the client:

- **Core modules** — published to public NPM (e.g. the DataProducer interface,
  the GitHub integration). No auth required to install.
- **Community modules** — published to the private registry
  (`pkg.zerobias.org`, needs `ZB_TOKEN`). Discovered via the ZeroBias **Catalog**
  app (browse modules, schemas, queries, collector/alert bots).
- **Local/custom modules** — forked and customized for a specific org.

### Authentication

Every app initializes a ZeroBias client service that establishes and checks the
session; the client handles auth transparently:

1. The app calls the client's `init()` to check for a valid session.
2. No session → the client redirects to platform login (SSO).
3. The user authenticates; the platform redirects back to the app (via a
   `nextPath`), now with a session cookie.
4. The app runs with the authenticated session.

Session lifetime (limits, inactivity timers) is governed by org policy and
handled by the platform — apps need no manual refresh/renew logic. In **iframe**
mode the session is inherited from the portal; in **standalone** mode the client
drives the SSO redirect (local dev uses an API key).

**Do not build a custom login page.** For the concrete v2 implementation (the
SSO redirect, `nextPath`, the local-dev API-key interceptor) see
`package/zerobias/example-nextjs-v2/docs/authentication.md`.

## Per-app requirements (for deploy to work)

Each app folder must have:

- `.nvmrc` — Node **>= 22** (v2 client engine requirement). ⚠️ CI's `setup-node`
  reads the **repo-root** `.nvmrc` (`22.21.1`), **not** the app's:
  `node-version-file: '.nvmrc'` in the deploy action resolves from the workspace
  root, and the step has no `working-directory`. The app's own `.nvmrc` governs
  local dev only — pinning a newer Node in an app folder does **not** change the
  CI build. Keep the two compatible, and bump the root file if an app genuinely
  needs a newer runtime.
- Committed `package-lock.json` — CI runs `npm ci`.
- `.npmrc` — both `@zerobias-com` and `@zerobias-org` scopes resolve from
  `https://pkg.zerobias.org` with `${ZB_TOKEN}` (a single platform API key
  authenticates both; it's the only registry secret CI provides).
- `npm run build` producing a static bundle in **`dist/`** — that's what CI
  syncs to S3.

## Deploy

> ## ⛔ ONE app per PR
>
> **A PR (or promotion branch) should change exactly ONE
> `package/<org>/<app>/` subtree.** Essentially every change in this repo is to
> a single app. To ship two apps to the same environment, open **two separate
> PRs** (one app subtree each) and merge them one at a time. Same for env
> promotions (`uat → qa`, `uat → main`): **one app per promotion branch.**
>
> **Why:** the deploy runs only when every app package in the push published.
> With two apps in one push, a stale gate stamp or a failed publish of one holds
> back the deploy of both.

An app is **published, then deployed**, and only an app that is a platform app
package: one with a `build.gradle.kts` (see [zbb and Gradle](#zbb-and-gradle)).
`.github/workflows/publish.yml` fires on push to `main` / `uat` / `qa` / `dev`.
It first publishes the package of each changed app. Once that has succeeded it
dispatches `deploy.yml` for each of those apps. `deploy.yml` resolves the env
from the branch, pulls the bucket / account / CloudFront distribution from
**Vault** (`operations-kv/data/github/zb-org/app/<env>`), then runs the
`static-s3-app-release` action:

```
setup-node (root .nvmrc)  ->  npm ci  ->  npm run build   [in package/<org>/<app>]
  ->  aws s3 sync <app>/dist  s3://<bucket>/<url-path>  --delete
  ->  cloudfront create-invalidation  /<url-path>/*   (waits for completion)
  ->  Slack #releases announcement
```

`<url-path>` is the app's folder name, or the path its `package.json` declares in `zerobias.nav.baseHref`
(`acme-floor-tracker` for `package/acme/floor-tracker`).

| Branch | `ENV_NAME` (Vault path + IAM role) | Serves at |
|---|---|---|
| `main` | `prod` | `https://app.zerobias.com/<url-path>` |
| `uat`  | **`demo`** | `https://uat.zerobias.com/<url-path>` |
| `qa`   | `qa` | qa CDN |
| `dev`  | `dev` | dev CDN |

Note the `uat → demo` rename: the branch is `uat`, but the Vault path and the
assumed role are `…/app/demo` and `gh-zb-org-app-demo-custom-ui`. Bucket names
come from Vault, not from the workflow — don't assume `app-<branch>-zerobias.com`
when debugging a failed deploy.

The sync is `--delete` but scoped to the app's own `s3://<bucket>/<url-path>`
prefix, so it can't disturb another app. Deploy is **build-from-source**: nothing
about your local `dist/` is uploaded, and `dist/` stays gitignored.

**An app that is not a package is not deployed by a push.** That is the examples,
and any app not yet made a package. To deploy one, run the **Deploy App**
workflow by hand on the environment's branch, with `app-name`, `app-path` and,
when the app is not served under its folder's name, `url-name`.

### ⚠️ Deep links only work for apps that emit per-route HTML

The CDN has no SPA fallback (`custom_error_response` is commented out in
`com/devops/modules/aws/ui/main.tf`). A CloudFront **viewer-request Lambda**
(`default-app-vreq.tpl.mjs`) rewrites extension-less URIs by probing S3 in order:

1. `<uri>.html` → 2. `<uri>/index.html` → 3. **bucket-root `/index.html`**

Consequences, verified against UAT:

- `/(<app-name>)/` **301-redirects** to `/<app-name>` (trailing slash stripped),
  which resolves via rule 2 to the app's `index.html`. The entry URL is fine —
  `<base href="/<app-name>/">` keeps assets resolving.
- **Next.js static export works everywhere**: it emits `products.html` /
  `products/index.html`, so rule 1/2 matches every route.
- **A path-routed Angular SPA breaks on deep links.** Only one `index.html`
  exists, so `/example-angular-v2/products` falls through to rule 3 and returns
  **HTTP 200 serving the ZeroBias portal shell** (`<base href="/">`) — the wrong
  app, with no error to make it obvious.

In-app navigation (`routerLink`) is unaffected — it never hits the CDN — and the
portal iframe always loads the entry URL, so this stays invisible until someone
refreshes, bookmarks, shares a deep link, or gets bounced back by an SSO
`nextPath` pointing at a sub-route. If a new Angular app needs working deep
links, pick one: a post-build step that copies `index.html` to each route's
`<route>/index.html`, Angular prerendering, or hash routing
(`withHashLocation()`).

**A commit to `main` is a production release.** For a new or risky app, land on
a branch and push to `qa` first to smoke-test the deployed artifact, then promote
to `uat` / `main`.

### Publishing from another repo

See [REPO.md](./REPO.md).

## Key integration patterns

> The code below shows the platform mechanics. The **current concrete
> implementations** live in the apps — `example-nextjs-v2` for v2 client patterns,
> `data-explorer` for the DataProducer/Hub pattern. The v2 module-chain example
> (GitHub) is on the `example-nextjs-v2` roadmap.

### DataProducer interface (data-explorer)

A generic object-oriented view over a data source:

1. **Discover connections** implementing DataProducer (via product/module association).
2. **Handle scoping** — single-scope vs multi-scope connections.
3. **Initialize the client** with the Hub connection profile.
4. **Browse the hierarchy** — root → containers → collections/functions.
5. **Access data** — query collections with RFC 4515 filters, invoke functions, read schemas.
6. **Generate diagrams** — ERDs from schema metadata (where supported).

### Platform connection flow (module integration)

Apps that connect to an external service (GitHub, etc.) follow:

1. Authenticate the user; get current user + org.
2. Select a **product** from the catalog (e.g. GitHub).
3. Find **modules** implementing that product.
4. List **connections** implementing those modules.
5. Retrieve **scopes** for the chosen connection.
6. Initialize the **module client** with the Hub connection profile.
7. Call the connected client's APIs.

### Hub module client initialization (current data-explorer pattern)

Hub module clients (DataProducer, GitHub, …) connect through a Hub connection
profile. This is the pattern data-explorer uses today; the v2 client equivalent
is a Phase 2 objective for `example-nextjs-v2`:

```typescript
const hubConnectionProfile = {
  server: hubUrl,                 // resolved from browser origin (same-origin, no CORS preflight)
  targetId: scopeOrConnectionId,  // scope or connection UUID
  apiKey,                         // enables `Authorization: APIKey …`
  orgId,                          // adds `Dana-Org-Id` for multi-tenancy
};

const moduleClient = newModuleClient();
await moduleClient.connect(hubConnectionProfile);
const data = await moduleClient.getSomeApi().list(/* … */);
```

### Iframe communication

Embedded apps coordinate with the portal via `postMessage`. Validate the message
origin against known portal origins — **do not trust arbitrary `event.origin`**.
Common message types: `APP_NAV`, `RESOURCE_NAV`, `LOGOUT`, `REFRESH_NAVIGATION`,
`PORTAL_HOME`.

## App development best practices

- **Auth/session** — check auth state before API calls; handle session
  expiration gracefully; support both iframe and standalone modes.
- **API calls** — always go through the client/SDK, never hand-roll `fetch` to
  the platform; handle 401/403/500 with user-friendly messages; show loading
  states.
- **Iframe** — validate message origin against known portals; handle all
  expected message types.
- **Performance** — lazy-load routes/components, keep bundles small (dynamic
  imports), rely on the CDN for static assets.
- **Security** — never ship API keys in client code (env vars; CI injects at
  build); validate user input before it reaches platform APIs; HTTPS only.

## Troubleshooting

App-specific debugging lives in each app's own docs. High-level:

- **401 on API calls** — confirm a session (iframe) or API key (standalone);
  call `whoAmI()`; check CORS in standalone mode.
- **Iframe won't load in the portal** — verify the app is deployed and reachable;
  check CSP/sandbox; test in standalone first.
- **postMessage not working** — check origin validation and message types; confirm
  both sides are listening.
- **Build fails** — clear `node_modules` and reinstall; verify Node matches
  `.nvmrc`; run `tsc --noEmit` and `npm run lint`.

## Testing

Each app owns its test setup — see the app's `AGENTS.md` / `README.md` for unit,
integration, and (where applicable) E2E configuration and commands.

## Development requirements

- **Node.js** — >= 22 (per each app's `.nvmrc`).
- **npm** — >= 10.
- **Git** — >= 2.

## Related documentation

- `package/zerobias/example-nextjs-v2/AGENTS.md` — v2 reference implementation
  (+ its `docs/` for per-feature detail: auth, client bootstrap, org switch,
  products, PKV, API keys).
- `package/zerobias/data-explorer/` — DataProducer / Hub example.
- The ZeroBias platform + v2 client (`@zerobias-com/zerobias-client`) docs for
  platform-level auth, module ecosystem, and SDK reference.
