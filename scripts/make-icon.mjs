#!/usr/bin/env node
/**
 * make-icon — draw an app's tile icons in the platform's style from a glyph, and write them where the app's
 * package.json `zerobias.nav.icons` says (the files the portal nav and the app's own toolbar show).
 *
 *   node scripts/make-icon.mjs <app> --glyph <file> [options]
 *
 *   <app>                 the app's name (e.g. acme-floor-tracker) or its folder (package/acme/floor-tracker)
 *   --glyph <file>        the drawing: SVG elements (no <svg> wrapper) on the tile's 53.58 × 53.58 grid, kept inside
 *                         the safe area, about x/y 9 to 44.5. Plain shapes only (line, polyline, polygon, rect, circle,
 *                         ellipse, path): the script strokes them in the accent, 1.75 wide, with round caps and joins,
 *                         and no fill. See scripts/icon-glyphs/ for examples.
 *   --accent <#rrggbb>    the app's colour (sets zerobias.nav.tileForegroundColor); default: the one package.json has.
 *                         It must differ from every other app's and the platform's, and from the template's grey
 *   --example             add the flask badge that marks an example app
 *   --force               write even when the accent clashes
 *   --dest <dir>          where package/ lives (tests)
 *   --json                print the result as JSON (for scripts and AI agents)
 *
 * Writes:
 *   color  the tile: a #233747 square with rounded corners, an accent ring, the glyph in the accent
 *   white  the glyph alone in white, its viewBox cropped to the drawing (the portal nav shows it on a dark tile)
 * Then run `npm run gen:nav` in the app if you changed the accent.
 *
 * Draw a generic shape that says what the app does (a chart, a room, a message): never another product's logo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The tile's size and look, as the platform's own app icons have them. */
export const TILE = 53.58;
export const TILE_COLOR = '#233747';
export const STROKE = 1.75;
const RING = 'M44.84,3a5.75,5.75,0,0,1,5.74,5.74v36.1a5.74,5.74,0,0,1-5.74,5.74H8.74A5.75,5.75,0,0,1,3,44.84V8.74A5.75,5.75,0,0,1,8.74,3h36.1m0-3H8.74A8.74,8.74,0,0,0,0,8.74v36.1a8.74,8.74,0,0,0,8.74,8.74h36.1a8.74,8.74,0,0,0,8.74-8.74V8.74A8.74,8.74,0,0,0,44.84,0Z';
/** The accents the platform's own apps use, and the template's grey that every new app starts with. */
export const PLATFORM_ACCENTS = ['#00aff0', '#3ee539', '#9beace', '#ef16bb', '#eef24c', '#f23d3d'];
export const TEMPLATE_ACCENT = '#90a4ae';
/** The example badge: an accent disc in the top-right corner with a flask in the tile colour. */
const FLASK = 'M40.6,6.7v3.1l-2.7,4.3a0.8,0.8,0,0,0,0.7,1.2h7.2a0.8,0.8,0,0,0,0.7-1.2l-2.7-4.3V6.7M39.8,6.7h4.8M39.1,12.4h6.2';
const BADGE = { cx: 42.2, cy: 11.4, r: 7.1 };

function fail(message) {
  console.error(`make-icon: ${message}`);
  process.exit(1);
}

/** The numbers in an attribute value or a path's data, in order. */
const numbers = (s) => (String(s).match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? []).map(Number);

/**
 * Points along an SVG elliptical arc (the SVG spec's endpoint-to-centre conversion), enough of them that their box is
 * the arc's.
 */
