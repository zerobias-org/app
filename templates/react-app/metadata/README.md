# metadata/

Information **about** this app, for people and for the platform (the app's listing: catalog, store, review). It is
not part of the app: it lives outside `public/`, so it is never built or deployed.

| File | What |
| --- | --- |
| `ABOUTME.md` | The app in words: what it does, who it's for, its features, the data it uses, and what an org needs to use it. |
| `screenshots/` | Images and videos of the app. |
| `README.md` | This file. |

## ABOUTME.md

Keep the headings; fill in each section. Write for someone deciding whether to use the app, not for its developers
(developer notes go in the app's `README.md`). Keep it current when the app changes.

## screenshots/

- **Images:** `.png`, `.jpg`, `.webp` or `.gif`. Prefer `.png` for UI.
- **Videos:** `.mp4` or `.webm`, short (under a minute) and silent unless narration helps.
- **Names** sort in the order they should be shown: `01-home.png`, `02-reports.png`, `03-walkthrough.mp4`.
- **Size:** the app's content only (not the shell's toolbar or side menu) at 1600×1000; images under 2 MB, videos
  under 20 MB.
- **Light and dark:** optional; add `-dark` to the name (`01-home-dark.png`).
- **No real customer data, names, emails or keys** in any image or video: use test data.
