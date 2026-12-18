---
name: create-zerobias-app
description: Create a new ZeroBias app in this repo (Angular, or React with Next.js) from the boilerplates in templates/ with scripts/create-app.mjs. Use when someone asks to create, start, scaffold or set up a new app here. Always ask for their org slug, their app name and the framework; the app is named <org>-<app>.
---

# Create a ZeroBias app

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

`scripts/create-app.mjs` copies a boilerplate to `package/<org>/<app>/` and fills in the names:

- `templates/angular-app/` (Angular 21, `@zerobias-com/zerobias-angular-client`, `@zerobias-org/ngx-library`), the default;
- `templates/react-app/` (React 19 + Next.js 16 static export, the vanilla `@zerobias-com/zerobias-client` only).

Both have the ZeroBias frame (header, account menu, org switcher, left rail; bare inside the portal iframe, with route
sync), three starter pages (Read me, Remote table, API calls), empty states, default app icons, a portal nav
generator, local dev against CI with `API_KEY`, and `metadata/` (`ABOUTME.md` about the app, `screenshots/`, a
`README.md` with the conventions; not deployed).

## 1. Ask, don't guess

Ask the user for these, in one question, before running anything:

- **Org slug**: their ZeroBias org's slug, e.g. `acme`. Lowercase letters, digits, hyphens.
- **App name**: e.g. `floor-tracker`. Lowercase letters, digits, single hyphens; starts with a letter; **without** the
  org (the script adds it).
- **Framework**: `angular` (the default) or `react` (Next.js).

The app is named `<org>-<app>` (e.g. `acme-floor-tracker`): its URL path (`/acme-floor-tracker/`) and nav key. Its
folder is `package/<org>/<app>/`. Say the full name back to them.

Optional, ask only if they care (defaults are fine): display name (default: the app name, title-cased), a one- or
two-sentence description (it goes on the portal tile and into `metadata/ABOUTME.md`), accent colour (default: the
template's grey-blue, which they must change before publishing; it must
not match another app's), tile order.

## 2. Run it

From the repo root:

```bash
node scripts/create-app.mjs --org <org> --app <app> --framework <angular|react> --yes --json \
  [--title "Floor Tracker"] [--description "..."] [--accent "#12b3a8"] [--order 14]
```

- `--json` prints `{ name, org, app, framework, key, packageName, packageCode, dir, title, description, accent, order,
  installed, warnings }`. `name` is the app's name (its folder and URL path); `packageName` and `packageCode` are its
  package in the platform (`package.json` `name` and `zerobias.package`, e.g. `@<scope>/app-acme-floor_tracker`, `<scope>` from `name` in `zbb.yaml`
  and `acme.floor_tracker.app`).
- Exit code 1 with a `create-app: …` message means nothing was created: the name is taken (an app here, in any org,
  or on a fetched `main`/`qa`/`uat`/`dev` branch), reserved, or malformed. Tell the user why and ask for another name.
- `npm install` runs at the end and needs `ZB_TOKEN` (a ZeroBias API key) in the environment. If `installed` is false,
  ask the user to `export ZB_TOKEN=...` and run `npm install` in the app folder. Never print or ask them to paste the
  token into chat.
- Pass on every entry in `warnings` (e.g. the default accent).

## 3. Check it

In the new app folder (`dir`):

```bash
npm test
npm run build
```

(React also: `npm run typecheck` and `npm run lint`.) All should pass on a fresh app. Don't start a dev server unless
asked; if they want to run it: `export API_KEY='<their CI API key>'`, then Angular `npm start` →
`http://localhost:4200/<name>/`, React `npm run dev` → `http://localhost:3000/`.

## 4. Tell them

- The folder, the app's name and URL path.
- Next steps: add pages with the `add-zerobias-app-page` skill (`node scripts/add-page.mjs <name> <page>`; the first
  nav page becomes where the app opens), make its icons and accent with the `make-zerobias-app-icon` skill
  (`node scripts/make-icon.mjs`), fill in `metadata/ABOUTME.md`, take its screenshots with the
  `take-zerobias-app-screenshots` skill once it has pages with data, and remove the starter pages when done with them
  (the app's Read me page and README say how).
- If they described the app, pass it as `--description`: it becomes the "What it does" of `metadata/ABOUTME.md`.
- Text: the app's strings live in `src/i18n/en.json` (Angular), imported at build time.
  - ngx-library and angular-client components show keys only. The app owns the values.
  - When you add a library component to the app, run `npx zb-i18n add <component>`. Then set the values.
  - You can also copy the keys from the component's table in the library's `docs/TRANSLATIONS.md`.
  - Never add every library key.
  - A missing key shows on screen as the raw key. It fails `npm run i18n:check`, which the gate also runs.
  - An empty value only warns.

## Rules

- Never create the app anywhere but through the script (it checks the name). Never edit `templates/` to make one
  app: those are the templates for everyone.
- Never change `zerobias.package` in an app's `package.json` once the app is published: it's the app's code in the
  platform, which the orgs that added the app are tied to (`AGENTS.md`, *The platform package*).
- The app's `build.gradle.kts` makes it a package `zbb` builds, gates and publishes (`AGENTS.md`, *zbb and Gradle*).
  Leave it as it is. Before a PR, stage the app (`git add`) and run `zbb gate` in its folder: it writes
  `gate-stamp.json`, which is committed. That section says which loader the gate uses (`DATALOADER_ENV=dev`).
- Don't commit or push unless asked. When they do: one app per PR (the deploy waits for every app package in the
  push to publish, so one app's stale gate stamp holds back the others).
- To try the script without touching the repo, add `--dest <temp-dir>` (it writes `<temp-dir>/package/...`).