export function arcPoints(x1, y1, rxIn, ryIn, rotDeg, large, sweep, x2, y2) {
  let rx = Math.abs(rxIn), ry = Math.abs(ryIn);
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [[x1, y1], [x2, y2]];
  const phi = (rotDeg * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = (coef * rx * yp) / ry, cyp = (-coef * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const out = [];
  for (let k = 0; k <= 48; k++) {
    const t = t1 + (dt * k) / 48;
    out.push([cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]);
  }
  return out;
}

/** The points a path passes through or is pulled toward (a curve's control points): its bounds lie within theirs. */
export function pathPoints(d) {
  const tokens = String(d).match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const pts = [];
  let x = 0, y = 0, sx = 0, sy = 0, cmd = '', i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'Z') { x = sx; y = sy; pts.push([x, y]); continue; }
    if (C === 'M' || C === 'L' || C === 'T') {
      x = ox + num(); y = oy + num(); pts.push([x, y]);
      if (C === 'M') { sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
    } else if (C === 'H') { x = ox + num(); pts.push([x, y]); }
    else if (C === 'V') { y = oy + num(); pts.push([x, y]); }
    else if (C === 'C') {
      for (let k = 0; k < 3; k++) { const px = ox + num(), py = oy + num(); pts.push([px, py]); if (k === 2) { x = px; y = py; } }
    } else if (C === 'S' || C === 'Q') {
      for (let k = 0; k < 2; k++) { const px = ox + num(), py = oy + num(); pts.push([px, py]); if (k === 1) { x = px; y = py; } }
    } else if (C === 'A') {
      const rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
      const ex = ox + num(), ey = oy + num();
      pts.push(...arcPoints(x, y, rx, ry, rot, large, sweep, ex, ey));
      x = ex; y = ey;
    } else {
      fail(`path command "${cmd}" isn't supported`);
    }
  }
  return pts;
}

/** The glyph's bounding box [minX, minY, maxX, maxY], strokes included. */
export function glyphBox(glyph) {
  const pts = [];
  const attr = (el, name) => (el.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`)) ?? [])[1];
  for (const [el, tag] of glyph.matchAll(/<\s*([a-z]+)\b[^>]*>/gi)) {
    const t = tag.toLowerCase();
    if (t === 'line') pts.push([+attr(el, 'x1'), +attr(el, 'y1')], [+attr(el, 'x2'), +attr(el, 'y2')]);
    else if (t === 'polyline' || t === 'polygon') {
      const n = numbers(attr(el, 'points'));
      for (let k = 0; k + 1 < n.length; k += 2) pts.push([n[k], n[k + 1]]);
    } else if (t === 'rect') {
      const x = +(attr(el, 'x') ?? 0), y = +(attr(el, 'y') ?? 0);
      pts.push([x, y], [x + +attr(el, 'width'), y + +attr(el, 'height')]);
    } else if (t === 'circle' || t === 'ellipse') {
      const cx = +attr(el, 'cx'), cy = +attr(el, 'cy');
      const rx = +(attr(el, t === 'circle' ? 'r' : 'rx')), ry = +(attr(el, t === 'circle' ? 'r' : 'ry'));
      pts.push([cx - rx, cy - ry], [cx + rx, cy + ry]);
    } else if (t === 'path') pts.push(...pathPoints(attr(el, 'd')));
    else if (t !== 'g') fail(`<${t}> isn't supported in a glyph: use line, polyline, polygon, rect, circle, ellipse or path`);
  }
  if (!pts.length || pts.some(([px, py]) => !Number.isFinite(px) || !Number.isFinite(py))) fail('the glyph has no shapes the script can read');
  const half = STROKE / 2;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half];
}

const round = (n) => Math.round(n * 100) / 100;

/** The two icons' SVG for a glyph, an accent and (for an example app) the flask badge. */
export function renderIcons(glyph, accent, { example = false } = {}) {
  const shapes = glyph.trim();
  const badgeColor = example
    ? `<circle cx="${BADGE.cx}" cy="${BADGE.cy}" r="${BADGE.r}" fill="${accent}" stroke="${TILE_COLOR}" stroke-width="1.5"/>`
      + `<path d="${FLASK}" fill="none" stroke="${TILE_COLOR}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.3"/>`
    : '';
  const badgeWhite = example
    ? `<circle cx="${BADGE.cx}" cy="${BADGE.cy}" r="6.6" fill="none" stroke="#fff" stroke-width="1.5"/>`
      + `<path d="${FLASK}" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.3"/>`
    : '';
  const color = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TILE} ${TILE}"><defs><style>.zb-tile{fill:${TILE_COLOR};}`
    + `.zb-ring{fill:${accent};}.zb-glyph{fill:none;stroke:${accent};stroke-linecap:round;stroke-linejoin:round;stroke-width:${STROKE}px;}`
    + `</style></defs><rect class="zb-tile" x="1.5" y="1.5" width="50.58" height="50.58" rx="7.24"/><path class="zb-ring" d="${RING}"/>`
    + `<g class="zb-glyph">${shapes}</g>${badgeColor}</svg>\n`;
  let [x1, y1, x2, y2] = glyphBox(glyph);
  if (example) { x2 = Math.max(x2, BADGE.cx + BADGE.r + 0.75); y1 = Math.min(y1, BADGE.cy - BADGE.r - 0.75); }
  const viewBox = [x1, y1, x2 - x1, y2 - y1].map(round).join(' ');
  const white = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><defs><style>.zb-glyph{fill:none;stroke:#fff;`
    + `stroke-linecap:round;stroke-linejoin:round;stroke-width:${STROKE}px;}</style></defs><g class="zb-glyph">${shapes}</g>${badgeWhite}</svg>\n`;
  return { color, white, viewBox };
}

