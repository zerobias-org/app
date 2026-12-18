/**
 * Tests for create-app and add-page. Run: node --test scripts/app-scripts.test.mjs
 *
 * Every run uses --dest (a temp folder holding its own package/), so nothing is ever written into this repo's apps.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageScope } from './package-scope.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const run = (script, args) => {
  const r = spawnSync(process.execPath, [path.join(here, script), ...args], { encoding: 'utf8', stdin: 'ignore' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zb-app-scripts-'));
const create = (dest, ...extra) => run('create-app.mjs', ['--org', 'acme', '--app', 'floor-tracker', '--dest', dest,
  '--yes', '--no-install', '--json', '--accent', '#12b3a8', ...extra]);
/** The npm scope of this repo's app packages, from `name` in zbb.yaml. */
const SCOPE = packageScope(path.join(here, '..'));
/** The new app's package in the platform, named as content artifacts are: @<scope>/<type>-<org>-<name>, <org>.<name>.<type>. */
const PACKAGE_NAME = `${SCOPE}/app-acme-floor_tracker`;
const PACKAGE_CODE = 'acme.floor_tracker.app';
/** The tile icons a new app names in `zerobias.nav.icons`: the two it ships, at the paths its package has them. */
const TILE_ICONS = {
  black: 'public/images/nav/color/app_acme_floor_tracker.svg',
  gray: 'public/images/nav/color/app_acme_floor_tracker.svg',
  color: 'public/images/nav/color/app_acme_floor_tracker.svg',
  white: 'public/images/nav/white/app_acme_floor_tracker.svg',
};

