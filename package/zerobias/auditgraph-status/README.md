# AuditGraph Status

A ZeroBias app (Angular 21) that shows whether each of an org's AuditGraphs is getting its data, and if not, why. Made
with `scripts/create-app.mjs`. What it does for users is in [`metadata/ABOUTME.md`](metadata/ABOUTME.md); this file is
for developers.

## The chart

One page, `/status` (`pages/status/status.ts`), with five linked columns in the order evidence flows:

**Boundary → Node → Connection → Pipeline → AuditGraph**

| Link | From the data |
| --- | --- |
| boundary → node | the node's `boundaryId`; a node with none hangs under the boundaries its connections serve |
| node → connection | the connection's `deployment.nodeId` (a node the org can't list is shown by `deployment.nodeName`) |
| connection → pipeline | each value of the pipeline's `targets`: a connection id, or one of its scopes (default scopes come with the connection; any other scope is looked up once with `ScopeApi.getSlim`) |
| boundary → pipeline | a pipeline with no targets (file-based, managed): "no connection needed" |
| pipeline → AuditGraph | the pipeline's boundary; one AuditGraph per boundary |

**Health** (`core/collection.ts`, `buildMap`): each item starts from its own status, then health flows left to right.
Anything whose upstream is down is *blocked*, and records the root item that blocks it. Boundaries are the scope and
never block anything. An AuditGraph is ok, warning or down by how many of its pipelines can still write to it.
**Root causes** are items that are down themselves, ranked by the pipelines and AuditGraphs downstream of them; those
with nothing downstream are listed separately as "Also down".

**Links** are SVG curves measured from the cards after each render (and on resize). Working links animate (off under
`prefers-reduced-motion`). A link into an AuditGraph takes the pipeline's health; boundary links are plain. Hover or
select an item to light up its chain. **Live** reloads every minute while the tab is visible.

## Platform calls

| Call | Used for | Changes anything |
| --- | --- | --- |
| `hubClient.getNodeApi().list` | nodes | no |
| `hubClient.getConnectionApi().list` | connections and their default scopes | no |
| `hubClient.getScopeApi().getSlim` | pipeline targets that name a non-default scope (up to 50) | no |
| `platformClient.getPipelineApi().list` | pipelines | no |
| `…getPipelineApi().performActionOnPipeline(id, runOnce)` | Run now | **starts a run** |

## Run it

```bash
export ZB_TOKEN='<a ZeroBias API key>'   # npm install reads @zerobias-* packages with it
npm install
export API_KEY='<your CI ZeroBias API key>'
npm start                                # http://localhost:4200/zerobias-auditgraph-status/
npm test                                 # the model (links, scopes, health, root causes) and the page
npm run gen:nav                          # after changing core/nav.ts or the routes; CI runs gen:nav:check
```

Local dev talks to `https://ci.zerobias.com` through `proxy.conf.js`, which adds your `API_KEY`. Pressing **Run now**
there starts a real pipeline run on CI. The map page's styles are over the template's 8 kB budget, so `angular.json`
warns at 12 kB for this app.

## Before publishing

- `metadata/screenshots/` were taken on CI's UI Development org and show real node, connection and pipeline names;
  retake them on test data.
- Replace the default icons in `public/images/nav/`, then run `zbb gate` and commit `gate-stamp.json` (the repo's
  `AGENTS.md`).
