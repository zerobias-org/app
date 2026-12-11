/**
 * Tests for make-icon. Run: node --test scripts/make-icon.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { arcPoints, colorDistance, glyphBox, renderIcons } from './make-icon.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const run = (script, args) => {
  const r = spawnSync(process.execPath, [path.join(here, script), ...args], { encoding: 'utf8', stdin: 'ignore' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zb-make-icon-'));
const create = (dest, app = 'floor-tracker', accent = '#12b3a8') =>
  run('create-app.mjs', ['--org', 'acme', '--app', app, '--dest', dest, '--yes', '--no-install', '--json', '--accent', accent]);
const glyphFile = (dir, name = 'room-3d.svg') => path.join(here, 'icon-glyphs', name);

test('glyphBox: lines, shapes and paths, stroke included', () => {
  assert.deepEqual(glyphBox('<line x1="10" y1="20" x2="30" y2="40"/>').map((n) => +n.toFixed(3)), [9.125, 19.125, 30.875, 40.875]);
  assert.deepEqual(glyphBox('<circle cx="20" cy="20" r="5"/><rect x="30" y="10" width="4" height="4"/>').map((n) => +n.toFixed(3)),
    [14.125, 9.125, 34.875, 25.875]);
  assert.deepEqual(glyphBox('<path d="M10,10h10v10h-10z"/>').map((n) => +n.toFixed(3)), [9.125, 9.125, 20.875, 20.875]);
});

test('arcPoints follows the arc, not a box around it', () => {
  // A quarter circle of radius 10 from (10,0) to (0,10) around the origin reaches no further than its radius.
  const pts = arcPoints(10, 0, 10, 10, 0, 0, 1, 0, 10);
  for (const [x, y] of pts) assert.ok(Math.hypot(x, y) < 10.001 && x > -0.001 && y > -0.001);
  assert.ok(pts.some(([x, y]) => Math.abs(x - 7.071) < 0.2 && Math.abs(y - 7.071) < 0.2));
});

test('renderIcons: the tile in the accent, the white glyph cropped to it, the badge only for an example', () => {
  const glyph = '<line x1="10" y1="20" x2="30" y2="40"/>';
  const plain = renderIcons(glyph, '#123456');
  assert.match(plain.color, /viewBox="0 0 53\.58 53\.58"/);
  assert.match(plain.color, /\.zb-glyph\{fill:none;stroke:#123456;/);
  assert.equal(plain.viewBox, '9.13 19.13 21.75 21.75');
  assert.doesNotMatch(plain.color, /<circle/);
  const example = renderIcons(glyph, '#123456', { example: true });
  assert.match(example.color, /<circle cx="42.2" cy="11.4" r="7.1" fill="#123456"/);
  assert.match(example.white, /stroke="#fff"/);
});

test('colorDistance', () => {
  assert.equal(colorDistance('#000000', '#000000'), 0);
  assert.ok(colorDistance('#000000', '#ffffff') > 441);
});

test('make-icon writes both icons where package.json says and sets the accent', () => {
  const dest = tmp();
  assert.equal(create(dest).code, 0);
  const app = path.join(dest, 'package/acme/floor-tracker');
  const r = run('make-icon.mjs', ['acme-floor-tracker', '--glyph', glyphFile(dest), '--accent', '#ff8a65', '--dest', dest, '--json']);
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.equal(out.accent, '#ff8a65');
  assert.equal(out.accentChanged, true);
  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  assert.equal(pkg.zerobias.nav.tileForegroundColor, '#ff8a65');
  const color = fs.readFileSync(path.join(app, pkg.zerobias.nav.icons.color), 'utf8');
  const white = fs.readFileSync(path.join(app, pkg.zerobias.nav.icons.white), 'utf8');
  assert.match(color, /stroke:#ff8a65/);
  assert.match(white, /viewBox="11\.71 12\.42 30\.17 28\.75"/);
});

test('make-icon refuses the template grey and an accent another app has, unless --force', () => {
  const dest = tmp();
  assert.equal(create(dest).code, 0);
  assert.equal(create(dest, 'room-planner', '#7a5cff').code, 0);
  const glyph = glyphFile(dest);
  const grey = run('make-icon.mjs', ['acme-floor-tracker', '--glyph', glyph, '--accent', '#90a4ae', '--dest', dest]);
  assert.notEqual(grey.code, 0);
  assert.match(grey.err, /template's default grey/);

  assert.equal(run('make-icon.mjs', ['acme-room-planner', '--glyph', glyph, '--accent', '#ff8a65', '--dest', dest]).code, 0);
  const taken = run('make-icon.mjs', ['acme-floor-tracker', '--glyph', glyph, '--accent', '#ff8b66', '--dest', dest]);
  assert.notEqual(taken.code, 0);
  assert.match(taken.err, /acme\/room-planner's #ff8a65/);
  assert.equal(run('make-icon.mjs', ['acme-floor-tracker', '--glyph', glyph, '--accent', '#ff8b66', '--dest', dest, '--force']).code, 0);
});

test('make-icon refuses elements it can\'t read', () => {
  const dest = tmp();
  assert.equal(create(dest).code, 0);
  const bad = path.join(dest, 'bad.svg');
  fs.writeFileSync(bad, '<text x="10" y="10">A</text>');
  const r = run('make-icon.mjs', ['acme-floor-tracker', '--glyph', bad, '--accent', '#ff8a65', '--dest', dest]);
  assert.notEqual(r.code, 0);
  assert.match(r.err, /<text> isn't supported/);
});
