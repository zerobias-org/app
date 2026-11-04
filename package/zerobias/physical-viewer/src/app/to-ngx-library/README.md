# to-ngx-library — MOVE THESE TO `@zerobias-org/ngx-library`

Everything in this folder is **staged here temporarily** and must move to ngx-library. It is the plumbing every
app hosted in the ZeroBias portal needs. That plumbing is **ours to provide, not the external party's** (an org, a
partner dev, whoever builds an app) **to write**. An external app should drop in one component and get correct
portal behaviour.

Rules while it lives here:

- **Self-contained.** Nothing in this folder imports from the app (`../core`, `../pages`, …), so it lifts out as-is.
- **The app only consumes it** through `provideZbApp()`, `<zb-portal-app-shell>` and the `ZbPortalNavItem` type.
- Selector, class and CSS names already use the library's `zb-` prefix.

## What's here

The split: **this folder is the frame** (what we provide). **The rest of `src/app` is the app** (what an external
party writes): routes, rail links, pages built on the client API and ngx-library components. Here, that's the
physical viewer.

| Piece | What it does |
| --- | --- |
| `zb-client.ts` → `provideZbApp(config)` | The whole bootstrap in one call: the Angular client (services plus the vanilla-class and `'environment'` tokens), ngx-library's providers (animations, HttpClient, `provideZbDefaults()`, TranslateService with its components' English strings), the Material Symbols icon font, and the session initializer. An app's `app.config.ts` is `provideRouter(routes)` plus this. |
| `zb-client.service.ts` (`ZbClientService`), `zb-session.service.ts` (`ZbSessionService`) | The client `init()` (SSO when deployed, the dev proxy's API key locally; the client starts in the user's saved default org), and `user` / `org` / `api` signals for the frame. Switching org restarts the app at its entry URL, so nothing loaded for the old org survives. |
| `zb-portal-app-shell/` (`<zb-portal-app-shell>`) | The app frame. **Standalone:** the portal-styled toolbar (icon, "ZeroBias", the app's title, the account menu, a `[zbShellActions]` slot for extra buttons), the 4px accent bar, and a side rail of `navItems`. **In the portal's iframe:** no toolbar and no rail, because the portal supplies its own; the content fills the frame. It starts `ZbPortalNavService`. |
| `zb-portal-nav.service.ts` (`ZbPortalNavService`) | Route sync with the portal over the ui apps' `app_ready` / `app_nav` messages (see zb-ui-lib `ZerobiasAppRoot` + `NavigationService`). The app posts `app_ready { app }`. The portal answers `app_nav { pathname }` with the deep link, and the app navigates without echoing it. Each in-app navigation posts `app_nav { pathname: '/<app>/…' }` so the portal URL follows. Deep links therefore live in the portal URL, and the CDN only ever serves the app's entry URL. |
| `zb-portal-test-harness/` (`<zb-portal-test-harness>`) | A stand-in portal for development. It iframes the app at its entry URL, plays the portal's side of `app_ready` / `app_nav`, logs every message both ways, and keeps the app's route in its own `?app=` so a refresh tests a deep link. It shows the app is framed and talking to the portal. It does **not** guarantee the real portal routes to the app; that depends on the portal knowing the app (nav / route map), so check it in the portal. Mount it on a dev-only route of the app. |
| `zb-user-menu/`, `zb-org-switcher/` | The account menu: org switcher, theme toggle, Create API Key, Sign out, and the app version (from `ZbAppConfig.version`). Built into the shell. |

Usage — the whole app frame:

```ts
// app.config.ts
providers: [provideRouter(routes), ...provideZbApp(environment)]
```

```html
<!-- app.html -->
<zb-portal-app-shell appName="physical-viewer" appTitle="Physical Viewer" [navItems]="navItems">
  <router-outlet />
</zb-portal-app-shell>
```

## When moving

- **Where the service belongs.** `ZbPortalNavService` needs only the Router and `ZerobiasClientAppService`, so it may
  fit `@zerobias-com/zerobias-angular-client` better than ngx-library. The portal origin it checks duplicates the
  client's private `ZerobiasClientApp.getPortalOriginRoot()`; the client could expose that, or own the
  `app_nav` / `app_ready` handling outright.
- **Not done yet, and also the shell's job:**
  - Handle `nav_denied`, sending the app to its not-found route as `ZerobiasAppRoot` does.
  - Layout helpers. Ported portal UI uses zb-ui-lib's global `flexRow` / `flexColumn` / `gap8` attributes and the
    `zb-icon` / `zb-icon-button small` classes, which ngx-library lacks. This app shims them in
    `physical/physical-viewer.global.scss`; the library should ship them.
- **Theme** is handled by ngx-library's own `ZbThemeService`, so it is wired, not reimplemented. `provideZbApp()`
  creates it up front. Standalone, it applies the saved preference. In the iframe, it listens for the portal's theme
  message, which the portal (and the harness) sends on `app_ready` and after every change. The service itself
  accepts that message from any origin and broadcasts with `'*'`; tighten both in the library.
- The toolbar's `#000` / `#fff` match the portal's `.portal-toolbar` exactly. In the library, switch them to tokens.
