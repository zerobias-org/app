#!/usr/bin/env node
/**
 * create-app — start a new ZeroBias app from a boilerplate: templates/angular-app or templates/react-app.
 *
 *   node scripts/create-app.mjs --org <org-slug> --app <app-name> [options]
 *   node scripts/create-app.mjs <org-slug> <app-name> [options]
 *
 * The app lives in package/<org-slug>/<app-name>/, as content artifacts do (the vendor, then the name). Its name is
 * `<org-slug>-<app-name>` (e.g. acme + floor-tracker → acme-floor-tracker): its URL path and nav key. Those are one
 * namespace across all orgs, so the org in front keeps them unique. package.json `zerobias.nav.baseHref` declares the
 * URL path, and the deploy serves the folder there. Missing values are asked for (unless --yes).
 *
 *   --framework angular|react the boilerplate: Angular 21 (default) or React (Next.js, static export)
 *   --title "My App"          display name (default: the app name, title-cased)
 *   --description "..."       portal tile description
 *   --accent "#8b5cf6"        tile accent colour (default: the template's grey-blue, with a warning)
 *   --order 14                My Apps tile position (default: one after the highest in this repo)
 *   --no-install              skip `npm install`
 *   --yes                     don't ask; use the defaults for anything not given (--org and --app are then required)
 *   --json                    print the result as JSON (for scripts and AI agents)
 *
 * It copies the template to package/<org-slug>/<app-name>/ (metadata/ included: with --description,
 * ABOUTME.md gets what the app does), fills in the names, renames the app icons to
 * app_<app_key>.svg and runs `npm install`. Among the names is the app's package in the platform, named as content
 * artifacts are, from the org and the app's own name: package.json `name` is @<scope>/app-<org-slug>-<app_name>
 * and `zerobias.package` is <org-slug>.<app_name>.app (acme + floor-tracker → @zerobias-org/app-acme-floor_tracker
 * and acme.floor_tracker.app). index.yml, the app as the platform's catalog lists it, gets an id of its own, the
 * display name and the description. The name must be unique: the script checks the URL paths of this repo's apps (every
 * org, and the main/qa/uat/dev branches it has fetched) and the platform's own names. That check is an early warning;
 * the platform registry is the final word.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The npm scope of this repo's app packages: the scope of `name` in zbb.yaml, the one place each repo sets it. */
function packageScope() {
  const scope = fs.readFileSync(path.join(REPO, 'zbb.yaml'), 'utf8').match(/^name:\s*"(@[^/"]+)\//m)?.[1];
  if (!scope) fail('zbb.yaml: name must be "@<scope>/app"');
  return scope;
}
/** The boilerplate for each framework. */
const TEMPLATES = {
  angular: path.join(REPO, 'templates', 'angular-app'),
  react: path.join(REPO, 'templates', 'react-app'),
};

/** The template's own name, key and title: replaced throughout the copy. */
const TEMPLATE_NAME = 'app-template';
const TEMPLATE_KEY = 'app_template';
const TEMPLATE_TITLE = 'App Template';
const TEMPLATE_ACCENT = '#90a4ae';

/** Never copied. */
const SKIP = new Set(['node_modules', 'dist', '.angular', '.next', 'out', 'next-env.d.ts']);
/** Never copied from the template's top level only (a nested `nav/`, like public/images/nav, is the app's). */
const SKIP_TOP = new Set(['nav', 'generated_nav']);

/** Names the platform already uses: its apps and the portal's own paths. */
const RESERVED = new Set([
  'governance-app', 'boundary-manager-app', 'catalog-app', 'projects-app', 'tasks-app', 'learning-center-app',
  'audit-graph-db-app', 'data-lake-app', 'portal', 'api', 'login', 'logout', 'resource', 'resources',
  'session_init', 'ssh-gateway', 'assets', 'static', 'images', 'app', 'apps',
]);

