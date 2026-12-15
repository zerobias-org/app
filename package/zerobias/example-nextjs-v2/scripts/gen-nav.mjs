#!/usr/bin/env node
/**
 * zb-gen-nav — generate the portal navigation YAMLs (platform `content/src/nav/<ui_version>` format) for an app.
 *
 * A copy of `zb-gen-nav` from @zerobias-com/zerobias-angular-client, for apps that don't use Angular (this React
 * template), until the generator moves into @zerobias-com/zerobias-client. Same inputs and output. Run it from the
 * app's folder (`npm run gen:nav`). The original's usage:
 *
 *   npx zb-gen-nav            regenerate (replaces this app's generated files)
 *   npx zb-gen-nav --check    exit 1 if the files on disk are stale (for CI)
 *
 * or as a script: `"gen:nav": "zb-gen-nav"`, then `npm run gen:nav` / `npm run gen:nav -- --check`.
 *
 * It reads, without importing any app code (static TypeScript AST, using the app's own `typescript`):
 *
 *   - the nav items — a `readonly { label, path, icon }[]` const (the list the app's side rail uses), so the
 *     standalone rail and the portal nav come from ONE list;
 *   - the routes — every nav path must resolve to a real route (no `:params`, no redirects); a route entry with
 *     `resourceQuery: { <query key>: '<resource type>' }` is a page that opens that resource from that query param,
 *     written into the app file's `resource_map` (see RESOURCE MAP below);
 *   - package.json `zerobias.nav` — the app-level fields (name, description, tile order, tile colour, …), see
 *     DEFAULTS below; `appOrder` and `tileForegroundColor` are required;
 *   - angular.json `baseHref` — the URL prefix of every page (`/<app-name>/...`).
 *
 * and writes, under `<outDir>/` (default `nav/`; no ui_version folder, the version is in each file's `ui_version`):
 *
 *   app/<key>.yml                  the app (My Apps tile) — standard app permissions, `direct_pages` = top-level items
 *   label/<key>/<key>.yml          the app label (label_type: app)
 *   page/<key>/<label_key>.yml     one page per nav item (type: frame); a nav path under another nests as its child
 *   label/<key>/<label_key>.yml    one label per page (label_type: page)
 *
 * Ids are UUIDv5 of `<uiVersion>/<kind>/<label_key>` — stable across runs, so the dataloader upserts instead of
 * duplicating. (Renaming a path renames its label_key → a new id; the old record stays in the DB until removed there.)
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const APP_DIR = process.cwd();
const CHECK = process.argv.includes('--check');
if (!fs.existsSync(path.join(APP_DIR, 'package.json'))) {
  console.error('zb-gen-nav: no package.json here — run it from the app\'s folder');
  process.exit(1);
}
const require = createRequire(path.join(APP_DIR, 'package.json'));
let ts;
try {
  ts = require('typescript');
} catch {
  console.error('zb-gen-nav: the app has no `typescript` installed (it reads the nav items and routes with it)');
  process.exit(1);
}

/** Fixed namespace for the UUIDv5 ids — never change it, or every id changes. */
const ID_NAMESPACE = '839d085a-ea0e-4d02-8308-8f3ac5b4ae05';

/** The page `icon:` values the portal renders (anything else is blank). */
const PORTAL_PAGE_ICONS = new Set(['dashboard', 'expand', 'rss', 'settings', 'tag', 'task']);

/** Material Symbols name (the rail's icon) → portal page icon. Unlisted → `expand`; override per path in config. */
const MATERIAL_TO_PORTAL_ICON = {
  dashboard: 'dashboard',
  space_dashboard: 'dashboard',
  home: 'dashboard',
  settings: 'settings',
  tune: 'settings',
  task: 'task',
  task_alt: 'task',
  checklist: 'task',
  assignment: 'task',
  label: 'tag',
  sell: 'tag',
  tag: 'tag',
  rss_feed: 'rss',
};

/** The standard app permissions (what the platform's own apps use). Override per key in `zerobias.nav.access`. */
const STANDARD_ACCESS = {
  app: {
    authentication_required: true,
    valid_org_types_self: ['organization_type/any'],
    valid_eng_stages_self: ['engagement_stage/production', 'engagement_stage/suspended_service'],
    min_contract_level_self: 'contract_level/not_applicable',
    valid_org_types_visiting: ['organization_type/none'],
  },
  page: {
    valid_org_types_self: ['organization_type/any'],
    valid_org_types_visiting: ['organization_type/any'],
  },
};

