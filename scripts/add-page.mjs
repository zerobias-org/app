#!/usr/bin/env node
/**
 * add-page — add a page to an app made with create-app: the component, its route and its nav item. Works for both
 * boilerplates (Angular and React/Next.js); it tells them apart by next.config.ts.
 *
 *   node scripts/add-page.mjs <app> <page-name> [options]
 *
 *   <app>                     the app's name (e.g. acme-floor-tracker) or its folder (package/acme/floor-tracker)
 *   <page-name>               lowercase words with hyphens (e.g. reports, audit-log): the file and class names
 *
 *   --label "Audit log"       the nav label and page heading (default: the page name, title-cased)
 *   --path audit-log          the route path, without a leading slash (default: the page name). May have segments
 *                             (reports/archived); a path under another page's path nests under it in the portal nav.
 *                             Angular only: a resource page's path ends in `:<resourceType>Id`, every param named so
 *                             (standards/:standardId/elements/:elementId), with --no-nav; zb-gen-nav then lists it in
 *                             the app's resource_map, so the portal can open that resource type on it
 *   --icon history            the icon name for the rail (default: article): a Material Icons name for Angular,
 *                             a Material Symbols name for React
 *   --no-nav                  add the page and its route only (e.g. a detail page reached from another page)
 *   --resource-query selectedTask=task
 *                             Repeatable: the page opens a resource of that type in a panel or a dialog from that query
 *                             param (?selectedTask=<id>). Written on the route (Angular: its
 *                             `data: { resourceQuery: { selectedTask: 'task' } }`; React: the ROUTES entry's
 *                             `resourceQuery`), which the nav generator lists in the app's resource_map
 *                             (<app>/<path>?selectedTask={{taskId}})
 *   --no-gen-nav              don't run zb-gen-nav afterwards
 *   --json                    print the result as JSON (for scripts and AI agents)
 *
 * Angular: writes src/app/pages/<page-name>/<page-name>.ts (+ a spec), the route above `// zb:routes` in
 * src/app/app.routes.ts and the nav item above `// zb:nav` in src/app/core/nav.ts.
 * React (Next.js): writes src/app/<path>/page.tsx, the route above `// zb:routes` in src/lib/routes.ts and the nav item
 * above `// zb:nav` in src/lib/nav.ts.
 * The first nav page also becomes where the app opens: the root redirects to it (Angular: a `''` redirect above
 * `// zb:routes`; React: START in src/app/page.tsx), as every app's root opens its first page. Later pages leave the
 * root alone.
 * Then it regenerates the portal nav (when the app's dependencies are installed).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTES_MARKER = '// zb:routes';
const NAV_MARKER = '// zb:nav';

function fail(message) {
  console.error(`add-page: ${message}`);
  process.exit(1);
}

const warnings = [];
const titleCase = (s) => s.split(/[-/]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const pascalCase = (s) => s.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
/** A string safe inside single quotes in TS. */
const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
/** A string safe inside double quotes (the React template's style). */
const dquote = (s) => JSON.stringify(s);

function parseArgs(argv) {
  const out = { nav: true, genNav: true, resourceQuery: [] };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) fail(`${a} needs a value`);
      return argv[++i];
    };
    if (a === '--label') out.label = value();
    else if (a === '--path') out.path = value();
    else if (a === '--icon') out.icon = value();
    else if (a === '--dest') out.dest = value(); // where package/ lives (tests)
    else if (a === '--no-nav') out.nav = false;
    else if (a === '--resource-query') out.resourceQuery.push(value());
    else if (a === '--no-gen-nav') out.genNav = false;
    else if (a === '--json') out.json = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('-')) fail(`unknown option ${a}`);
    else positional.push(a);
  }
  [out.app, out.page] = positional;
  return out;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * The URL path an app is served under, which is its name: the one its package.json declares
 * (`zerobias.nav.baseHref`), else its folder. create-app and the deploy read it the same way.
 */
function urlName(pkg, folder) {
  return String(pkg?.zerobias?.nav?.baseHref ?? '').split('/').filter(Boolean).join('/') || folder;
}

