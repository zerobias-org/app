---
name: make-zerobias-app-icon
description: Make a ZeroBias app's tile icons (the colour tile and the white nav icon) in the platform's style with scripts/make-icon.mjs, from a glyph you draw. Use when someone asks for an app icon or logo, to replace the default icon, or when an app made with create-app still has the template's grey icon.
---

# Make an app's icons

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

The portal shows two icons for an app, at the paths its `package.json` `zerobias.nav.icons` names:

- **color**: the tile. A `#233747` square with rounded corners, a ring in the app's accent, and a line drawing (the
  glyph) in the accent.
- **white**: the glyph alone in white, cropped to it, which the portal nav shows on a dark tile.

`scripts/make-icon.mjs` draws both from one glyph in the platform's style (1.75 strokes with round caps and joins, no
fill), crops the white one to the drawing, and checks the accent against every other app's and the platform's.

## 1. Decide

- **What the glyph says.** A simple, generic shape for what the app does: a chart, a room, a message, a checklist.
  **Never another product's logo** (no framework, vendor or brand marks). Look at `scripts/icon-glyphs/` (and its
  README) for the style and the level of detail: two to six shapes, readable at 24 px.
- **The accent**, a `#rrggbb` that reads on the dark tile (light and saturated, e.g. `#ff8a65`, `#81c784`). It must
  not be the template's grey `#90a4ae`, and not close to another app's or the platform's: the script refuses those.
  Ask the user if they care; otherwise pick one and say which.
- **An example app?** `--example` adds a flask badge in the top-right corner. Only for apps that are examples.

## 2. Draw the glyph

Write the shapes to a file (outside the app, e.g. a temp file): SVG elements only, no `<svg>` wrapper and no
`stroke`, `fill` or `class` attributes. The grid is the tile's, 53.58 × 53.58; keep the drawing inside about
**9 to 44.5** on both axes, roughly centred, so it clears the ring. Allowed: `line`, `polyline`, `polygon`, `rect`,
`circle`, `ellipse`, `path`.

```xml
<path d="M14.29,13.29h25a2,2,0,0,1,2,2v16a2,2,0,0,1-2,2h-15l-6,6v-6h-4a2,2,0,0,1-2-2v-16a2,2,0,0,1,2-2z"/>
<polyline points="16.79 23.29 21.29 23.29 23.79 18.29 27.29 28.79 30.29 20.79 32.29 23.29 36.79 23.29"/>
```

## 3. Run it

From the repo root:

```bash
node scripts/make-icon.mjs <app> --glyph <file> --accent '#rrggbb' [--example] --json
```

- `--json` prints `{ app, accent, example, whiteViewBox, files, accentChanged, warnings }`.
- Exit code 1 means nothing was written: a clash of accents (it names the app it clashes with; pick another, or
  `--force` if the user insists), an element it can't read, or an app that isn't a platform app package yet.
- If `accentChanged`, run `npm run gen:nav` in the app so the nav carries the new colour.

## 4. Look at it

Render the colour icon and look at it before you call it done (on macOS: `qlmanage -t -s 256 -o <dir> <file.svg>`,
then open the PNG): the glyph reads clearly, is centred, doesn't touch the ring, and (with `--example`) doesn't
collide with the badge. Adjust the glyph and run again until it does. If the user wants to compare options, render a
few and show them side by side.

## Rules

- Keep the file names the app's `zerobias.nav.icons` already has; the generated nav points at them.
- Don't hand-edit the SVGs the script writes: change the glyph and run it again.
- Commit the icons with the app, in that app's PR.
