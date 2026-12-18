# frame — the app's frame

The plumbing and chrome around the app's pages: client and session bootstrap, the toolbar, side rail and account
menu, and the portal iframe behaviour. **It belongs to the app.** An app forked from this one (or from
`example-angular-v2`) keeps the frame and puts its own pages inside.

How the pieces fit (see `playground/plans/building-apps-on-zerobias.html`):

- **`@zerobias-com/zerobias-angular-client`**: services that make the API easy: the session, the org, navigation.
  The client wiring here (`provideZbApp`'s client half, `ZbClientService`, `ZbSessionService`) is planned to move
  there as `provideZerobiasClient()` and a session service.
- **`@zerobias-org/ngx-library`**: generic portal-look components (tables, panels, chips…). **Nothing in this folder
  goes there.**
- **This folder**: the frame UI (shell, account menu, org switcher, dialogs, the dev test harness) stays with the app.

Rules:

- **Self-contained.** Nothing in this folder imports from the rest of the app (`../core`, `../pages`, …), with one
  exception: `src/i18n/en.json`, the app's fixed translations file, which `zb-client.ts` reads directly. That keeps
  the frame the same in every app and in zerobias-com/app.
- **The app uses it** through `provideZbApp()`, `<zb-portal-app-shell>` and the `ZbPortalNavItem` type.

## What's here

| Piece | What it does |
| --- | --- |
| `zb-client.ts` → `provideZbApp(config)` | The whole bootstrap in one call: the Angular client (services plus the vanilla-class and `'environment'` tokens, including `portalOrigin`), ngx-library's providers (animations, HttpClient, `provideZbDefaults()`, TranslateService with the app's `src/i18n/en.json`), the Material Symbols icon font, and the session initializer. An app's `app.config.ts` is `provideRouter(routes)` plus this. |
| `zb-client.service.ts` (`ZbClientService`), `zb-session.service.ts` (`ZbSessionService`) | The client `init()` (SSO when deployed, the dev proxy's API key locally; the client starts in the user's saved default org), and `user` / `org` / `api` signals for the frame. Switching org restarts the app at its entry URL, so nothing loaded for the old org survives. |
| `zb-portal-app-shell/` (`<zb-portal-app-shell>`) | **Standalone:** the portal-styled toolbar (icon, "ZeroBias", the app's title, the account menu, a `[zbShellActions]` slot for extra buttons), the 4px accent bar, and a side rail of `navItems`. **In the portal's iframe:** no toolbar and no rail, because the portal supplies its own; the content fills the frame. It starts the client's `NavigationService`, which keeps the route and the portal URL in step over the `app_ready` / `app_nav` messages, so deep links live in the portal URL and the CDN only ever serves the app's entry URL. |
| `zb-user-menu/`, `zb-org-switcher/` | The account menu: org switcher, theme toggle, Create API key (an app dialog), Sign out, and the app version (from `ZbAppConfig.version`). Built into the shell. |
| `zb-portal-test-harness/` (`<zb-portal-test-harness>`) | Dev only: a stand-in portal. It iframes the app at its entry URL, plays the portal's side of `app_ready` / `app_nav`, logs every message both ways, and keeps the app's route in its own `?app=` so a refresh tests a deep link. It does **not** prove the real portal routes to the app; that depends on the portal knowing the app (nav / route map). |

Usage:

```ts
// app.config.ts
providers: [provideRouter(routes), ...provideZbApp(environment)]
```

An app on the older frame calls `provideZbApp(environment, en)`. Drop the `en` argument and its import when it takes
this frame: the frame reads `src/i18n/en.json` itself.

The library components show translation keys only; the app owns every value in `src/i18n/en.json`. When a page
starts using a library component, add its keys with `npx zb-i18n add <selector or class>` (they come with the
library's suggested English) and run `npm run i18n:check` (`zb-i18n check`, the check the gate runs), which fails
when a component the app uses is missing one.

```html
<!-- app.html -->
<zb-portal-app-shell appName="physical-viewer" appTitle="Physical Viewer" [navItems]="navItems">
  <router-outlet />
</zb-portal-app-shell>
```

## Not done yet

- Handle `nav_denied`, sending the app to its not-found route as the ui apps' `ZerobiasAppRoot` does.
- The toolbar's `#000` / `#fff` match the portal's `.portal-toolbar` exactly; switch them to tokens.
- **Theme** comes from ngx-library's `ZbThemeService`, which `provideZbApp()` creates up front. Standalone it applies
  the saved preference; in the iframe it listens for the portal's theme message (sent on `app_ready` and after every
  change). That service accepts the message from any origin and broadcasts with `'*'`: an ngx-library fix.
