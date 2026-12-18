# ZeroBias Example / Custom Apps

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

Example and custom Single-Page Apps that run on the **ZeroBias platform** —
embedded in the portal as iframes, or standalone. This repo builds each app to a
static bundle and deploys it to S3/CloudFront.

Agents & contributors: see **[AGENTS.md](./AGENTS.md)** for the full app-creation
convention, deploy mechanics, and gotchas.

## Where apps live — naming convention

```
package/<org-slug>/<app-name>/
```

- **`<org-slug>`** — the ZeroBias **platform org slug** that owns the app
  (e.g. `zerobias`, `w3geekery`, `raghu`, `miraxr`). It is an **org**, not the
  app's own name. Reuse an existing org folder or add one named for your org's
  slug.
- **`<app-name>`** — the app directory. It must equal the `name` in the app's
  `package.json`, and it becomes the deployed URL path
  (`app-<env>-zerobias.com/<app-name>/`).

Exactly two levels under `package/`. For example:

```
package/zerobias/example-nextjs-v2     # ZeroBias's own v2 reference app
package/w3geekery/sme-mart             # W3Geekery's app
package/raghu/<app-name>               # an app owned by the "raghu" org
```

> Do **not** double-nest or use the app name as the group
> (e.g. `package/auditcrowd/auditcrowd/`). The group segment must be an **org
> slug**. See [AGENTS.md](./AGENTS.md#directory--naming-convention) for why.

## Starting a new app

**Run the boilerplate script** (Angular or React).

```bash
node scripts/create-app.mjs --org <your-org-slug> --app <your-app> [--framework angular|react]
node scripts/add-page.mjs <org>-<app> <page-name>                    # e.g. acme-floor-tracker reports
```

`create-app` copies [`templates/angular-app`](./templates/angular-app/) (the default) or
[`templates/react-app`](./templates/react-app/) (React + Next.js static export, the vanilla client only) to
`package/<org>/<app>/`: the
ZeroBias app frame (portal toolbar, account menu, org switcher, a left rail; bare inside the portal's iframe, with
route sync), three starter pages (Read me, Remote table, API calls), empty states, the default app icons,
a portal nav generator, and local dev against CI. The app is named `<org>-<app>` (its URL path and nav
key), so names stay unique across orgs. It checks the name isn't already an app (every org, and the fetched
`main`/`qa`/`uat`/`dev` branches) or a platform name, and runs `npm install` (needs `ZB_TOKEN`).

`add-page` adds a page's component, route and nav item together, and updates the portal nav. Both take `--help`,
and `--json` for scripts and AI agents (see the skills in [`.claude/skills/`](./.claude/skills/)). Their tests:
`node --test scripts/app-scripts.test.mjs`.

**Next.js, the full reference** (every demo, not a starting point): [`package/zerobias/example-nextjs-v2`](./package/zerobias/example-nextjs-v2/).
It uses the latest Next.js and the **v2** client (`@zerobias-com/zerobias-client`)
+ SDKs, with the correct auth, session, env, and deploy patterns already wired.

```bash
cp -r package/zerobias/example-nextjs-v2 package/<your-org-slug>/<your-app>
# then in the new folder: set package.json "name" + basePath to <your-app>, and
# see its README.md / AGENTS.md.
```

The examples in `package/zerobias/` are [`example-nextjs-v2`](./package/zerobias/example-nextjs-v2/),
[`example-angular-v2`](./package/zerobias/example-angular-v2/) (the Angular counterpart, on
`@zerobias-org/ngx-library`) and [`example-physical-viewer`](./package/zerobias/example-physical-viewer/) (a forkable
app: floor plans in 2D and 3D from a boundary's AuditGraph).

## The platform package: zbb and Gradle

An app made with `create-app` is also a **platform app package**: its `index.yml`, `nav/` and `metadata/` are what
the platform loads, and what an org adds from its app picker. Such an app has a one-line `build.gradle.kts`, and
`zbb` builds, gates and publishes it like the platform's other content:

```bash
zbb --slot <slot> gate         # in the app's folder: validate, build, test, load check; writes gate-stamp.json
zbb --slot <slot> publishOrg   # an org's own app (zerobias.orgId): publish it for that org
```

CI gates a pull request that changes an app package. A push to an environment branch publishes the package and
then deploys the app. An app without a `build.gradle.kts` is neither published nor deployed by a push. All of it:
[AGENTS.md](./AGENTS.md#zbb-and-gradle).

## Deploy

Pushing to `main` / `uat` / `qa` / `dev` publishes each changed app package and
then deploys that app to the matching environment. An app that is not a package
is not deployed by a push: run the **Deploy App** workflow by hand. A commit to
`main` is a **production** release. Details, required files, and the CI
pipeline: [AGENTS.md](./AGENTS.md#deploy).