/** Accents the platform's own apps use (static-assets images/nav/color). */
const PLATFORM_ACCENTS = {
  '#eef24c': 'Assessment', '#f23d3d': 'Audit Manager / Audit Room', '#00aff0': 'Solution Portal / Inventory',
  '#9beace': 'Governance / Learning Center', '#ef16bb': 'Integrations', '#e8913a': 'Marketplace',
  '#8b5cf6': 'Projects', '#3ee539': 'Remediation', '#40a832': 'Tasks',
};

const BRANCHES = ['main', 'qa', 'uat', 'dev'];

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────

function fail(message) {
  console.error(`create-app: ${message}`);
  process.exit(1);
}

const warnings = [];
const warn = (message) => warnings.push(message);

const titleCase = (s) => s.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

function parseArgs(argv) {
  const out = { install: true, yes: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) fail(`${a} needs a value`);
      return argv[++i];
    };
    if (a === '--org') out.org = value();
    else if (a === '--app') out.app = value();
    else if (a === '--framework') out.framework = value();
    else if (a === '--title') out.title = value();
    else if (a === '--description') out.description = value();
    else if (a === '--accent') out.accent = value();
    else if (a === '--order') out.order = value();
    else if (a === '--dest') out.dest = value(); // where package/ lives (tests)
    else if (a === '--no-install') out.install = false;
    else if (a === '--yes' || a === '-y') out.yes = true;
    else if (a === '--json') out.json = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('-')) fail(`unknown option ${a}`);
    else positional.push(a);
  }
  if (positional.length === 1 && positional[0].includes('/')) [out.org, out.app] = positional[0].split('/');
  else [out.org = out.org, out.app = out.app] = positional;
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
 * (`zerobias.nav.baseHref`), else its folder. The deploy (scripts/ci-published-apps.mjs) reads it the same way.
 */
function urlName(pkg, folder) {
  return String(pkg?.zerobias?.nav?.baseHref ?? '').split('/').filter(Boolean).join('/') || folder;
}

/** Every app folder in this checkout: [{ org, name, url, dir }], `name` being the folder and `url` its URL path. */
function localApps(root) {
  const pkgDir = path.join(root, 'package');
  if (!fs.existsSync(pkgDir)) return [];
  const apps = [];
  for (const org of fs.readdirSync(pkgDir)) {
    const orgDir = path.join(pkgDir, org);
    if (!fs.statSync(orgDir).isDirectory()) continue;
    for (const name of fs.readdirSync(orgDir)) {
      const dir = path.join(orgDir, name);
      if (fs.statSync(dir).isDirectory()) apps.push({ org, name, url: urlName(readJson(path.join(dir, 'package.json')), name), dir });
    }
  }
  return apps;
}

/** The URL paths of the apps on the fetched env branches (origin/<branch>), when git has them. */
function branchApps() {
  const found = new Map();
  const git = (...args) => execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const lines = (out) => out.split('\n').filter(Boolean);
  for (const branch of BRANCHES) {
    try {
      for (const orgPath of lines(git('ls-tree', '-d', '--name-only', `origin/${branch}`, 'package/'))) {
        for (const appPath of lines(git('ls-tree', '-d', '--name-only', `origin/${branch}`, `${orgPath}/`))) {
          const [, org, folder] = appPath.split('/');
          let pkg = null;
          try {
            pkg = JSON.parse(git('show', `origin/${branch}:${appPath}/package.json`));
          } catch {
            /* a folder without a package.json */
          }
          const url = urlName(pkg, folder);
          if (!found.has(url)) found.set(url, `${org}/${folder} on ${branch}`);
        }
      }
    } catch {
      /* branch not fetched, or not a git checkout: skip */
    }
  }
  return found;
}

function copyTemplate(from, to, top = true) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.endsWith('.tsbuildinfo') || (top && SKIP_TOP.has(entry.name))) continue;
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyTemplate(src, dest, false);
    else fs.copyFileSync(src, dest);
  }
}

const TEXT = /\.(ts|tsx|html|scss|css|json|js|mjs|md|txt|yml|yaml)$|^\.(editorconfig|gitignore|npmrc|nvmrc)$|^\.env(\..+)?$/;

