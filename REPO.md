# REPO.md — zerobias-org/app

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

What is specific to this repo. AGENTS.md, the skills, the scripts, the templates and CI are shared with
zerobias-com/app, which copies them from here. Keep repo-specific text in this file, in README.md and in `zbb.yaml`.

- **What this repo holds:** example apps and custom apps of any org. It is public.
- **Package scope:** `@zerobias-org`, from `name` in `zbb.yaml`. App packages are named
  `@zerobias-org/app-<org-slug>-<name>`.
- **GHCR namespace:** `zerobias-org`, the repo owner.
- **npm registries (root `.npmrc`):** the same as org/util's. `@zerobias-org`, `@zerobias-com` and `@auditlogic`
  resolve from pkg.zerobias.org with `ZB_TOKEN`, and the apps publish `@zerobias-org` there.
- **What zerobias-com/app keeps of its own:** only `package/`, `README.md`, `REPO.md`, the root `.npmrc` and the
  `name` line of `zbb.yaml`. `scripts/sync-tooling.mjs` overwrites or deletes every other file there on each sync, so
  a file only zerobias-com/app needs (a workflow, `CODEOWNERS`) must go in this repo, or in the keep-list of that
  script.

## Notable apps

- **`package/zerobias/example-nextjs-v2`** — the **v2 reference app**. Clone this
  for new apps: latest Next.js, the **v2 client** (`@zerobias-com/zerobias-client`)
  + per-service SDKs, platform-SSO auth, one-build-for-all-envs.
- **`package/zerobias/data-explorer`** — production app using the DataProducer
  interface.
- **`package/zerobias/example-angular-v2`** — the **Angular reference app**: the
  same feature surface as `example-nextjs-v2`, built on `@zerobias-org/ngx-library`.
- **`package/zerobias/example-physical-viewer`** — a forkable example app: a
  boundary's floor plans in 2D and 3D, read from its AuditGraph.

(Which apps are present varies by branch/environment. The list above is the
canonical set; the reference for new work is always `example-nextjs-v2`.)

## Cross-fork publishing (e.g. W3Geekery / SME Mart)

For apps developed on a separate org fork that publish to the canonical
`zerobias-org/app`:

- Work on a feature branch (e.g. `w3geekery/app:poc/sme-mart`). **That branch
  publishes nowhere.**
- To publish, open a **PR from the feature branch → the matching
  `zerobias-org/app` environment branch**:
  - `… → zerobias-org/app:uat` publishes to `https://uat.zerobias.com/<app-name>`
  - `… → zerobias-org/app:main` publishes to `https://app.zerobias.com/<app-name>`
- Merging the PR publishes the app's package and then deploys the app to that
  environment. A PR from a fork is not gated by CI (it gets no secrets), so
  commit a current `gate-stamp.json` yourself (`zbb gate`): without one the
  publish fails after the merge, and the app is not deployed.
