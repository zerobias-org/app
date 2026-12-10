# example-angular-v2

The Angular reference app for building on the **ZeroBias platform** with the **v2 client + SDKs**
(`@zerobias-com/zerobias-client`), built on the ZeroBias component library **`@zerobias-org/ngx-library`**. Angular 21
(standalone, zoneless, signals). It covers the same demos as [`../example-nextjs-v2`](../example-nextjs-v2/): products,
key-value, projects, boards, tasks and modules, each showing the calls it makes.

> **Agents / contributors:** read **[AGENTS.md](./AGENTS.md)** first. What changed per version:
> **[CHANGELOG.md](./CHANGELOG.md)**. Using ngx-library: **[docs/using-ngx-library.md](./docs/using-ngx-library.md)**.

## Run it locally

```bash
export ZB_TOKEN='<platform api key>'               # private registry, for npm install
npm install
export API_KEY='<CI api key>'                      # the dev proxy signs /api calls to ci.zerobias.com with it
npm start                                           # http://localhost:4200/example-angular-v2/
```

The key is read by `proxy.conf.js` when the server starts; it is never bundled or committed.

## Build & test

```bash
npm run build   # static bundle in dist/ (baseHref /example-angular-v2/), what CI deploys
npm test        # Vitest
```

## The app frame

`src/app/frame/` is the same frame the Angular app template ships (`templates/angular-app`): `provideZbApp()` bootstraps
the client and session (`@zerobias-com/zerobias-angular-client`), and `<zb-portal-app-shell>` draws the toolbar, account
menu and rail when the app runs standalone, hides them inside the portal's iframe, and keeps the route in step with the
portal URL. Demo pages read the session through `ZbSessionService`. See [`src/app/frame/README.md`](./src/app/frame/README.md).

## As a platform app

This folder is also a platform app package: `index.yml` (the app in the catalog), `nav/` (its tile and pages),
`metadata/` (what the app picker shows about it) and the tile icons in `public/images/nav/`. After changing the nav
items (`src/app/core/nav.ts`), the routes or `zerobias.nav` in `package.json`, regenerate the nav:

```bash
npm run gen:nav          # zb-gen-nav, from @zerobias-com/zerobias-angular-client
npm run gen:nav:check    # fails if nav/ is stale
```
