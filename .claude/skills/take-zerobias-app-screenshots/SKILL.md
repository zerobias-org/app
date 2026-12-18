---
name: take-zerobias-app-screenshots
description: Take a ZeroBias app's listing screenshots (metadata/screenshots/) from its running dev server with scripts/app-screenshots.mjs, in headless Chrome, with the signed-in user's name and email replaced. Use when someone asks for screenshots of an app, or when an app's metadata/screenshots/ is empty.
---

# Take an app's screenshots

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

`metadata/screenshots/` holds the images the app picker shows about the app (see the app's `metadata/README.md` for
the conventions: the content area at 1600×1000, `01-…` order, no real people's data). `scripts/app-screenshots.mjs` takes them from the
app's dev server in headless Chrome. It needs no extra packages.

## 1. Start the app

In the app's folder, with the API key its dev proxy uses (usually `API_KEY`; the app's README says which):

- Angular: `npm start` → `http://localhost:4200/<app>/`
- React (Next.js): `npm run dev` → `http://localhost:3000/`

Make sure the pages have data in that org: a screenshot of empty tables and error messages isn't worth taking. If
the backend is down, stop and say so rather than capturing errors.

## 2. Run it

From the repo root:

```bash
node scripts/app-screenshots.mjs <app> --origin http://localhost:4200 --json
```

- With no `--plan`, it captures every page in the app's generated `nav/`, in nav order, as `01-<page>.png`, … in
  `metadata/screenshots/` (`--out` writes elsewhere, e.g. a temp folder to look at first).
- It waits for each page's network to go quiet, so tables have their rows.
- Each image is **the app's content only**: the Angular shell's `mat-sidenav-content.zb-shell-content` (a React
  app's `main.content`), without the toolbar or side menu. The window is grown by the shell around it so the content
  itself is 1600×1000 (`--size`). `--content <selector>` captures another element, and a plan shot's
  `"content": false` captures the whole window. A shot whose content element isn't on the page captures the whole
  window, with a warning.
- It replaces the signed-in user's name, initials and emails (from `/api/dana/me`, signed with `API_KEY` when the dev
  server doesn't sign it) with "Demo User" / "DU" / demo@example.com. A warning says when it couldn't.
- 3D views work (software WebGL).

For a flow (open a record, switch a view), write a plan and pass `--plan <file>`:

```json
[
  { "name": "floor-plans", "url": "/floor-plans" },
  { "name": "plan-2d", "url": "/floor-plans",
    "steps": [{ "js": "document.querySelector('.plan-tile-link').click()", "waitFor": "!!document.querySelector('canvas')" }] },
  { "name": "plan-3d", "url": "/floor-plans",
    "steps": [{ "js": "document.querySelector('.plan-tile-link').click()", "waitFor": "!!document.querySelector('canvas')" },
              { "js": "[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '3D')?.click()", "waitMs": 4000 }] }
]
```

Click the real `button` inside a Material toggle, not its `mat-button-toggle` host.

## 3. Look at every image

Open each PNG before you keep it. Check:

- the page finished loading (no spinners, empty tables or error banners),
- no real person's name or email anywhere (other people in the data aren't replaced: pick other records, or leave
  the shot out),
- nothing secret (keys, tokens) on screen,
- the layout is right (nothing cut off or touching the edges). A layout bug a screenshot shows is worth fixing
  before you take the screenshot again.

Delete the shots you don't keep, so the numbering stays in order (`01`, `02`, …).

## Rules

- Commit the screenshots with the app, in that app's PR.
- Keep each image under 2 MB (they are about 100–200 KB).