test('create-app puts the app in package/<org>/<app>, names it <org>-<app> and fills it in', () => {
  const dest = tmp();
  const r = create(dest, '--title', 'Floor Tracker', '--order', '20');
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.equal(out.name, 'acme-floor-tracker');
  assert.equal(out.key, 'acme_floor_tracker');
  const app = path.join(dest, 'package/acme/floor-tracker');
  assert.equal(out.dir, app);

  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  assert.equal(pkg.name, PACKAGE_NAME);
  assert.deepEqual(pkg.zerobias.nav, {
    key: 'acme_floor_tracker', name: 'Floor Tracker', description: 'Floor Tracker on ZeroBias', appOrder: 20,
    tileForegroundColor: '#12b3a8', icons: TILE_ICONS, baseHref: '/acme-floor-tracker/',
  });
  assert.match(fs.readFileSync(path.join(app, 'angular.json'), 'utf8'), /"baseHref": "\/acme-floor-tracker\/"/);
  assert.match(fs.readFileSync(path.join(app, 'src/app/app.html'), 'utf8'), /appName="acme-floor-tracker" appTitle="Floor Tracker"/);
  assert.ok(fs.existsSync(path.join(app, 'public/images/nav/color/app_acme_floor_tracker.svg')));
  assert.ok(fs.existsSync(path.join(app, 'public/images/nav/white/app_acme_floor_tracker.svg')));
  for (const skipped of ['node_modules', 'dist', '.angular']) assert.ok(!fs.existsSync(path.join(app, skipped)), skipped);

  // metadata/: the app's own ABOUTME.md, and a screenshots folder.
  const about = fs.readFileSync(path.join(app, 'metadata/ABOUTME.md'), 'utf8');
  assert.match(about, /^## What it does\n/);
  assert.ok(fs.existsSync(path.join(app, 'metadata/README.md')));
  assert.ok(fs.existsSync(path.join(app, 'metadata/screenshots/.gitkeep')));

  // No trace of the template's own name is left.
  const leftovers = spawnSync('grep', ['-rlE', 'app-template|app_template|App Template|__ORG__', app], { encoding: 'utf8' });
  assert.equal(leftovers.stdout, '');
});

test('create-app makes the app a platform app package: named as content artifacts are, with the tile icons it ships', () => {
  const ids = new Set();
  for (const framework of ['angular', 'react']) {
    const dest = tmp();
    const r = create(dest, '--framework', framework);
    assert.equal(r.code, 0, framework);
    const out = JSON.parse(r.out);
    assert.deepEqual([out.packageName, out.packageCode], [PACKAGE_NAME, PACKAGE_CODE], framework);
    const app = path.join(dest, 'package/acme/floor-tracker');
    const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
    const lock = JSON.parse(fs.readFileSync(path.join(app, 'package-lock.json'), 'utf8'));
    assert.deepEqual([pkg.name, lock.name, lock.packages[''].name], [PACKAGE_NAME, PACKAGE_NAME, PACKAGE_NAME], framework);
    const { nav, ...loader } = pkg.zerobias;
    assert.deepEqual(loader, {
      'import-artifact': 'app', 'dataloader-version': '1.0.0', package: PACKAGE_CODE,
      'catalog-files': ['public/images/nav/**'],
    }, framework);
    assert.equal(nav.key, 'acme_floor_tracker', framework);
    assert.deepEqual(nav.icons, TILE_ICONS, framework);

    // index.yml: the app in the catalog, under its own id, named as its nav tile is.
    const index = fs.readFileSync(path.join(app, 'index.yml'), 'utf8');
    const id = index.match(/^id: ([0-9a-f-]{36})$/m)?.[1];
    assert.ok(id && id !== '00000000-0000-0000-0000-000000000000', `${framework}: ${index}`);
    assert.ok(!ids.has(id), `${framework}: a new app gets a new id`);
    ids.add(id);
    assert.match(index, new RegExp(`^name: ${JSON.stringify(nav.name)}$`, 'm'), framework);
    assert.match(index, /^description: "Floor Tracker on ZeroBias"$/m, framework);
    assert.match(index, /^publisher: acme$/m, framework);
    for (const file of Object.values(nav.icons)) assert.ok(fs.existsSync(path.join(app, file)), `${framework}: ${file}`);

    // A Gradle project, which is what lets zbb gate and publish the app as a platform package.
    assert.equal(fs.readFileSync(path.join(app, 'build.gradle.kts'), 'utf8'), 'plugins { id("zb.content") }\n', framework);
  }
});

test('the same app name in two orgs gives two apps, each unique by its org', () => {
  const dest = tmp();
  assert.equal(create(dest).code, 0);
  const r = run('create-app.mjs', ['--org', 'globex', '--app', 'floor-tracker', '--dest', dest, '--yes', '--no-install', '--json']);
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.equal(out.dir, path.join(dest, 'package/globex/floor-tracker'));
  assert.deepEqual([out.name, out.key, out.packageName, out.packageCode],
    ['globex-floor-tracker', 'globex_floor_tracker', `${SCOPE}/app-globex-floor_tracker`, 'globex.floor_tracker.app']);

  // The folder name now names two apps; an app's name, or the path of its folder, names one.
  const both = run('add-page.mjs', ['floor-tracker', 'reports', '--dest', dest]);
  assert.equal(both.code, 1);
  assert.match(both.err, /"floor-tracker" is more than one app/);
  const byName = run('add-page.mjs', ['globex-floor-tracker', 'reports', '--dest', dest, '--json']);
  assert.equal(byName.code, 0, byName.err);
  assert.equal(JSON.parse(byName.out).app, 'globex-floor-tracker');
  const byPath = run('add-page.mjs', [path.join(dest, 'package/acme/floor-tracker'), 'audit-log', '--dest', dest, '--json']);
  assert.equal(byPath.code, 0, byPath.err);
  assert.equal(JSON.parse(byPath.out).app, 'acme-floor-tracker');
  assert.ok(fs.existsSync(path.join(dest, 'package/globex/floor-tracker/src/app/pages/reports/reports.ts')));
  assert.ok(!fs.existsSync(path.join(dest, 'package/acme/floor-tracker/src/app/pages/reports/reports.ts')));
});

test('create-app refuses a URL path another app already has, and a folder that is taken', () => {
  const dest = tmp();
  // A hand-made app is served at its folder name: package/zerobias/acme-floor-tracker is /acme-floor-tracker/.
  const handMade = path.join(dest, 'package/zerobias/acme-floor-tracker');
  fs.mkdirSync(handMade, { recursive: true });
  fs.writeFileSync(path.join(handMade, 'package.json'), '{"name":"acme-floor-tracker"}');
  const r = create(dest);
  assert.equal(r.code, 1);
  assert.match(r.err, /"acme-floor-tracker" is already an app here: package\/zerobias\/acme-floor-tracker/);

  const taken = path.join(dest, 'package/globex/floor-tracker');
  fs.mkdirSync(taken, { recursive: true });
  fs.writeFileSync(path.join(taken, 'package.json'), '{"zerobias":{"nav":{"baseHref":"/tracker/"}}}');
  const again = run('create-app.mjs', ['--org', 'globex', '--app', 'floor-tracker', '--dest', dest, '--yes', '--no-install']);
  assert.equal(again.code, 1);
  assert.match(again.err, /package\/globex\/floor-tracker already exists/);
});

test('a new app declares its URL path, is built for it, and the deploy reads the same one', () => {
  for (const framework of ['angular', 'react']) {
    const dest = tmp();
    assert.equal(create(dest, '--framework', framework).code, 0, framework);
    const app = path.join(dest, 'package/acme/floor-tracker');
    const declared = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8')).zerobias.nav.baseHref;
    assert.equal(declared, '/acme-floor-tracker/', framework);
    const built = framework === 'angular'
      ? fs.readFileSync(path.join(app, 'angular.json'), 'utf8').match(/"baseHref": "([^"]+)"/)[1]
      : `${fs.readFileSync(path.join(app, '.env.production'), 'utf8').match(/^NEXT_PUBLIC_BASE_PATH=(.*)$/m)[1]}/`;
    assert.equal(built, declared, framework);
  }

  // What the deploy is started with for the new app, as publish.yml reads it once the app's package is published.
  const dest = tmp();
  assert.equal(create(dest).code, 0);
  const deployed = spawnSync(process.execPath, [path.join(here, 'ci-published-apps.mjs'), '--branch', 'dev', '--app', 'acme/floor-tracker'],
    { cwd: dest, encoding: 'utf8' });
  assert.equal(deployed.status, 0, deployed.stderr);
  assert.equal(deployed.stdout, 'floor-tracker\tpackage/acme\tacme-floor-tracker\n');
});

