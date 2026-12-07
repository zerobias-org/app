# Pipeline Health

A ZeroBias app (Angular 21) that shows how every pipeline in an org is doing, made with `scripts/create-app.mjs`.
What it does for users is in [`metadata/ABOUTME.md`](metadata/ABOUTME.md); this file is for developers.

## Pages

| Route | Page | What |
| --- | --- | --- |
| `/overview` | `pages/overview/overview.ts` | Counts by health, the run-weighted success rate, a donut by health, the failing and warning pipelines with their last error, and active pipelines with no success in 7 days. Tiles link to `/pipelines?executionStatus=…`. |
| `/pipelines` | `pages/pipelines/pipelines.ts` | `zb-remote-table` over `PipelineApi.list` (server-paged, keyword search), health filter chips, and a side panel with the last error, the last 15 runs (`getAllPipelineJobGroupsByPipeline`) and **Run now**. `?executionStatus=` and `?pipeline=<id>` preselect the filter and the open pipeline. |

The root redirects to `/overview`.

## Code

- `core/pipelines.ts`: `loadAllPipelines` (pages of 100, up to 2,000), `toRow` (SDK classes to plain rows), health
  labels and chart colours, `errorText`, `relative` and `isStale` (no success in `STALE_DAYS`).
- `core/relative-time.pipe.ts`: "5m ago" / "in 4h", so templates call no functions.
- Health is the pipeline's `executionStatus`: `ok`, `warning`, `error`, `never_run`.

## Platform calls

| Call | Used for | Changes anything |
| --- | --- | --- |
| `platformClient.getPipelineApi().list` | both pages | no |
| `…getPipelineApi().get` | opening `?pipeline=<id>` | no |
| `…getPipelineApi().getAllPipelineJobGroupsByPipeline` | recent runs | no |
| `…getPipelineApi().performActionOnPipeline(id, runOnce)` | Run now | **starts a run** |

## Run it

```bash
export ZB_TOKEN='<a ZeroBias API key>'   # npm install reads @zerobias-* packages with it
npm install
export API_KEY='<your CI ZeroBias API key>'
npm start                                # http://localhost:4200/zerobias-pipeline-health/
npm test                                 # helpers, both pages and the routes
npm run gen:nav                          # after changing core/nav.ts or the routes; CI runs gen:nav:check
```

Local dev talks to `https://ci.zerobias.com` through `proxy.conf.js`, which adds your `API_KEY`. Pressing **Run now**
there starts a real pipeline run on CI.

## Before publishing

- `metadata/screenshots/` were taken on CI's UI Development org and show real pipeline and boundary names; retake them
  on test data.
- Replace the default icons in `public/images/nav/`, then run `zbb gate` and commit `gate-stamp.json` (the repo's
  `AGENTS.md`).