/** How far apart two #rrggbb colours are (0 the same, 441 black to white). */
export function colorDistance(a, b) {
  const rgb = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
  const [p, q] = [rgb(a), rgb(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** The other apps' accents in package/, by app folder. */
function otherAccents(root, appDir) {
  const out = [];
  const pkgRoot = path.join(root, 'package');
  if (!fs.existsSync(pkgRoot)) return out;
  for (const org of fs.readdirSync(pkgRoot)) {
    const orgDir = path.join(pkgRoot, org);
    if (!fs.statSync(orgDir).isDirectory()) continue;
    for (const app of fs.readdirSync(orgDir)) {
      const dir = path.join(orgDir, app);
      if (path.resolve(dir) === path.resolve(appDir)) continue;
      try {
        const accent = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).zerobias?.nav?.tileForegroundColor;
        if (accent) out.push({ app: `${org}/${app}`, accent: accent.toLowerCase() });
      } catch { /* not an app */ }
    }
  }
  return out;
}

function findApp(root, app) {
  if (!app) fail('give the app: its name (acme-floor-tracker) or its folder (package/acme/floor-tracker)');
  const direct = path.resolve(root, app);
  if (fs.existsSync(path.join(direct, 'package.json'))) return direct;
  const pkgRoot = path.join(root, 'package');
  const found = [];
  for (const org of fs.existsSync(pkgRoot) ? fs.readdirSync(pkgRoot) : []) {
    for (const name of fs.existsSync(path.join(pkgRoot, org)) && fs.statSync(path.join(pkgRoot, org)).isDirectory()
      ? fs.readdirSync(path.join(pkgRoot, org)) : []) {
      const dir = path.join(pkgRoot, org, name);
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
  const out = { example: false, force: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => (i + 1 < argv.length ? argv[++i] : fail(`${a} needs a value`));
    if (a === '--glyph') out.glyph = value();
    else if (a === '--accent') out.accent = value().toLowerCase();
    else if (a === '--example') out.example = true;
    else if (a === '--force') out.force = true;
    else if (a === '--dest') out.dest = value();
    else if (a === '--json') out.json = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('-')) fail(`unknown option ${a}`);
    else positional.push(a);
  }
  [out.app] = positional;
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.app) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\*\n?/, '').replace(/^ \* ?/gm, ''));
    process.exit(args.help ? 0 : 1);
  }
  if (!args.glyph) fail('--glyph <file> is required: SVG elements on the 53.58 grid (see scripts/icon-glyphs/)');
  const root = args.dest ? path.resolve(args.dest) : REPO;
  const appDir = findApp(root, args.app);
  const pkgFile = path.join(appDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  const nav = pkg.zerobias?.nav;
  if (!nav?.icons?.color || !nav?.icons?.white) {
    fail('package.json has no zerobias.nav.icons.color / .white: the app must be a platform app package first (create-app makes one)');
  }
  const accent = args.accent ?? nav.tileForegroundColor?.toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(accent ?? '')) fail(`the accent must be a #rrggbb colour (got ${accent ?? 'none'})`);

  const warnings = [];
  const clashes = [];
  if (accent === TEMPLATE_ACCENT) clashes.push('the template\'s default grey, which every new app starts with');
  for (const p of PLATFORM_ACCENTS) if (colorDistance(accent, p) < 40) clashes.push(`the platform's ${p}`);
  for (const o of otherAccents(root, appDir)) if (colorDistance(accent, o.accent) < 40) clashes.push(`${o.app}'s ${o.accent}`);
  if (clashes.length) {
    const message = `the accent ${accent} is too close to ${clashes.join(', ')}; pick another (--force writes it anyway)`;
    if (!args.force) fail(message);
    warnings.push(message);
  }

  const glyphPath = path.resolve(args.glyph);
  if (!fs.existsSync(glyphPath)) fail(`${args.glyph} not found`);
  const glyph = fs.readFileSync(glyphPath, 'utf8').replace(/<\?xml[^>]*>|<!--[\s\S]*?-->|<\/?svg[^>]*>/g, '').trim();
  const [x1, y1, x2, y2] = glyphBox(glyph);
  if (x1 < 7 || y1 < 7 || x2 > TILE - 7 || y2 > TILE - 7) {
    warnings.push(`the glyph reaches ${[x1, y1, x2, y2].map(round).join(', ')}: keep it inside about 9 to 44.5 so it clears the ring`);
  }
  const { color, white, viewBox } = renderIcons(glyph, accent, { example: args.example });
  const colorFile = path.join(appDir, nav.icons.color);
  const whiteFile = path.join(appDir, nav.icons.white);
  for (const [file, svg] of [[colorFile, color], [whiteFile, white]]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, svg);
  }
  let accentChanged = false;
  if (nav.tileForegroundColor?.toLowerCase() !== accent) {
    nav.tileForegroundColor = accent;
    fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
    accentChanged = true;
    warnings.push('the accent changed: run `npm run gen:nav` in the app so the nav carries it');
  }
  const rel = (f) => path.relative(process.cwd(), f);
  const result = { app: path.relative(root, appDir), accent, example: args.example, whiteViewBox: viewBox,
    files: [rel(colorFile), rel(whiteFile)], accentChanged, warnings };
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`make-icon: wrote ${result.app}'s icons in ${accent}${args.example ? ' with the example badge' : ''}`);
    for (const f of result.files) console.log(`  ${f}`);
    for (const w of warnings) console.warn(`make-icon: warning: ${w}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