test('create-app writes --description into metadata/ABOUTME.md', () => {
  const dest = tmp();
  const r = run('create-app.mjs', ['--org', 'acme', '--app', 'floor-tracker', '--description', 'Tracks who is on each floor.',
    '--dest', dest, '--yes', '--no-install']);
  assert.equal(r.code, 0, r.err);
  const about = fs.readFileSync(path.join(dest, 'package/acme/floor-tracker/metadata/ABOUTME.md'), 'utf8');
  assert.match(about, /## What it does\n\nTracks who is on each floor\./);
});

test('create-app also takes <org> <app> as arguments', () => {
  const dest = tmp();
  const r = run('create-app.mjs', ['acme', 'floor-tracker', '--dest', dest, '--yes', '--no-install', '--json']);
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(r.out).name, 'acme-floor-tracker');
});

test('create-app warns about the default accent', () => {
  const r = run('create-app.mjs', ['--org', 'acme', '--app', 'x-ray', '--dest', tmp(), '--yes', '--no-install', '--json']);
  assert.equal(r.code, 0, r.err);
  assert.match(JSON.parse(r.out).warnings.join(), /template default/);
});

test('create-app refuses names that are taken, reserved or malformed', () => {
  const dest = tmp();
  assert.equal(create(dest).code, 0);
  const cases = [
    [['--org', 'acme', '--app', 'floor-tracker'], /already an app here/],
    [['--org', 'acme', '--app', 'acme-thing'], /leave the org out/],
    [['--org', 'Acme', '--app', 'thing'], /org slug/],
    [['--org', 'acme', '--app', 'Thing'], /app name/],
    [['--org', 'acme', '--app', 'a--b'], /app name/],
    [['--app', 'thing'], /need the org slug and the app name/],
  ];
  for (const [args, message] of cases) {
    const r = run('create-app.mjs', [...args, '--dest', dest, '--yes', '--no-install']);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, message, args.join(' '));
  }
});

