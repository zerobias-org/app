#!/usr/bin/env node
/**
 * app-screenshots — take an app's screenshots for its listing (metadata/screenshots/), from its running dev server, in
 * headless Chrome. No extra packages: it drives Chrome over the DevTools protocol with Node's built-in WebSocket.
 *
 *   node scripts/app-screenshots.mjs <app> [options]
 *
 *   <app>                 the app's name (e.g. acme-floor-tracker) or its folder (package/acme/floor-tracker)
 *   --origin <url>        the dev server (default http://localhost:4200; a Next.js app's is usually http://localhost:3000)
 *   --plan <file>         what to capture, as JSON (below); default: every page in the app's generated nav/, in nav order
 *   --out <dir>           where to write (default: the app's metadata/screenshots/)
 *   --size 1600x1000      the screenshot's size (default 1600x1000, as metadata/README.md asks)
 *   --content <selector>  what to capture: the app's content, without the shell's toolbar and side menu (default
 *                         .zb-shell-content, the Angular shell's mat-sidenav-content, or main.content in a React app)
 *   --timeout <seconds>   the longest to wait for a page to load its data (default 30)
 *   --dest <dir>          where package/ lives (tests)
 *   --json                print the result as JSON (for scripts and AI agents)
 *
 * Start the app first (`npm start` / `npm run dev` in its folder): its dev proxy signs the platform calls with your API
 * key, so the pages load real data without a login.
 *
 * Before each capture it replaces the signed-in user's name, initials and email addresses (read from the dev server's
 * /api/dana/me, signed with API_KEY when the dev server doesn't sign it) with "Demo User" / "DU" / demo@example.com,
 * so no real person is in a screenshot. Still look at every
 * image before committing it: other people's names in the data aren't caught.
 *
 * A plan is a list of shots, each { "name": "plan-3d", "url": "/floor-plans", "steps": [...], "waitFor": "<js>" }:
 *   url       the app route (without the base path) or a full URL
 *   steps     optional clicks and waits, run in order: { "js": "document.querySelector('a.tile').click()",
 *             "waitFor": "!!document.querySelector('canvas')", "waitMs": 2000 }
 *   waitFor   optional: a JS expression to wait for before the capture (after the network is quiet)
 *   content   optional: this shot's --content selector, or false for the whole window
 * Files are named 01-<name>.png, 02-… in plan order.
 *
 * Each screenshot is the content element only. The window is made larger by the shell around it (toolbar, side
 * menu), so the content itself comes out at --size. A shot whose content element isn't there captures the whole
 * window, with a warning.
 *
 * WebGL works (software rendering), so 3D views are captured. Chrome comes from CHROME_PATH, else the usual install
 * locations.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STAND_IN = { name: 'Demo User', initials: 'DU', email: 'demo@example.com' };

function fail(message) {
  console.error(`app-screenshots: ${message}`);
  process.exit(1);
}

/** The pages in an app's generated nav (nav/page/<key>/*.yml), in nav order: { name, url, order }. */
export function navPages(appDir) {
  const pageRoot = path.join(appDir, 'nav/page');
  if (!fs.existsSync(pageRoot)) return [];
  const pages = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith('.yml')) {
        const text = fs.readFileSync(file, 'utf8');
        const field = (key) => (text.match(new RegExp(`^${key}:\\s*(.+)$`, 'm')) ?? [])[1]?.trim().replace(/^["']|["']$/g, '');
        const url = field('url');
        if (url) pages.push({ name: field('name') ?? path.basename(file, '.yml'), url, order: Number(field('page_order') ?? 0) });
      }
    }
  };
  walk(pageRoot);
  // Parents before their children, then by page_order.
  return pages.sort((a, b) => a.url.split('/').length - b.url.split('/').length || a.order - b.order);
}

/** Two-letter initials, as the account menu shows them. */
export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '').slice(0, 2)).toUpperCase();
}

