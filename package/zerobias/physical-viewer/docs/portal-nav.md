# Portal navigation YAMLs (`npm run gen:nav`)

The portal builds its app tiles and nav tree from the platform's nav content
(`zerobias-com/platform/content/src/nav/<ui_version>`: `app/`, `page/`, `label/`). This app **generates its own**
set into `nav/` here, from the same nav list that drives its side rail. That way the standalone rail and the portal
nav can't drift apart.

```bash
npm run gen:nav          # regenerate nav/** (replaces this app's generated files)
npm run gen:nav:check    # exit 1 if nav/ is stale. Use it in CI.
```

The generated files are committed. Don't edit them by hand: change the inputs and rerun.

## Inputs

| Input | Default | Used for |
|---|---|---|
| Nav items: `readonly ZbPortalNavItem[]` (`{ label, path, icon }`) | `src/app/core/nav.ts#NAV_ITEMS` | One page per item. A path under another item's path becomes its child (`direct_pages`). `/` is a top-level sibling. |
| Routes | `src/app/app.routes.ts#routes` | Validation: every nav path must match a real route. No `:params` or redirects. Paths under `loadChildren` are accepted with a warning. |
| `angular.json` build `baseHref` | `/<package name>/` | The URL prefix of every page (`/physical-viewer/...`). |
| `package.json` → `zerobias.nav` | see below | App-level fields. |

The script reads the TypeScript source and never imports app code. Only **literal** entries are read: spreads (for
example a flag-gated `...(FLAG ? [...] : [])`) are skipped with a warning.

### `zerobias.nav`

```jsonc
{
  "zerobias": {
    "nav": {
      "appOrder": 11,                 // REQUIRED: the My Apps tile position, unique across all apps
      "name": "Physical Viewer",      // default: title-cased package name
      "description": "…",             // the tile description (default: package.json description)
      "key": "physical_viewer",       // label_key / file name. Set it: the default (package name with - → _) doesn't fit a scoped name
      "status": "visible",            // or "hidden" to keep the tile and pages out of the nav
      "pageIcons": { "/": "dashboard" },  // per-path override of the page icon
      "icons": { "black": "…", "gray": "…", "color": "…", "white": "…" },  // tile SVGs, by their path in the package
      "tileForegroundColor": "#3ee539",
      "tileBackgroundColor": "#233747",
      "releaseNotesUrl": "https://…",
      "access": { "app": { /* … */ }, "page": { /* … */ } },  // override the standard permissions per key
      "uiVersion": "1.7",
      "outDir": "nav",
      "navItems": "src/app/core/nav.ts#NAV_ITEMS",
      "routes": "src/app/app.routes.ts#routes",
      "baseHref": "/physical-viewer/"
    }
  }
}
```

## Output conventions

- **Permissions:** the standard platform app set. The app is visible to `organization_type/any` in production and
  suspended-service orgs, with no contract level. Pages are visible to `organization_type/any` (self and
  visiting). Override them with `access`.
- **Ids:** UUIDv5 of `<uiVersion>/<kind>/<label_key>`, the same on every run, so loading the files again updates the
  records instead of duplicating them. Renaming a nav path changes its `label_key` and so its id: the next load of the
  app's package removes the old page and adds the new one, for every org that added the app.
- **`label_key`:** `<key>_<path segments joined by _>`. For `/` it's `<key>_<slug of the label>`.
- **Page icons:** the portal only renders `dashboard`, `expand`, `rss`, `settings`, `tag` and `task`. The script maps
  common Material names (home/dashboard → `dashboard`, settings/tune → `settings`, task/checklist → `task`,
  label/sell → `tag`, rss_feed → `rss`). Anything else becomes `expand`. Use `pageIcons` to choose.
- **Detail routes** (anything with a `:param`) are deep links, not nav items, so they never get pages.

## Not covered by the script

- **Loading into the platform:** the platform's dataloader loads `nav/` with the rest of the app's package, which the
  `zerobias` section of `package.json` describes (`import-artifact: app`; see *The platform package* in the repo's
  `AGENTS.md`). An org then adds the app from the app picker. Don't copy the files into the platform's own nav
  content (`platform/content/src/nav/`): that shows the app to every org. `zbb` gates and publishes the package from
  this repo (*zbb and Gradle* in the repo's `AGENTS.md`).
- **Portal routing:** the portal resolves an app's URL prefix to its origin with the hard-coded `appUrlOrigins` list
  in each environment file. Until it knows `/physical-viewer`, the nav item shows but can't load the app.
- **Tile icons:** `zerobias.nav.icons` names the app's own SVGs by their path in the package
  (`public/images/nav/{color,white}/app_physical_viewer.svg`), and `zerobias.catalog-files` has the platform store
  and serve them. Black and gray name the color file: the portal shows only color and white. Without `icons` the
  paths default to `images/nav/<variant>/app_<key>.svg`, which exist only for the platform's own apps. The portal
  still has to show an icon served this way: today it prefixes every tile icon with the static-content host.
