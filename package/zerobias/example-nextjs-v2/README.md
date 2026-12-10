# example-nextjs-v2

Canonical example of building a custom app on the **ZeroBias platform** with the
**v2 client + SDKs** (`@zerobias-com/zerobias-client`). Next.js (App Router),
statically exported for S3/CloudFront.

> **Agents / contributors:** read **[AGENTS.md](./AGENTS.md)** first, then the
> per-feature reference in **[docs/](./docs/)**. What changed per version (and the
> SDK calls/patterns each version introduces): **[CHANGELOG.md](./CHANGELOG.md)**.

## Phase 1 features

| Feature | Route | Canonical SDK call |
|---|---|---|
| Auth gate (platform login redirect) | — | `app.init()` → auto `redirectLogin()` |
| Identity + org switch | header | `getWhoAmI()`, `getOrgApi().listOrgs()`, `selectOrg()` |
| Products catalog (read) | `/products` | `portalClient.getProductApi().search()` |
| Principal Key-Value (read + write) | `/pkv` | `danaClient.getPkvApi().upsertPrincipalKeyValue()` |
| API key (create) | user menu | `danaClient.getMeApi().createApiKey()` |

## Quick start (local dev)

```bash
# 1. Auth npm to the ZeroBias registry (get a ZB_TOKEN from the platform).
export ZB_TOKEN='<platform api key>'

# 2. A CI API key (the CI platform's user menu -> Create New API Key). `.env.development` (committed, no
#    secrets) reads it from your shell and proxies /api to https://ci.zerobias.com.
export API_KEY='<your CI ZeroBias API key>'

# 3. Install + run.
npm install
npm run dev        # http://localhost:3000
```

### Recommended: download the Next.js docs for your AI assistant

The local Next.js docs are **not committed** (git-ignored), so after cloning,
run this once to download the docs matching your exact Next.js version:

```bash
npx @next/codemod@latest agents-md   # auto-detects your Next version
```

It downloads the docs to `.next-docs/` and refreshes the index in
[`AGENTS.md`](./AGENTS.md). If you're building with an AI coding assistant
(Claude Code, Cursor, Copilot, …), this makes it noticeably more accurate — it
reads version-exact docs instead of guessing from training data. Re-run it
whenever you change the `next` version. See AGENTS.md for details.

## Build (production deliverable)

```bash
npm run build      # -> dist/  (static export, basePath /example-nextjs-v2)
npm run preview    # serve dist/ locally
```

The same `dist/` is promoted to uat / qa / prod — the client targets its own
origin's `/api` at runtime. See [docs/environments-and-deploy.md](./docs/environments-and-deploy.md).

## Test / lint / typecheck

```bash
npm test           # Vitest (unit tests)
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
```

## Requirements

- Node >= 22 (client engine requirement; see `.nvmrc`).
- A ZeroBias platform account + API key.

## Roadmap

- **Phase 2:** GitHub module chain, shared-session key, Data Explorer.
- **Phase 2/3:** FileService example.

## As a platform app

This folder is also a platform app package: `index.yml` (the app in the catalog), `nav/` (its tile and pages),
`metadata/` (what the app picker shows about it) and the tile icons in `public/images/nav/`. The portal nav's pages
come from `NAV_ITEMS` in `src/lib/nav.ts` (the rail's links; they repeat the demo registry in `src/lib/demos.ts`) and
`ROUTES` in `src/lib/routes.ts` (the route folders); `routes.test.ts` fails if they drift.

In the portal's iframe the app shows just its pages (the portal has the header and nav) and keeps its route in step
with the portal's URL, the query included, so a detail page (`/projects/detail?id=…`) survives a refresh or a shared
link (`src/lib/portal-nav.ts`, from the template). On its own it shows the header and the demo rail
(`src/components/AppShell.tsx`). Switching org reloads the app at its home page. After changing them or `zerobias.nav` in `package.json`, regenerate the nav:

```bash
npm run gen:nav
```