test('add-page adds the component, route and nav item above the markers', () => {
  const dest = tmp();
  create(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  const r = run('add-page.mjs', ['acme-floor-tracker', 'audit-log', '--dest', dest, '--icon', 'history', '--json']);
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.equal(out.app, 'acme-floor-tracker');
  assert.equal(out.className, 'AuditLogPage');
  assert.equal(out.path, '/audit-log');
  assert.equal(out.label, 'Audit Log');
  assert.equal(out.genNav, 'not installed');

  const component = fs.readFileSync(path.join(app, 'src/app/pages/audit-log/audit-log.ts'), 'utf8');
  assert.match(component, /export class AuditLogPage/);
  assert.match(component, /selector: 'app-audit-log'/);
  assert.ok(fs.existsSync(path.join(app, 'src/app/pages/audit-log/audit-log.spec.ts')));

  const routes = fs.readFileSync(path.join(app, 'src/app/app.routes.ts'), 'utf8');
  assert.ok(routes.indexOf("path: 'audit-log'") < routes.indexOf('// zb:routes'));
  assert.match(routes, /import\('\.\/pages\/audit-log\/audit-log'\)\.then\(\(m\) => m\.AuditLogPage\)/);
  const nav = fs.readFileSync(path.join(app, 'src/app/core/nav.ts'), 'utf8');
  assert.ok(nav.indexOf("{ label: 'Audit Log', path: '/audit-log', icon: 'history' }") < nav.indexOf('// zb:nav'));
});

test('add-page makes the first nav page where the app opens; later pages and --no-nav pages leave the root alone', () => {
  const dest = tmp();
  create(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  const routesFile = path.join(app, 'src/app/app.routes.ts');
  const redirects = () => fs.readFileSync(routesFile, 'utf8').match(/\{ path: '', redirectTo: '[^']+', pathMatch: 'full' \}/g) ?? [];

  assert.equal(run('add-page.mjs', ['acme-floor-tracker', 'detail', '--dest', dest, '--no-nav']).code, 0);
  assert.deepEqual(redirects(), [], 'a page outside the nav is not where the app opens');

  const first = JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'reports', '--dest', dest, '--json']).out);
  assert.equal(first.opensHere, true);
  const routes = fs.readFileSync(routesFile, 'utf8');
  assert.deepEqual(redirects(), ["{ path: '', redirectTo: 'reports', pathMatch: 'full' }"]);
  // Above the marker, so it wins over the starter pages' redirect to the read-me.
  assert.ok(routes.indexOf("redirectTo: 'reports'") < routes.indexOf('// zb:routes'));

  const second = JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'audit-log', '--dest', dest, '--json']).out);
  assert.equal(second.opensHere, false);
  assert.equal(redirects().length, 1, 'the app keeps opening on its first page');
});

test('add-page on a React app points START at the first nav page only', () => {
  const dest = tmp();
  assert.equal(create(dest, '--framework', 'react').code, 0);
  const rootPage = path.join(dest, 'package/acme/floor-tracker/src/app/page.tsx');
  const start = () => fs.readFileSync(rootPage, 'utf8').match(/^const START: string \| null = (.*);$/m)[1];
  assert.equal(start(), 'BOILERPLATE_HOME');

  assert.equal(JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'reports', '--dest', dest, '--json']).out).opensHere, true);
  assert.equal(start(), '"/reports"');
  assert.equal(JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'audit-log', '--dest', dest, '--json']).out).opensHere, false);
  assert.equal(start(), '"/reports"');
});

test('add-page --no-nav adds the route only; --path nests; quotes in labels are escaped', () => {
  const dest = tmp();
  create(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  assert.equal(run('add-page.mjs', ['acme-floor-tracker', 'detail', '--dest', dest, '--no-nav']).code, 0);
  assert.equal(run('add-page.mjs', ['acme-floor-tracker', 'archived', '--dest', dest, '--path', '/reports/archived/',
    '--label', "Owner's archive"]).code, 0);
  const nav = fs.readFileSync(path.join(app, 'src/app/core/nav.ts'), 'utf8');
  assert.ok(!nav.includes("'/detail'"));
  assert.ok(nav.includes("{ label: 'Owner\\'s archive', path: '/reports/archived', icon: 'article' }"));
  assert.match(fs.readFileSync(path.join(app, 'src/app/app.routes.ts'), 'utf8'), /path: 'detail'/);
});

test('add-page adds a resource page: a :<resourceType>Id route with no nav item, nested under its parent', () => {
  const dest = tmp();
  create(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  const standard = JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'standard', '--dest', dest, '--no-nav',
    '--path', 'standards/:standardId', '--json']).out);
  assert.equal(standard.resourceType, 'standard');
  assert.equal(standard.path, '/standards/:standardId');
  const element = JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'element', '--dest', dest, '--no-nav',
    '--path', 'standards/:standardId/elements/:elementId', '--json']).out);
  assert.equal(element.resourceType, 'element');
  const catalogApp = JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'catalog-app', '--dest', dest, '--no-nav',
    '--path', 'apps/:catalogAppId', '--json']).out);
  assert.equal(catalogApp.resourceType, 'catalog_app');

  const routes = fs.readFileSync(path.join(app, 'src/app/app.routes.ts'), 'utf8');
  assert.match(routes, /path: 'standards\/:standardId'/);
  assert.match(routes, /path: 'standards\/:standardId\/elements\/:elementId'/);
  assert.ok(!fs.readFileSync(path.join(app, 'src/app/core/nav.ts'), 'utf8').includes(':standardId'));
  // A plain page has none.
  assert.equal(JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'reports', '--dest', dest, '--json']).out).resourceType, null);
});