/** A file name for the i-th shot (0-based): 01-products.png. */
export function shotName(i, name) {
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';
  return `${String(i + 1).padStart(2, '0')}-${slug}.png`;
}

/** The text replacements that take the signed-in user out of a page. */
/** The default --content: the Angular shell's content (mat-sidenav-content.zb-shell-content), or a React app's. */
export const DEFAULT_CONTENT = '.zb-shell-content, main.content';

/**
 * The window that makes the content element `target` in size, given the window it was measured in and its rect
 * there: the shell around the content (toolbar, side menu) is added on top. Never smaller than the target.
 */
export function windowForContent(target, window, rect) {
  return {
    width: Math.max(target.width, Math.round(target.width + window.width - rect.width)),
    height: Math.max(target.height, Math.round(target.height + window.height - rect.height)),
  };
}

/** A DevTools screenshot clip for a rect, on whole pixels. */
export function clipFor(rect) {
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  return { x, y, width: Math.round(rect.x + rect.width) - x, height: Math.round(rect.y + rect.height) - y, scale: 1 };
}

/** A page-side expression: the first element matching the selector's rect, or null. */
export function rectScript(selector) {
  return `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; `
    + 'const r = el.getBoundingClientRect(); return r.width && r.height ? { x: r.x, y: r.y, width: r.width, height: r.height } : null; })()';
}

export function userSwaps(user) {
  const swaps = [];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (user?.name) {
    swaps.push([esc(user.name), STAND_IN.name, 'g']);
    const ini = initials(user.name);
    if (ini.length === 2) swaps.push([`\\b${esc(ini)}\\b`, STAND_IN.initials, 'g']);
  }
  for (const email of user?.emails ?? []) {
    const address = typeof email === 'string' ? email : email?.email ?? email?.address;
    if (address) swaps.push([esc(address), STAND_IN.email, 'gi']);
  }
  return swaps;
}

/** The page script that applies the swaps to every text node (and input value), and hides Next.js's dev badge. */
export function anonymizeScript(swaps) {
  return `(() => {
    const swaps = ${JSON.stringify(swaps)}.map(([re, to, flags]) => [new RegExp(re, flags), to]);
    const fix = (s) => swaps.reduce((t, [re, to]) => t.replace(re, to), s);
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = fix(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
    for (const el of document.querySelectorAll('input, textarea')) { const v = fix(el.value); if (v !== el.value) el.value = v; }
    for (const el of document.querySelectorAll('[title], [aria-label]')) {
      for (const a of ['title', 'aria-label']) { const v = el.getAttribute(a); if (v && fix(v) !== v) el.setAttribute(a, fix(v)); }
    }
    document.querySelectorAll('nextjs-portal').forEach((el) => el.remove());
    return true;
  })()`;
}

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((c) => fs.existsSync(c));
}

function findApp(root, app) {
  if (!app) fail('give the app: its name (acme-floor-tracker) or its folder (package/acme/floor-tracker)');
  const direct = path.resolve(root, app);
  if (fs.existsSync(path.join(direct, 'package.json'))) return direct;
  const pkgRoot = path.join(root, 'package');
  const found = [];
  for (const org of fs.existsSync(pkgRoot) ? fs.readdirSync(pkgRoot) : []) {
    const orgDir = path.join(pkgRoot, org);
    if (!fs.statSync(orgDir).isDirectory()) continue;
    for (const name of fs.readdirSync(orgDir)) {
      const dir = path.join(orgDir, name);
      if (!fs.existsSync(path.join(dir, 'package.json'))) continue;
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const urlName = (pkg.zerobias?.nav?.baseHref ?? '').replace(/^\/+|\/+$/g, '') || name;
      if ([urlName, name, `${org}-${name}`, pkg.zerobias?.nav?.key].includes(app)) found.push(dir);
    }
  }
  if (found.length !== 1) fail(found.length ? `"${app}" matches more than one app: give its folder` : `no app "${app}" in package/`);
  return found[0];
}