function replaceTokens(dir, replace) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      replaceTokens(file, replace);
    } else if (TEXT.test(entry.name)) {
      const before = fs.readFileSync(file, 'utf8');
      const after = replace(before);
      if (after !== before) fs.writeFileSync(file, after);
    }
  }
}

/** Rename files whose name carries the template key (the app icons). */
function renameKeyed(dir, key) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) renameKeyed(file, key);
    else if (entry.name.includes(TEMPLATE_KEY)) fs.renameSync(file, path.join(dir, entry.name.replace(TEMPLATE_KEY, key)));
  }
}

// ── main ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1]
    .split('\n').map((l) => l.replace(/^ \* ?/, '')).join('\n').trim());
  process.exit(0);
}
// Anything not given is asked (unless --yes, or no terminal).
const rl = args.yes || !process.stdin.isTTY ? null : readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = async (question, fallback) => {
  if (!rl) return fallback;
  const answer = (await rl.question(fallback ? `${question} (${fallback}): ` : `${question}: `)).trim();
  return answer || fallback;
};

const org = (args.org ?? await ask('Your org slug (e.g. acme)', '')).trim();
const app = (args.app ?? await ask('Your app name (e.g. floor-tracker)', '')).trim();
if (!org || !app) fail('need the org slug and the app name: --org <org-slug> --app <app-name>');
if (!/^[a-z0-9][a-z0-9-]*$/.test(org) || org.endsWith('-') || org.includes('--')) {
  fail(`org slug "${org}" must be lowercase letters, digits and single hyphens`);
}
if (!/^[a-z][a-z0-9-]*$/.test(app) || app.endsWith('-') || app.includes('--')) {
  fail(`app name "${app}" must be lowercase letters, digits and single hyphens, starting with a letter`);
}
if (app === org || app.startsWith(`${org}-`)) fail(`leave the org out of the app name: the script adds "${org}-" itself`);

const framework = (args.framework ?? await ask('Framework: angular or react', 'angular')).trim().toLowerCase();
const TEMPLATE = TEMPLATES[framework];
if (!TEMPLATE) fail(`framework "${framework}" must be angular or react`);
if (!fs.existsSync(TEMPLATE)) fail(`template not found at ${path.relative(process.cwd(), TEMPLATE)}`);

const name = `${org}-${app}`;
if (name.length > 40) fail(`"${name}" is longer than 40 characters`);
if (name.startsWith('zerobias') && org !== 'zerobias') fail(`"${name}": names starting with "zerobias" are ZeroBias's`);
if (name === TEMPLATE_NAME) fail(`"${name}" is the template's own name`);
if (RESERVED.has(name)) fail(`"${name}" is a platform name (an app or a portal path)`);

const root = args.dest ? path.resolve(args.dest) : REPO;
const apps = localApps(root);
const clash = apps.find((a) => a.url === name);
if (clash) fail(`"${name}" is already an app here: package/${clash.org}/${clash.name}`);
if (!args.dest) {
  const onBranch = branchApps().get(name);
  if (onBranch) fail(`"${name}" is already an app: ${onBranch}`);
}
const dest = path.join(root, 'package', org, app);
if (fs.existsSync(dest)) fail(`package/${org}/${app} already exists`);

const key = name.replace(/-/g, '_');
/**
 * The app's package in the platform, named as content artifacts are, from the org and the app's own name:
 * @<scope>/<type>-<org>-<name> and <org>.<name>.<type>. The org is not repeated, as it is in the app's key. The scope is
 * the scope of `name` in this repo's zbb.yaml.
 */
const packageSegment = app.replace(/-/g, '_');
const packageName = `${packageScope()}/app-${org}-${packageSegment}`;
const packageCode = `${org}.${packageSegment}.app`;

const title = args.title ?? await ask('Display name', titleCase(app));
const description = args.description ?? await ask('Tile description', `${title} on ZeroBias`);

const otherAccents = new Map(Object.entries(PLATFORM_ACCENTS));
let highestOrder = 10;
for (const app of apps) {
  const nav = readJson(path.join(app.dir, 'package.json'))?.zerobias?.nav;
  if (nav?.tileForegroundColor) otherAccents.set(nav.tileForegroundColor.toLowerCase(), `${app.org}/${app.name}`);
  if (Number.isInteger(nav?.appOrder)) highestOrder = Math.max(highestOrder, nav.appOrder);
}