/** The app folder: a path to it, the app's name (acme-floor-tracker), or its folder name under package/<org>/. */
function findApp(root, app) {
  const asPath = path.resolve(app);
  if (fs.existsSync(path.join(asPath, 'package.json')) && fs.existsSync(path.join(asPath, 'src/app'))) return asPath;
  const pkgDir = path.join(root, 'package');
  const found = [];
  for (const org of fs.existsSync(pkgDir) ? fs.readdirSync(pkgDir) : []) {
    const orgDir = path.join(pkgDir, org);
    if (!fs.statSync(orgDir).isDirectory()) continue;
    for (const folder of fs.readdirSync(orgDir)) {
      const dir = path.join(orgDir, folder);
      const pkg = readJson(path.join(dir, 'package.json'));
      if (pkg && (folder === app || urlName(pkg, folder) === app)) found.push(dir);
    }
  }
  if (!found.length) fail(`no app "${app}" under package/*/ (give its name, e.g. acme-floor-tracker, or its folder)`);
  if (found.length > 1) fail(`"${app}" is more than one app: give its folder (${found.map((d) => path.relative(root, d)).join(', ')})`);
  return found[0];
}

function insertAbove(file, marker, line, what) {
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.trim() === marker);
  if (at < 0) {
    fail(`${path.basename(file)} has no "${marker}" line, so the ${what} can't be placed. Put "  ${marker}" back inside `
      + 'the array where your entries go (create-app apps start with it), or add the entry by hand.');
  }
  lines.splice(at, 0, line);
  fs.writeFileSync(file, lines.join('\n'));
}

// ── main ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const args = parseArgs(process.argv.slice(2));
if (args.help || !args.app || !args.page) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1]
    .split('\n').map((l) => l.replace(/^ \* ?/, '')).join('\n').trim());
  process.exit(args.help ? 0 : 1);
}

const page = args.page;
if (!/^[a-z][a-z0-9-]*$/.test(page) || page.endsWith('-') || page.includes('--')) {
  fail(`page name "${page}" must be lowercase letters, digits and single hyphens, starting with a letter`);
}
const routePath = (args.path ?? page).replace(/^\/+|\/+$/g, '');
if (!routePath) fail('the path can\'t be empty (the root is the home page)');
/** A route param the portal can fill: `:<resourceType>Id` in camelCase (`:standardId` → standard). */
const RESOURCE_PARAM = /^:[a-z][A-Za-z0-9]*Id$/;
const routeParams = routePath.split('/').filter((s) => s.startsWith(':'));
for (const segment of routePath.split('/')) {
  if (segment.startsWith(':')) {
    if (!RESOURCE_PARAM.test(segment)) {
      fail(`route param "${segment}" must be :<resourceType>Id in camelCase (e.g. :standardId, :catalogAppId): the `
        + 'portal fills each param from the resource it opens, by that name');
    }
  } else if (!/^[a-z0-9][a-z0-9-]*$/.test(segment)) {
    fail(`path "${routePath}" must be lowercase segments of letters, digits and hyphens, or :<resourceType>Id params`);
  }
}
if (routeParams.length && args.nav) {
  fail(`"/${routePath}" has a route param, so it is a resource page, not a nav item: add --no-nav and link to it from `
    + 'a list page');
}
/** `--resource-query key=type` pairs: the query params the page opens a resource from. */
const resourceQuery = args.resourceQuery.map((pair) => {
  const m = /^([A-Za-z][A-Za-z0-9_]*)=([a-z][a-z0-9]*(?:_[a-z0-9]+)*)$/.exec(pair);
  if (!m) {
    fail(`--resource-query "${pair}" must be <query key>=<resource type>, e.g. selectedTask=task or app=catalog_app `
      + '(the type in snake_case, as the platform names it)');
  }
  return [m[1], m[2]];
});
if (new Set(resourceQuery.map(([key]) => key)).size !== resourceQuery.length) fail('--resource-query repeats a query key');
/** The resource type the page shows, from its last param (`:catalogAppId` → catalog_app); null for a plain page. */
const resourceType = routeParams.length
  ? routeParams.at(-1).slice(1, -2).replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`)
  : null;
const label = args.label ?? titleCase(page);
const icon = args.icon ?? 'article';
if (!/^[a-z0-9_]+$/.test(icon)) fail(`icon "${icon}" must be an icon name (Angular: Material Icons, React: Material Symbols), e.g. description or history`);

const root = args.dest ? path.resolve(args.dest) : REPO;
const appDir = findApp(root, args.app);
const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'));
/** The app's name is the URL path it is served under; package.json `name` is its package in the platform. */
const appName = urlName(pkg, path.basename(appDir));
const appTitle = pkg.zerobias?.nav?.name ?? appName;

const react = fs.existsSync(path.join(appDir, 'next.config.ts'));
if (react && routeParams.length) {
  fail('route params need the Angular boilerplate: the React app is a static export with no [id] pages, so pass ids '
    + 'as query params there');
}
const routesFile = path.join(appDir, react ? 'src/lib/routes.ts' : 'src/app/app.routes.ts');
const navFile = path.join(appDir, react ? 'src/lib/nav.ts' : 'src/app/core/nav.ts');
if (!fs.existsSync(routesFile)) fail(`${path.relative(root, routesFile)} not found`);
if (args.nav && !fs.existsSync(navFile)) fail(`${path.relative(root, navFile)} not found`);

const pageDir = react ? path.join(appDir, 'src/app', routePath) : path.join(appDir, 'src/app/pages', page);
if (react ? fs.existsSync(path.join(pageDir, 'page.tsx')) : fs.existsSync(pageDir)) {
  fail(`${path.relative(appDir, pageDir)}/ already exists`);
}
const routes = fs.readFileSync(routesFile, 'utf8');
if (new RegExp(`path:\\s*['"\`]${routePath.replace(/[/-]/g, '\\$&')}['"\`]`).test(routes)) {
  fail(`app.routes.ts already has the path "${routePath}"`);
}

