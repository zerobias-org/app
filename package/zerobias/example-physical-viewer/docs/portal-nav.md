# Portal navigation YAMLs (`npm run gen:nav`)

The portal builds its app tiles and nav tree from the platform's nav content
(`zerobias-com/platform/content/src/nav/<ui_version>`: `app/`, `page/`, `label/`). This app **generates its own**
set into `generated_nav/` here, from the same nav list that drives its side rail. That way the standalone rail and the portal
nav can't drift apart.

```bash
npm run gen:nav          # regenerate generated_nav/1.7/** (replaces this app's generated files)
npm run gen:nav:check    # exit 1 if nav/ is stale. Use it in CI.
```

The generated files are committed. Don't edit them by hand: change the inputs and rerun.

## Inputs

| Input | Default | Used for |
|---|---|---|
| Nav items: `readonly ZbPortalNavItem[]` (`{ label, path, icon }`) | `src/app/core/nav.ts#NAV_ITEMS` | One page per item. A path under another item's path becomes its child (`direct_pages`). `/` is a top-level sibling. |
| Routes | `src/app/app.routes.ts#routes` | Validation: every nav path must match a real route. No `:params` or redirects. Paths under `loadChildren` are accepted with a warning. |
| `angular.json` build `baseHref` | `/<package name>/` | The URL prefix of every page (`/example-physical-viewer/...`). |
| `package.json` → `zerobias.nav` | see below | App-level fields. |

The script reads the TypeScript source and never imports app code. Only **literal** entries are read: spreads (for
example a flag-gated `...(FLAG ? [...] : [])`) are skipped with a warning.

### `zerobias.nav`

```jsonc
{
  "zerobias": {
    "nav": {
      "appOrder": 11,                 // REQUIRED: the My Apps tile position, unique across all apps
      "name": "Example Physical Viewer", // default: title-cased package name
      "description": "…",             // the tile description (default: package.json description)
      "key": "example_physical_viewer", // label_key / file name (default: package name with - → _)
      "status": "visible",            // or "hidden" to keep the tile and pages out of the nav
      "pageIcons": { "/": "dashboard" },  // per-path override of the page icon
      "icons": { "black": "…", "gray": "…", "color": "…", "white": "…" },  // tile SVG paths
      "tileForegroundColor": "#3ee539",
      "tileBackgroundColor": "#233747",
      "releaseNotesUrl": "https://…",
      "access": { "app": { /* … */ }, "page": { /* … */ } },  // override the standard permissions per key
      "uiVersion": "1.7",
      "outDir": "generated_nav",
      "navItems": "src/app/core/nav.ts#NAV_ITEMS",
      "routes": "src/app/app.routes.ts#routes",
      "baseHref": "/example-physical-viewer/"
    }
  }
}
```

## Output conventions

- **Permissions:** the standard platform app set. The app is visible to `organization_type/any` in production and
  suspended-service orgs, with no contract level. Pages are visible to `organization_type/any` (self and
  visiting). Override them with `access`.
- **Ids:** UUIDv5 of `<uiVersion>/<kind>/<label_key>`, the same on every run, so loading the files again updates the
  records instead of duplicating them. Renaming a nav path changes its `label_key` and so its id. The old record stays
  in the platform DB until someone removes it there.
- **`label_key`:** `<key>_<path segments joined by _>`. For `/` it's `<key>_<slug of the label>`.
- **Page icons:** the portal only renders `dashboard`, `expand`, `rss`, `settings`, `tag` and `task`. The script maps
  common Material names (home/dashboard → `dashboard`, settings/tune → `settings`, task/checklist → `task`,
  label/sell → `tag`, rss_feed → `rss`). Anything else becomes `expand`. Use `pageIcons` to choose.
- **Detail routes** (anything with a `:param`) are deep links, not nav items, so they never get pages.

## Not covered by the script

- **Loading into the platform:** nothing loads `generated_nav/` from this repo. The files still have to reach the platform
  content (copied into `platform/content/src/nav/1.7/` and loaded by its `apply.sh` / dataloader).
- **Portal routing:** the portal resolves an app's URL prefix to its origin with the hard-coded `appUrlOrigins` list
  in each environment file. Until it knows `/example-physical-viewer`, the nav item shows but can't load the app.
- **Tile icons:** the default `images/nav/<variant>/app_<key>.svg` paths live in the static-resources repo. Until
  those SVGs exist (or `icons` points somewhere else), the tile renders blank.