const accent = (args.accent ?? await ask('Accent colour', TEMPLATE_ACCENT)).toLowerCase();
if (!/^#[0-9a-f]{6}$/.test(accent)) fail(`accent "${accent}" must be a hex colour like #8b5cf6`);
if (accent === TEMPLATE_ACCENT) warn(`accent ${accent} is the template default: pick your own before you publish`);
else if (otherAccents.has(accent)) warn(`accent ${accent} is already used by ${otherAccents.get(accent)}`);

const order = Number(args.order ?? await ask('Tile order', String(highestOrder + 1)));
if (!Number.isInteger(order) || order < 1) fail(`tile order "${order}" must be a positive whole number`);
rl?.close();

// Copy and fill in.
copyTemplate(TEMPLATE, dest);
replaceTokens(dest, (text) => text
  .replaceAll(TEMPLATE_NAME, name)
  .replaceAll(TEMPLATE_KEY, key)
  .replaceAll(TEMPLATE_TITLE, title)
  .replaceAll('__ORG__', org));

// metadata/ABOUTME.md: the app's description, when one was given, as its "What it does".
const aboutFile = path.join(dest, 'metadata', 'ABOUTME.md');
if (args.description && fs.existsSync(aboutFile)) {
  fs.writeFileSync(aboutFile, fs.readFileSync(aboutFile, 'utf8')
    .replace('_One or two sentences: what the app does._', args.description));
}

// index.yml: the app in the platform's catalog, under an id of its own that never changes.
const indexFile = path.join(dest, 'index.yml');
if (fs.existsSync(indexFile)) {
  fs.writeFileSync(indexFile, fs.readFileSync(indexFile, 'utf8')
    .replace(/^id: .*$/m, `id: ${randomUUID()}`)
    .replace(/^name: .*$/m, `name: ${JSON.stringify(title)}`)
    .replace(/^description: .*$/m, `description: ${JSON.stringify(description)}`));
}
renameKeyed(dest, key);

const pkgFile = path.join(dest, 'package.json');
const pkg = readJson(pkgFile);
pkg.name = packageName;
pkg.description = description;
pkg.zerobias.package = packageCode;
pkg.zerobias.nav = {
  ...pkg.zerobias.nav, key, name: title, description, appOrder: order, tileForegroundColor: accent, baseHref: `/${name}/`,
};
fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);

// package-lock.json names the package too.
const lockFile = path.join(dest, 'package-lock.json');
const lock = readJson(lockFile);
if (lock) {
  lock.name = packageName;
  if (lock.packages?.['']) lock.packages[''].name = packageName;
  fs.writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
}

const rel = path.relative(process.cwd(), dest) || '.';
const log = args.json ? () => {} : (m) => console.log(m);
log(`create-app: created ${rel} (${framework}, ${title}, /${name}/, key ${key}, accent ${accent}, tile ${order})`);

let installed = false;
if (args.install) {
  log('create-app: npm install…');
  const r = spawnSync('npm', ['install'], { cwd: dest, stdio: args.json ? 'ignore' : 'inherit' });
  installed = r.status === 0;
  if (!installed) warn('npm install failed: set ZB_TOKEN (a ZeroBias API key) and run it again in the app folder');
}

if (args.json) {
  console.log(JSON.stringify({ name, org, app, framework, key, packageName, packageCode, dir: dest, title, description, accent, order, installed, warnings }, null, 2));
  process.exit(0);
}
for (const w of warnings) console.warn(`create-app: warning: ${w}`);
console.log(`
Next:
  cd ${rel}
  export API_KEY='<your CI ZeroBias API key>'
  ${framework === 'react' ? 'npm run dev           # http://localhost:3000/' : `npm start            # http://localhost:4200/${name}/`}
  # add a page: node scripts/add-page.mjs ${name} <page-name>   (from the repo root)
`);