const DEFAULTS = {
  uiVersion: '1.7',
  outDir: 'nav',
  navItems: 'src/app/core/nav.ts#NAV_ITEMS',
  routes: 'src/app/app.routes.ts#routes',
  status: 'visible',
  languageCode: 'en_us',
  tileBackgroundColor: '#233747',
};

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const warnings = [];
const warn = (m) => warnings.push(m);
function fail(m) {
  console.error(`zb-gen-nav: ${m}`);
  process.exit(1);
}
const readText = (rel) => fs.readFileSync(path.join(APP_DIR, rel), 'utf8');

/** RFC 4122 v5 (SHA-1, name-based). */
function uuidv5(name, namespace = ID_NAMESPACE) {
  const ns = Buffer.from(namespace.replace(/-/g, ''), 'hex');
  const hash = createHash('sha1').update(ns).update(name, 'utf8').digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const h = hash.subarray(0, 16).toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titleCase = (s) => s.split(/[-_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const segmentsOf = (p) => p.split('/').filter(Boolean);

// ── static TS reading ────────────────────────────────────────────────────────────────────────────────────────────────

/** `file#EXPORT` → the exported const's array literal (through `as const` / `satisfies` / parentheses). */
function readExportedArray(ref) {
  const [file, name] = ref.split('#');
  if (!file || !name) fail(`bad reference "${ref}" — expected "path/to/file.ts#EXPORT_NAME"`);
  if (!fs.existsSync(path.join(APP_DIR, file))) fail(`${file} not found (set zerobias.nav.navItems / routes)`);
  const sf = ts.createSourceFile(file, readText(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || decl.name.text !== name || !decl.initializer) continue;
      let init = decl.initializer;
      while (ts.isAsExpression(init) || ts.isSatisfiesExpression(init) || ts.isParenthesizedExpression(init)) {
        init = init.expression;
      }
      if (!ts.isArrayLiteralExpression(init)) fail(`${ref} is not an array literal`);
      return { node: init, where: ref };
    }
  }
  fail(`export "${name}" not found in ${file}`);
}

/** Evaluate a literal subtree: strings/numbers/booleans/objects/arrays. Functions → '<fn>', identifiers → '<ref>'. */
function literal(node, where) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return '<fn>';
  if (ts.isArrayLiteralExpression(node)) {
    const out = [];
    for (const el of node.elements) {
      if (ts.isSpreadElement(el)) {
        warn(`${where}: skipped a spread (\`...${el.expression.getText().replace(/\s+/g, ' ').slice(0, 50)}…\`) — only literal entries are read`);
        continue;
      }
      out.push(literal(el, where));
    }
    return out;
  }
  if (ts.isObjectLiteralExpression(node)) {
    const obj = {};
    for (const p of node.properties) {
      if (ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) {
        obj[p.name.text] = literal(p.initializer, where);
      } else if (ts.isMethodDeclaration(p) && ts.isIdentifier(p.name)) {
        obj[p.name.text] = '<fn>';
      }
    }
    return obj;
  }
  return '<ref>';
}

// ── inputs ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const pkg = JSON.parse(readText('package.json'));
const cfg = { ...DEFAULTS, ...(pkg.zerobias?.nav ?? {}) };
if (!pkg.name) fail('package.json has no "name"');
const appKey = cfg.key ?? pkg.name.replace(/-/g, '_');
if (!/^[a-z0-9_]+$/.test(appKey)) fail(`app key "${appKey}" must be lower snake_case (set zerobias.nav.key)`);
if (!Number.isInteger(cfg.appOrder)) fail('zerobias.nav.appOrder (the My Apps tile position, unique across apps) is required');
if (!/^#[0-9a-fA-F]{6}$/.test(cfg.tileForegroundColor ?? '')) {
  fail('zerobias.nav.tileForegroundColor (the app\'s accent colour, e.g. "#8b5cf6"; pick one no other app uses) is required');
}

/** The app's URL prefix: angular.json build `baseHref`, else `/<package name>/`. */
function urlBase() {
  if (cfg.baseHref) return `/${segmentsOf(cfg.baseHref).join('/')}`;
  try {
    const ng = JSON.parse(readText('angular.json'));
    for (const proj of Object.values(ng.projects ?? {})) {
      const href = proj?.architect?.build?.options?.baseHref;
      if (href) return `/${segmentsOf(href).join('/')}`;
    }
  } catch {
    /* no angular.json → fall through */
  }
  return `/${pkg.name}`;
}
const base = urlBase();

/** Every navigable route path (normalised, no leading slash). Redirects and `**` excluded; lazy children → prefixes. */
function collectRoutes() {
  const { node, where } = readExportedArray(cfg.routes);
  const exact = [];
  const lazyPrefixes = [];
  /** Resource targets in route order: `{ route }` for a `:<type>Id` page, `{ route, key, type }` for a query one. */
  const resources = [];
  const walk = (routes, prefix) => {
    for (const r of routes) {
      if (!r || typeof r !== 'object' || typeof r.path !== 'string') continue;
      if (r.path === '**') continue;
      const full = [...segmentsOf(prefix), ...segmentsOf(r.path)].join('/');
      if (!r.redirectTo) exact.push(full);
      if (!r.redirectTo && segmentsOf(full).at(-1)?.startsWith(':')) resources.push({ route: full });
      // React routes carry it on the entry; Angular routes in their data.
      const query = r.resourceQuery ?? r.data?.resourceQuery;
      if (!r.redirectTo && query !== undefined) {
        if (query && typeof query === 'object' && !Array.isArray(query)) {
          for (const [key, type] of Object.entries(query)) resources.push({ route: full, key, type });
        } else {
          warn(`route "/${full}": resourceQuery must be an object literal, { <query key>: '<resource type>' }`);
        }
      }
      if (Array.isArray(r.children)) walk(r.children, full);
      if (r.loadChildren) lazyPrefixes.push(full);
    }
  };
  walk(literal(node, where), '');
  return { exact, lazyPrefixes, resources };
}

function routeExists(navPath, { exact, lazyPrefixes }) {
  const segs = segmentsOf(navPath);
  const matches = (pattern) => {
    const ps = segmentsOf(pattern);
    return ps.length === segs.length && ps.every((p, i) => p.startsWith(':') || p === segs[i]);
  };
  if (exact.some(matches)) return true;
  const lazy = lazyPrefixes.find((p) => segmentsOf(p).every((s, i) => s.startsWith(':') || s === segs[i]));
  if (lazy !== undefined) {
    warn(`nav path "${navPath}" is under lazy loadChildren "/${lazy}" — not verified`);
    return true;
  }
  return false;
}

// ── model ────────────────────────────────────────────────────────────────────────────────────────────────────────────

const routes = collectRoutes();
const { node: navNode, where: navWhere } = readExportedArray(cfg.navItems);
const navItems = literal(navNode, navWhere);
if (!navItems.length) fail(`${cfg.navItems} has no literal entries`);

const pages = navItems.map((item, i) => {
  if (typeof item?.label !== 'string' || typeof item?.path !== 'string') {
    fail(`${cfg.navItems}[${i}] needs string "label" and "path"`);
  }
  const navPath = `/${segmentsOf(item.path).join('/')}`;
  if (navPath.includes(':')) fail(`nav path "${item.path}" has a route param — nav items must be static`);
  if (!routeExists(navPath, routes)) fail(`nav path "${item.path}" matches no route in ${cfg.routes}`);
  const segs = segmentsOf(navPath);
  const labelKey = segs.length ? `${appKey}_${segs.join('_')}` : `${appKey}_${slug(item.label)}`;
  const icon = cfg.pageIcons?.[navPath] ?? MATERIAL_TO_PORTAL_ICON[item.icon] ?? 'expand';
  if (!PORTAL_PAGE_ICONS.has(icon)) fail(`page icon "${icon}" for "${navPath}" — portal renders only ${[...PORTAL_PAGE_ICONS]}`);
  return { index: i, label: item.label, navPath, segs, labelKey, icon, children: [], parent: null };
});

const keys = new Set();
for (const p of pages) {
  if (keys.has(p.labelKey)) fail(`duplicate label_key "${p.labelKey}" — two nav items share a path/label`);
  keys.add(p.labelKey);
}

// Nest: a page's parent is the longest OTHER nav path that is a segment-prefix of it (the root "/" is a sibling tab).
for (const p of pages) {
  const parent = pages
    .filter((q) => q !== p && q.segs.length > 0 && q.segs.length < p.segs.length && q.segs.every((s, i) => s === p.segs[i]))
    .sort((a, b) => b.segs.length - a.segs.length)[0];
  p.parent = parent ?? null;
  if (parent) parent.children.push(p);
}
const topLevel = pages.filter((p) => !p.parent);
const orderAmong = (siblings, p) => siblings.indexOf(p) + 1;

// ── resource map ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The same rules as zb-gen-nav in @zerobias-com/zerobias-angular-client (2.0.85). A React app is a static export, so
// its resource pages are query ones: a route entry `{ path: "tasks", resourceQuery: { selectedTask: "task" } }` →
// `<app>/tasks?selectedTask={{taskId}}`. The portal takes the first template it can fill, so order is preference.

const RESOURCE_PARAM = /^[a-z][A-Za-z0-9]*Id$/;
const QUERY_KEY = /^[A-Za-z][A-Za-z0-9_]*$/;
const RESOURCE_TYPE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const camelToSnake = (s) => s.replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`);
const snakeToCamel = (s) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

/** `{ <resourceType>: [<template>, …] }` from the resource targets, in route order; undefined when there are none. */
function resourceMapOf(resources) {
  if (cfg.resourceMap === false) return undefined;
  const exclude = cfg.resourceMapExclude ?? [];
  const appPath = segmentsOf(base).join('/');
  const map = {};
  for (const { route, key, type: queryType } of resources) {
    if (exclude.some((part) => route.includes(part))) continue;
    const where = key === undefined ? `route "/${route}"` : `route "/${route}" (?${key}=)`;
    const segs = segmentsOf(route);
    const named = segs.filter((s) => s.startsWith(':')).map((s) => s.slice(1));
    const unfillable = named.filter((p) => !RESOURCE_PARAM.test(p));
    if (unfillable.length) {
      warn(`${where} is not in the resource map: the portal fills only \`:<resourceType>Id\` params `
        + `(${unfillable.map((p) => `:${p}`).join(', ')})`);
      continue;
    }
    const path = segs.map((s) => (s.startsWith(':') ? `{{${s.slice(1)}}}` : s)).join('/');
    let type;
    let template;
    if (key === undefined) {
      type = camelToSnake(named.at(-1).slice(0, -2));
      template = `${appPath}/${path}`;
    } else {
      if (!QUERY_KEY.test(key) || typeof queryType !== 'string' || !RESOURCE_TYPE.test(queryType)) {
        warn(`${where} is not in the resource map: resourceQuery takes { <query key>: '<resource type>' }, `
          + `e.g. { selectedTask: 'task' }, the type in snake_case (got ${JSON.stringify({ [key]: queryType })})`);
        continue;
      }
      type = queryType;
      template = `${appPath}${path ? `/${path}` : ''}?${key}={{${snakeToCamel(type)}Id}}`;
    }
    map[type] ??= [];
    if (!map[type].includes(template)) map[type].push(template);
  }
  const types = Object.keys(map).sort();
  return types.length ? Object.fromEntries(types.map((t) => [t, map[t]])) : undefined;
}