// Check both markers before writing anything, so a failure leaves the app untouched.
const hasMarker = (file, marker) => fs.readFileSync(file, 'utf8').split('\n').some((l) => l.trim() === marker);
for (const [file, marker, what] of [[routesFile, ROUTES_MARKER, 'route'], ...(args.nav ? [[navFile, NAV_MARKER, 'nav item']] : [])]) {
  if (!hasMarker(file, marker)) {
    fail(`${path.basename(file)} has no "${marker}" line, so the ${what} can't be placed. Put "  ${marker}" back inside `
      + 'the array where your entries go (create-app apps start with it), or add the entry by hand.');
  }
}

const className = `${pascalCase(page)}Page`;
const files = [];
if (react) {
  const pageFile = path.join(pageDir, 'page.tsx');
  fs.mkdirSync(pageDir, { recursive: true });
  fs.writeFileSync(pageFile, `import { EmptyState } from "@/components/EmptyState";

/** ${label}. */
export default function ${className}() {
  return (
    <div className="page">
      <h1>${label.replace(/[<>&{}]/g, '')}</h1>
      <EmptyState icon="construction" title="Build this page" fill testId="${page}-empty">
        <span>Edit <code>src/app/${routePath}/page.tsx</code>. See the starter pages for tables (Remote table) and
          platform calls (API calls).</span>
      </EmptyState>
    </div>
  );
}
`);
  files.push(pageFile);
} else {
const selector = `app-${page}`;
const fileBase = path.join(pageDir, page);

fs.mkdirSync(pageDir, { recursive: true });
fs.writeFileSync(`${fileBase}.ts`, `import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ZbEmptyStateContainerComponent } from '@zerobias-org/ngx-library';

/** ${label}. */
@Component({
  selector: '${selector}',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ZbEmptyStateContainerComponent],
  template: \`
    <h1 class="title">${label.replace(/[<>&]/g, '')}</h1>
    <zb-empty-state-container class="empty" [fill]="true" data-testid="${page}-empty">
      <span class="empty-title">Build this page</span>
      <span class="empty-hint">Edit <code>src/app/pages/${page}/${page}.ts</code>. See the starter pages' examples for
        tables (Remote table) and platform calls (API calls).</span>
    </zb-empty-state-container>
  \`,
  styles: \`
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: var(--zb-spacing-md);
      box-sizing: border-box; padding: var(--zb-spacing-md);
    }
    .title { margin: 0; font-size: 22px; font-weight: 600; }
    .empty { margin: 0; }
    .empty-title { font-weight: 600; color: var(--zb-text); }
    .empty-hint { font-size: 13px; color: var(--zb-secondary-text); text-align: center; }
  \`,
})
export class ${className} {}
`);
fs.writeFileSync(`${fileBase}.spec.ts`, `import { TestBed } from '@angular/core/testing';

import { ${className} } from './${page}';

describe('${className}', () => {
  it('renders', () => {
    const fixture = TestBed.createComponent(${className});
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(${quote(label)});
  });
});
`);

  files.push(`${fileBase}.ts`, `${fileBase}.spec.ts`);
}

