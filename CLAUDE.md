# CLAUDE.md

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

Agent guidance for this repo lives in **[AGENTS.md](./AGENTS.md)** — read it
first. It is the general guide for the repo (app layout, naming convention,
creating a new app, deploy). For a specific app, read that app's own
`AGENTS.md` under `package/<org>/<app>/`.

This file is only for **Claude-specific** notes that don't belong in AGENTS.md.

- Skills: `create-zerobias-app` (a new app from a boilerplate, Angular or React; ask for the org slug, app
  name and framework) and `add-zerobias-app-page` (a page's component, route and nav item), in `.claude/skills/`.