function parseArgs(argv) {
  const out = { origin: 'http://localhost:4200', size: '1600x1000', timeout: 30, content: DEFAULT_CONTENT };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => (i + 1 < argv.length ? argv[++i] : fail(`${a} needs a value`));
    if (a === '--origin') out.origin = value().replace(/\/+$/, '');
    else if (a === '--plan') out.plan = value();
    else if (a === '--out') out.out = value();
    else if (a === '--size') out.size = value();
    else if (a === '--content') out.content = value();
    else if (a === '--timeout') out.timeout = Number(value());
    else if (a === '--dest') out.dest = value();
    else if (a === '--json') out.json = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('-')) fail(`unknown option ${a}`);
    else positional.push(a);
  }
  [out.app] = positional;
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A small DevTools-protocol client over one page. */
async function openBrowser(width, height) {
  const chrome = chromePath();
  if (!chrome) fail('no Chrome found: set CHROME_PATH to a Chrome or Chromium binary');
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-screenshots-'));
  const proc = spawn(chrome, [
    '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, 'about:blank',
  ], { stdio: 'ignore' });
  let wsUrl;
  for (let i = 0; i < 75 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) { proc.kill(); fail('Chrome did not start'); }
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });
  let seq = 0;
  const pending = new Map();
  const inflight = new Set();
  let lastNetwork = Date.now();
  const problems = [];
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    const p = msg.params ?? {};
    if (msg.method === 'Network.requestWillBeSent') { inflight.add(p.requestId); lastNetwork = Date.now(); }
    if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') { inflight.delete(p.requestId); lastNetwork = Date.now(); }
    if (msg.method === 'Network.responseReceived' && p.response?.status >= 400) problems.push(`HTTP ${p.response.status} ${p.response.url.slice(0, 160)}`);
    if (msg.method === 'Runtime.exceptionThrown') problems.push(`exception: ${(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? '').slice(0, 200)}`);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 60000);
    pending.set(id, (m) => { clearTimeout(timer); (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  /** Wait until no request has been in flight for 1.5 s (the page has its data), up to the timeout. */
  const networkIdle = async (timeoutMs) => {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      if (inflight.size === 0 && Date.now() - lastNetwork > 1500) return true;
      await sleep(250);
    }
    return false;
  };
  const waitFor = async (expr, timeoutMs) => {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      try { if (await evaluate(`!!(${expr})`)) return true; } catch { /* page navigating */ }
      await sleep(400);
    }
    return false;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  // Let Chrome exit before removing its profile (it writes to it while it shuts down); cleanup never fails the run.
  const close = async () => {
    try { ws.close(); } catch { /* closed */ }
    const exited = new Promise((r) => proc.once('exit', r));
    proc.kill();
    await Promise.race([exited, sleep(5000)]);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temp folder */ }
  };
  const resize = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  return { send, evaluate, networkIdle, waitFor, problems, close, resize };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.app) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\*\n?/, '').replace(/^ \* ?/gm, ''));
    process.exit(args.help ? 0 : 1);
  }
  const [width, height] = args.size.split('x').map(Number);
  if (!width || !height) fail('--size is <width>x<height>, e.g. 1600x1000');
  const root = args.dest ? path.resolve(args.dest) : REPO;
  const appDir = findApp(root, args.app);
  const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'));
  const base = (pkg.zerobias?.nav?.baseHref ?? `/${path.basename(appDir)}/`).replace(/\/+$/, '');
  const outDir = path.resolve(args.out ?? path.join(appDir, 'metadata/screenshots'));

  const plan = args.plan
    ? JSON.parse(fs.readFileSync(path.resolve(args.plan), 'utf8'))
    : navPages(appDir).map((p) => ({ name: p.name, url: p.url }));
  if (!plan.length) fail('nothing to capture: the app has no nav/ pages (run `npm run gen:nav`) and no --plan was given');

  // The dev server serves the app under its base path (Angular) or at the root (Next.js dev): find out which.
  const probe = async (p) => { try { return (await fetch(`${args.origin}${p}`, { redirect: 'manual' })).status < 400; } catch { return false; } };
  if (!(await probe('/')) && !(await probe(`${base}/`))) fail(`nothing answers at ${args.origin}: start the app's dev server first`);
  const servesBase = await probe(`${base}/`);
  const toUrl = (u) => {
    if (/^https?:\/\//.test(u)) return u;
    let route = u.startsWith(base) ? u.slice(base.length) : u;
    if (!route.startsWith('/')) route = `/${route}`;
    return `${args.origin}${servesBase ? base : ''}${route}`;
  };

  const warnings = [];
  let user = null;
  // An Angular app's dev proxy signs /api itself; a Next.js app's client signs each call in the page, so ask again with
  // the API_KEY local dev uses.
  for (const headers of [{}, ...(process.env.API_KEY ? [{ Authorization: `APIKey ${process.env.API_KEY}` }] : [])]) {
    try {
      const r = await fetch(`${args.origin}/api/dana/me`, { headers });
      if (r.ok) { user = await r.json(); break; }
    } catch { /* handled below */ }
  }
  if (!user?.name) warnings.push('couldn\'t read the signed-in user from /api/dana/me, so names aren\'t replaced: check every image');
  const script = anonymizeScript(userSwaps(user));

  fs.mkdirSync(outDir, { recursive: true });
  const browser = await openBrowser(width, height);
  // The window, grown on the first shot by the shell around the content and kept for the rest.
  let windowSize = { width, height };
  const files = [];
  try {
    for (const [i, shot] of plan.entries()) {
      const url = toUrl(shot.url);
      const before = browser.problems.length;
      await browser.send('Page.navigate', { url });
      await sleep(1000);
      await browser.networkIdle(args.timeout * 1000);
      for (const step of shot.steps ?? []) {
        await browser.evaluate(typeof step === 'string' ? step : step.js);
        await sleep(step.waitMs ?? 1000);
        if (step.waitFor) await browser.waitFor(step.waitFor, args.timeout * 1000);
        await browser.networkIdle(args.timeout * 1000);
      }
      if (shot.waitFor && !(await browser.waitFor(shot.waitFor, args.timeout * 1000))) {
        warnings.push(`${shot.name}: waitFor didn't come true within ${args.timeout}s`);
      }
      await sleep(shot.waitMs ?? 1000);
      await browser.evaluate(script);

      // Just the content: grow the window by the shell around it so the content is --size, then clip to it.
      const selector = shot.content === false ? null : (shot.content ?? args.content);
      let clip;
      if (selector) {
        let rect = await browser.evaluate(rectScript(selector));
        if (rect && (Math.round(rect.width) !== width || Math.round(rect.height) !== height)) {
          windowSize = windowForContent({ width, height }, windowSize, rect);
          await browser.resize(windowSize.width, windowSize.height);
          await sleep(750);
          await browser.networkIdle(args.timeout * 1000);
          rect = await browser.evaluate(rectScript(selector));
        }
        if (rect) clip = clipFor(rect);
        else warnings.push(`${shot.name}: no ${selector} on the page, so this is the whole window`);
      }
      const { data } = await browser.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
      const file = path.join(outDir, shotName(i, shot.name ?? `shot-${i + 1}`));
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      files.push(path.relative(process.cwd(), file));
      for (const p of browser.problems.slice(before)) warnings.push(`${shot.name}: ${p}`);
    }
  } finally {
    await browser.close();
  }

  const result = { app: path.relative(root, appDir), origin: args.origin, anonymized: !!user?.name, files, warnings };
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`app-screenshots: ${files.length} screenshot(s) of ${result.app}${user?.name ? ' (signed-in user replaced)' : ''}`);
    for (const f of files) console.log(`  ${f}`);
    for (const w of warnings) console.warn(`app-screenshots: warning: ${w}`);
    console.log('Look at every image before committing it.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => fail(e.message));
}