// The first nav page is where the app opens: the root redirects to it (unless the app already opens on a page of its
// own). The starter pages' redirect to the read-me sits below the marker, so this one, above it, wins.
let opensHere = false;
if (args.nav) {
  if (react) {
    const rootPage = path.join(appDir, 'src/app/page.tsx');
    const START_LINE = /^const START: string \| null = (BOILERPLATE_HOME|null);$/m;
    if (fs.existsSync(rootPage) && START_LINE.test(fs.readFileSync(rootPage, 'utf8'))) {
      fs.writeFileSync(rootPage, fs.readFileSync(rootPage, 'utf8').replace(START_LINE, `const START: string | null = ${dquote(`/${routePath}`)};`));
      files.push(rootPage);
      opensHere = true;
    }
  } else {
    const ownSection = routes.slice(0, routes.indexOf(ROUTES_MARKER));
    if (!/path:\s*''\s*,\s*redirectTo/.test(ownSection)) {
      insertAbove(routesFile, ROUTES_MARKER, `  { path: '', redirectTo: ${quote(routePath)}, pathMatch: 'full' },`, 'root redirect');
      opensHere = true;
    }
  }
}

if (react) {
  const query = resourceQuery.length
    ? `, resourceQuery: { ${resourceQuery.map(([key, type]) => `${key}: ${dquote(type)}`).join(', ')} }`
    : '';
  insertAbove(routesFile, ROUTES_MARKER, `  { path: ${dquote(routePath)}${query} },`, 'route');
} else {
  insertAbove(routesFile, ROUTES_MARKER,
    `  {\n    path: ${quote(routePath)},\n    loadComponent: () => import('./pages/${page}/${page}').then((m) => m.${className}),\n`
    + `    title: ${quote(`${label} · ${appTitle}`)},\n`
    + (resourceQuery.length
      ? `    data: { resourceQuery: { ${resourceQuery.map(([key, type]) => `${key}: ${quote(type)}`).join(', ')} } },\n`
      : '')
    + '  },', 'route');
}
if (args.nav) {
  const q = react ? dquote : quote;
  insertAbove(navFile, NAV_MARKER, `  { label: ${q(label)}, path: ${q(`/${routePath}`)}, icon: ${q(icon)} },`, 'nav item');
}

let genNav = 'skipped';
// The nav files change with a nav item, and with a resource page (the app's resource_map).
if ((args.nav || resourceType || resourceQuery.length) && args.genNav) {
  // Angular: zb-gen-nav from the angular client. React: the app's own copy, scripts/gen-nav.mjs (needs typescript).
  const bin = react ? path.join(appDir, 'scripts/gen-nav.mjs') : path.join(appDir, 'node_modules/.bin/zb-gen-nav');
  const installed = fs.existsSync(bin) && (!react || fs.existsSync(path.join(appDir, 'node_modules/typescript')));
  if (installed) {
    const r = react
      ? spawnSync(process.execPath, [bin], { cwd: appDir, encoding: 'utf8' })
      : spawnSync(bin, [], { cwd: appDir, encoding: 'utf8' });
    genNav = r.status === 0 ? 'updated' : 'failed';
    if (r.status !== 0) warnings.push(`zb-gen-nav failed: ${(r.stderr || r.stdout).trim().split('\n').pop()}`);
  } else {
    genNav = 'not installed';
    warnings.push('the nav generator isn\'t installed yet (npm install in the app), so run `npm run gen:nav` there afterwards');
  }
}

const rel = (f) => path.relative(process.cwd(), f);
const result = {
  app: appName, framework: react ? 'react' : 'angular', page, className, path: `/${routePath}`, label, icon, resourceType,
  resourceQuery: Object.fromEntries(resourceQuery),
  nav: args.nav, opensHere, genNav, files: [...files, routesFile, ...(args.nav ? [navFile] : [])].map(rel), warnings,
};
if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`add-page: added ${className} at /${routePath} to ${appName}${args.nav ? ` (nav: "${label}", ${icon})` : ''}`);
  if (resourceType) console.log(`  the page for a ${resourceType}: zb-gen-nav lists it in the app's resource_map`);
  if (opensHere) console.log(`  the app now opens on /${routePath} (its first page)`);
  for (const f of result.files) console.log(`  ${f}`);
  for (const [key, type] of resourceQuery) {
    console.log(`  opens a ${type} from ?${key}=: zb-gen-nav lists it in the app's resource_map`);
  }
  if (args.nav || resourceType || resourceQuery.length) console.log(`  portal nav: ${genNav}`);
  for (const w of warnings) console.warn(`add-page: warning: ${w}`);
}