const resourceMap = resourceMapOf(routes.resources);

// ── emit ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const RESERVED = /^(true|false|null|yes|no|on|off|~|[-+]?\d[\d._]*(e[-+]?\d+)?)$/i;
function scalar(v) {
  if (v && typeof v === 'object' && 'raw' in v) return v.raw;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const s = String(v);
  return /^[A-Za-z0-9/][A-Za-z0-9 _./\-,()&']*$/.test(s) && !RESERVED.test(s) && !s.endsWith(' ') ? s : JSON.stringify(s);
}
function yaml(obj) {
  const lines = ['# GENERATED by zb-gen-nav (@zerobias-com/zerobias-angular-client) — do not edit; change the nav items / package.json zerobias.nav and rerun.'];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      lines.push(`${k}:`);
      for (const item of v) lines.push(`  - ${scalar(item)}`);
    } else if (v && typeof v === 'object' && !('raw' in v)) {
      // A map of lists (resource_map).
      lines.push(`${k}:`);
      for (const [k2, items] of Object.entries(v)) {
        lines.push(`  ${k2}:`);
        for (const item of items) lines.push(`    - ${scalar(item)}`);
      }
    } else {
      lines.push(`${k}: ${scalar(v)}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

const uiVersion = { raw: String(cfg.uiVersion) };
const id = (kind, key) => uuidv5(`${cfg.uiVersion}/${kind}/${key}`);
const appName = cfg.name ?? titleCase(pkg.name);
const access = {
  app: { ...STANDARD_ACCESS.app, ...(cfg.access?.app ?? {}) },
  page: { ...STANDARD_ACCESS.page, ...(cfg.access?.page ?? {}) },
};
const icon = (variant) => cfg.icons?.[variant] ?? `images/nav/${variant}/app_${appKey}.svg`;

const root = cfg.outDir;
const files = new Map();

files.set(
  path.join(root, 'app', `${appKey}.yml`),
  yaml({
    id: id('app', appKey),
    ui_version: uiVersion,
    released: true,
    app_order: cfg.appOrder,
    label_key: appKey,
    name: appName,
    status: cfg.status,
    app_menu_icon_url_string_black: icon('black'),
    app_tile_image_url_string_gray: icon('gray'),
    app_tile_image_url_string_color: icon('color'),
    app_tile_image_url_string_white: icon('white'),
    app_tile_image_foreground_color_code: cfg.tileForegroundColor,
    app_tile_image_background_color_code: cfg.tileBackgroundColor,
    app_tile_description: cfg.description ?? pkg.description ?? appName,
    app_version: `v${cfg.uiVersion}`,
    app_release_notes_url_string: cfg.releaseNotesUrl,
    app_type: 'Farscape App',
    page_type: 'module',
    ...access.app,
    direct_pages: topLevel.map((p) => `page/${p.labelKey}`),
    show_main_app: true,
    expand_resources: true,
    resource_map: resourceMap,
  }),
);

files.set(
  path.join(root, 'label', appKey, `${appKey}.yml`),
  yaml({ id: id('label', appKey), language_code: cfg.languageCode, label_key: appKey, label_string: appName, label_type: 'app' }),
);

for (const p of pages) {
  const siblings = p.parent ? p.parent.children : topLevel;
  files.set(
    path.join(root, 'page', appKey, `${p.labelKey}.yml`),
    yaml({
      id: id('page', p.labelKey),
      ui_version: uiVersion,
      released: true,
      page_order: orderAmong(siblings, p),
      icon: p.icon,
      label_key: p.labelKey,
      name: p.label,
      description: `${appName} ${p.label}`,
      status: cfg.status,
      url: `${base}${p.navPath === '/' ? '' : p.navPath}`,
      type: 'frame',
      ...access.page,
      direct_pages: p.children.length ? p.children.map((c) => `page/${c.labelKey}`) : undefined,
    }),
  );
  files.set(
    path.join(root, 'label', appKey, `${p.labelKey}.yml`),
    yaml({ id: id('label', p.labelKey), language_code: cfg.languageCode, label_key: p.labelKey, label_string: p.label, label_type: 'page' }),
  );
}

// ── write / check ────────────────────────────────────────────────────────────────────────────────────────────────────

/** This app's generated files currently on disk (only its own app file + label/page subfolders). */
function existing() {
  const out = [];
  const appFile = path.join(root, 'app', `${appKey}.yml`);
  if (fs.existsSync(path.join(APP_DIR, appFile))) out.push(appFile);
  for (const kind of ['label', 'page']) {
    const dir = path.join(root, kind, appKey);
    if (!fs.existsSync(path.join(APP_DIR, dir))) continue;
    for (const f of fs.readdirSync(path.join(APP_DIR, dir))) if (f.endsWith('.yml')) out.push(path.join(dir, f));
  }
  return out;
}

for (const w of warnings) console.warn(`zb-gen-nav: warning: ${w}`);

if (CHECK) {
  const stale = [];
  for (const [rel, content] of files) {
    const abs = path.join(APP_DIR, rel);
    if (!fs.existsSync(abs) || fs.readFileSync(abs, 'utf8') !== content) stale.push(`changed  ${rel}`);
  }
  for (const rel of existing()) if (!files.has(rel)) stale.push(`orphan   ${rel}`);
  if (stale.length) {
    console.error(`zb-gen-nav: nav YAMLs are stale — run \`npx zb-gen-nav\`:\n  ${stale.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`zb-gen-nav: ${files.size} nav files up to date.`);
} else {
  for (const rel of existing()) if (!files.has(rel)) fs.rmSync(path.join(APP_DIR, rel));
  for (const [rel, content] of files) {
    fs.mkdirSync(path.dirname(path.join(APP_DIR, rel)), { recursive: true });
    fs.writeFileSync(path.join(APP_DIR, rel), content);
  }
  console.log(`zb-gen-nav: wrote ${files.size} files to ${root}/ (${pages.length} pages, url base ${base})`);
}
