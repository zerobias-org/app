# AGENTS.md — zerobias-org/app

This repo hosts example and custom **ZeroBias platform apps**. Each app is an
independent SPA, built to a static bundle and deployed to S3/CloudFront per
environment. This file is the authoritative, general guide for the **repo as a
whole** — how apps are laid out, created, and deployed. **AGENTS.md is the
source of truth**; the app repo's `CLAUDE.md` is only a pointer here.

Scope split:
- **This file (repo root)** = overall, general instructions for using the repo.
- **Each app folder** (`package/<org>/<app>/`) = that app's own `AGENTS.md` +
  `docs/`, holding **package-specific** instructions and reference. Start there
  for anything about a specific app (e.g.
  `package/zerobias/example-nextjs-v2/AGENTS.md`).

## Repository overview

The **ZeroBias Community Apps Monorepo** lets developers build custom UIs on top
of the ZeroBias platform without owning the auth or hosting infrastructure:

- **Create custom UIs** without implementing authentication or hosting yourself.
- **Leverage the ZeroBias client + SDKs** and community-generated module SDKs.
- **Deploy automatically** — a PR merged to an environment branch publishes the
  changed app to that environment. **One app per PR** — see [Deploy](#deploy).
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

- **`package/zerobias/example-nextjs-v2`** — the **v2 reference app**. Clone this
  for new apps: latest Next.js, the **v2 client** (`@zerobias-com/zerobias-client`)
  + per-service SDKs, platform-SSO auth, one-build-for-all-envs.
- **`package/zerobias/data-explorer`** — production app using the DataProducer
  interface.
- **`package/zerobias/example-nextjs`, `package/zerobias/example-angular`** —
  **v1 legacy** (old `@auditmation` client). Kept for reference; **do not model
  new apps on them**.

(Which apps are present varies by branch/environment. The list above is the
canonical set; the reference for new work is always `example-nextjs-v2`.)

### Why the depth and the org-slug matter

The deploy detector (`.github/workflows/dispatch.yml`) matches changed files
against `package/*/*/**` and derives the app from the **first three path
segments** — `package/<org>/<app>` (`awk -F/ '{print $1"/"$2"/"$3}'`).
Consequences:

- The app must be **exactly two levels** under `package/`. Shallower or deeper
  nesting is not detected/deployed.
- **Anti-pattern:** `package/<app>/<app>/` (double-nesting, e.g.
  `package/auditcrowd/auditcrowd/`). It technically deploys, but the group
  segment is meant to be the **owning org slug**, not a repeated app name. Place
  it under the org that owns it, e.g. `package/raghu/auditcrowd/`.
- The **URL path** is one namespace for every org's apps and the portal's own
  paths, and it is one path segment. The detector takes it from the app's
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
  component, route (above `// zb:routes`) and nav item (above `// zb:nav`), and updates `nav/`.
- Step-by-step agent instructions: `.claude/skills/create-zerobias-app/SKILL.md` and
  `.claude/skills/add-zerobias-app-page/SKILL.md` (plain Markdown; any agent can follow them).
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

**Do not start from `example-nextjs` or `example-angular`** — those are v1
(`@auditmation` client) and carry patterns we've since corrected.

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
(`@zerobias-org/<type>-<segments>` and `<segments>.<type>`), with the app's two folders as the segments: the org
slug and `<name>`, the app's folder name with `_` for `-`:

| Key | Value | What it is |
|---|---|---|
| `name` (top level) | `@zerobias-org/app-<org-slug>-<name>` | The package's name, e.g. `@zerobias-org/app-zerobias-physical_viewer`. It is not the app's URL path. |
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
- **Not set up yet:** publishing the package. The deploy ships only the built app to S3; nothing publishes
  `package.json`, `index.yml`, `nav/`, `metadata/` and the icons to the registry the platform loads from.
- **Not yet:** `zb-gen-nav` reading the name and description from `index.yml`. Until it does, they are written in
  both files.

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

> ## ⛔ ONE app per PR — deploys are single-app by design
>
> **A PR (or promotion branch) must change exactly ONE
> `package/<org>/<app>/` subtree. Do not put two apps in one PR — only one of
> them will deploy.** This is intentional: essentially every change in this repo
> is to a single app, and the pipeline is built for that. To ship two apps to
> the same environment, open **two separate PRs** (one app subtree each) and
> merge them one at a time. Same for env promotions (`uat → qa`, `uat → main`):
> **one app per promotion branch.** Don't try to batch them.
>
> **Why only one deploys** (so nobody "fixes" the detector and assumes batching
> is now safe): `tj-actions/changed-files` emits `all_modified_files` as a
> **single space-separated line**, so `awk -F/` sees only the *first* file's path
> and every changed app after the first is silently dropped. A two-app PR
> deploys app #1 and says nothing about app #2 — no error, no warning.

`.github/workflows/dispatch.yml` fires on push to `main` / `uat` / `qa` / `dev`,
finds the changed `package/<org>/<app>/**` app, and dispatches `deploy.yml`,
which resolves the env from the branch, pulls the bucket / account / CloudFront
distribution from **Vault** (`operations-kv/data/github/zb-org/app/<env>`), then
runs the `static-s3-app-release` action:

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

### Cross-fork publishing (e.g. W3Geekery / SME Mart)

For apps developed on a separate org fork that publish to the canonical
`zerobias-org/app`:

- Work on a feature branch (e.g. `w3geekery/app:poc/sme-mart`). **That branch
  publishes nowhere.**
- To publish, open a **PR from the feature branch → the matching
  `zerobias-org/app` environment branch**:
  - `… → zerobias-org/app:uat` publishes to `https://uat.zerobias.com/<app-name>`
  - `… → zerobias-org/app:main` publishes to `https://app.zerobias.com/<app-name>`
- Merging the PR triggers the auto-deploy to that environment.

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
