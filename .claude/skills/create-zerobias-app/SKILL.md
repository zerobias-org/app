---
name: create-zerobias-app
description: Create a new ZeroBias Angular app in this repo from the boilerplate (templates/angular-app) with scripts/create-app.mjs. Use when someone asks to create, start, scaffold or set up a new app here. Always ask for their org slug and their app name; the app is named <org>-<app>.
---

# Create a ZeroBias app

`scripts/create-app.mjs` copies the boilerplate in `templates/angular-app/` to `package/<org>/<org>-<app>/` and fills
in the names. The new app has the ZeroBias frame (toolbar, account menu, org switcher, left rail; bare inside the portal
iframe, with route sync), three starter pages (Read me, Remote table, API calls), empty states, default app icons,
`zb-gen-nav` for the portal nav and a CI dev proxy.

## 1. Ask, don't guess

Ask the user for **both**, in one question, before running anything:

- **Org slug**: their ZeroBias org's slug, e.g. `acme`. Lowercase letters, digits, hyphens.
- **App name**: e.g. `floor-tracker`. Lowercase letters, digits, single hyphens; starts with a letter; **without** the
  org (the script adds it).

The app is named `<org>-<app>` (e.g. `acme-floor-tracker`): its URL path (`/acme-floor-tracker/`), nav key and folder.
Say the full name back to them.

Optional, ask only if they care (defaults are fine): display name (default: the app name, title-cased), tile
description, accent colour (default: the template's grey-blue, which they must change before publishing; it must
not match another app's), tile order.

## 2. Run it

From the repo root:

```bash
node scripts/create-app.mjs --org <org> --app <app> --yes --json \
  [--title "Floor Tracker"] [--description "..."] [--accent "#12b3a8"] [--order 14]
```

- `--json` prints `{ name, org, app, key, dir, title, description, accent, order, installed, warnings }`.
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

Both should pass on a fresh app. Don't start a dev server unless asked; if they want to run it:
`export API_KEY='<their CI API key>'` then `npm start` → `http://localhost:4200/<name>/`.

## 4. Tell them

- The folder, the app's name and URL path.
- Next steps: add pages with the `add-zerobias-app-page` skill (`node scripts/add-page.mjs <name> <page>`), replace the
  icons in `public/images/nav/{color,white}/app_<key>.svg`, set an accent of their own in `package.json`
  `zerobias.nav`, and remove the starter pages (`src/app/boilerplate/`) when done with them.

## Rules

- Never create the app anywhere but through the script (it checks the name). Never edit `templates/angular-app/` to
  make one app: that's the template for everyone.
- Don't commit or push unless asked. When they do: one app per PR (the deploy only picks up the first app in a PR).
- To try the script without touching the repo, add `--dest <temp-dir>` (it writes `<temp-dir>/package/...`).