test('add-page --resource-query writes the route data a panel page declares its resource with', () => {
  const dest = tmp();
  create(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  const r = JSON.parse(run('add-page.mjs', ['acme-floor-tracker', 'tasks', '--dest', dest, '--json',
    '--resource-query', 'selectedTask=task', '--resource-query', 'selectedNote=file']).out);
  assert.deepEqual(r.resourceQuery, { selectedTask: 'task', selectedNote: 'file' });
  assert.match(fs.readFileSync(path.join(app, 'src/app/app.routes.ts'), 'utf8'),
    /path: 'tasks',[\s\S]*data: \{ resourceQuery: \{ selectedTask: 'task', selectedNote: 'file' \} \},/);
  for (const [pair, message] of [['selected-task=task', /must be <query key>=<resource type>/],
    ['selectedTask=Task', /must be <query key>=<resource type>/], ['selectedTask', /must be <query key>=<resource type>/]]) {
    const bad = run('add-page.mjs', ['acme-floor-tracker', 'other', '--dest', dest, '--resource-query', pair]);
    assert.equal(bad.code, 1, pair);
    assert.match(bad.err, message, pair);
  }
  const twice = run('add-page.mjs', ['acme-floor-tracker', 'other', '--dest', dest,
    '--resource-query', 'a=task', '--resource-query', 'a=file']);
  assert.match(twice.err, /repeats a query key/);
});

test('add-page --resource-query on a React app writes it on the ROUTES entry', () => {
  const dest = tmp();
  createReact(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  assert.equal(run('add-page.mjs', ['acme-floor-tracker', 'tasks', '--dest', dest, '--resource-query', 'selectedTask=task']).code, 0);
  assert.match(fs.readFileSync(path.join(app, 'src/lib/routes.ts'), 'utf8'),
    /\{ path: "tasks", resourceQuery: \{ selectedTask: "task" \} \},/);
});

test('add-page refuses route params on a React app', () => {
  const dest = tmp();
  createReact(dest);
  const r = run('add-page.mjs', ['acme-floor-tracker', 'standard', '--dest', dest, '--no-nav', '--path', 'standards/:standardId']);
  assert.equal(r.code, 1);
  assert.match(r.err, /route params need the Angular boilerplate/);
});

test('add-page refuses duplicates, bad names and a missing marker', () => {
  const dest = tmp();
  create(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  assert.equal(run('add-page.mjs', ['acme-floor-tracker', 'reports', '--dest', dest]).code, 0);
  const cases = [
    [['acme-floor-tracker', 'reports'], /already exists/],
    [['acme-floor-tracker', 'other', '--path', 'reports'], /already has the path "reports"/],
    [['acme-floor-tracker', 'Reports'], /page name/],
    [['acme-floor-tracker', 'x', '--path', 'items/:id', '--no-nav'], /must be :<resourceType>Id/],
    [['acme-floor-tracker', 'x', '--path', 'teams/:team_id', '--no-nav'], /must be :<resourceType>Id/],
    [['acme-floor-tracker', 'x', '--path', 'items/:itemId'], /resource page, not a nav item: add --no-nav/],
    [['nope', 'x'], /no app "nope"/],
  ];
  for (const [args, message] of cases) {
    const r = run('add-page.mjs', [...args, '--dest', dest]);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, message, args.join(' '));
  }
  const navFile = path.join(app, 'src/app/core/nav.ts');
  fs.writeFileSync(navFile, fs.readFileSync(navFile, 'utf8').replace('// zb:nav', ''));
  const r = run('add-page.mjs', ['acme-floor-tracker', 'more', '--dest', dest]);
  assert.equal(r.code, 1);
  assert.match(r.err, /no "\/\/ zb:nav" line/);
});

// ── React (Next.js) ──────────────────────────────────────────────────────────────────────────────────────────────

const createReact = (dest) => run('create-app.mjs', ['--org', 'acme', '--app', 'floor-tracker', '--framework', 'react',
  '--dest', dest, '--yes', '--no-install', '--json', '--accent', '#12b3a8', '--title', 'Floor Tracker']);

test('create-app --framework react fills in the Next.js app, env files included', () => {
  const dest = tmp();
  const r = createReact(dest);
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(r.out).framework, 'react');
  const app = path.join(dest, 'package/acme/floor-tracker');
  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  assert.equal(pkg.name, PACKAGE_NAME);
  assert.equal(pkg.zerobias.nav.baseHref, '/acme-floor-tracker/');
  assert.match(fs.readFileSync(path.join(app, '.env.production'), 'utf8'), /NEXT_PUBLIC_BASE_PATH=\/acme-floor-tracker\n/);
  assert.match(fs.readFileSync(path.join(app, 'src/lib/app.ts'), 'utf8'), /APP_NAME = "acme-floor-tracker"[\s\S]*APP_TITLE = "Floor Tracker"/);
  assert.ok(fs.existsSync(path.join(app, 'public/images/nav/color/app_acme_floor_tracker.svg')));
  for (const skipped of ['node_modules', 'dist', '.next', 'tsconfig.tsbuildinfo']) assert.ok(!fs.existsSync(path.join(app, skipped)), skipped);
  const leftovers = spawnSync('grep', ['-rlE', 'app-template|app_template|App Template|__ORG__', app], { encoding: 'utf8' });
  assert.equal(leftovers.stdout, '');
  assert.match(fs.readFileSync(path.join(app, 'metadata/ABOUTME.md'), 'utf8'), /^## What it does\n/);
});

test('create-app refuses an unknown framework', () => {
  const r = run('create-app.mjs', ['--org', 'acme', '--app', 'x-ray', '--framework', 'vue', '--dest', tmp(), '--yes', '--no-install']);
  assert.equal(r.code, 1);
  assert.match(r.err, /must be angular or react/);
});

test('add-page on a React app writes page.tsx, the route and the nav item', () => {
  const dest = tmp();
  createReact(dest);
  const app = path.join(dest, 'package/acme/floor-tracker');
  const r = run('add-page.mjs', ['acme-floor-tracker', 'archived', '--path', 'reports/archived', '--label', 'Archived reports',
    '--icon', 'inventory_2', '--dest', dest, '--json']);
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.equal(out.framework, 'react');
  assert.equal(out.className, 'ArchivedPage');
  const page = fs.readFileSync(path.join(app, 'src/app/reports/archived/page.tsx'), 'utf8');
  assert.match(page, /export default function ArchivedPage/);
  assert.match(page, /<h1>Archived reports<\/h1>/);
  const routes = fs.readFileSync(path.join(app, 'src/lib/routes.ts'), 'utf8');
  assert.ok(routes.indexOf('{ path: "reports/archived" },') < routes.indexOf('// zb:routes'));
  const nav = fs.readFileSync(path.join(app, 'src/lib/nav.ts'), 'utf8');
  assert.ok(nav.indexOf('{ label: "Archived reports", path: "/reports/archived", icon: "inventory_2" },') < nav.indexOf('// zb:nav'));

  const again = run('add-page.mjs', ['acme-floor-tracker', 'other', '--path', 'reports/archived', '--dest', dest]);
  assert.equal(again.code, 1);
  assert.match(again.err, /already exists/);
});

test('the package scope comes from the name in zbb.yaml, in double or single quotes', () => {
  const scopeOf = (line) => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'zbb.yaml'), `${line}\nversion: "1.0.0"\n`);
    return packageScope(dir);
  };
  assert.equal(scopeOf('name: "@zerobias-com/app"'), '@zerobias-com');
  assert.equal(scopeOf("name: '@zerobias-org/app'"), '@zerobias-org');
  assert.throws(() => scopeOf('name: app'), /zbb\.yaml: name must be "@<scope>\/app"/);
});
