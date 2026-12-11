/**
 * Tests for app-screenshots' helpers (the capture itself needs Chrome and a running app). Run:
 * node --test scripts/app-screenshots.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { anonymizeScript, initials, navPages, shotName, userSwaps } from './app-screenshots.mjs';

const page = (name, url, order) => `# GENERATED\nid: x\npage_order: ${order}\nname: ${name}\nurl: ${url}\ntype: frame\n`;

test('navPages reads the generated nav pages, parents first, then in nav order', () => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-shots-'));
  const dir = path.join(app, 'nav/page/acme_demo');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'acme_demo_reports.yml'), page('Reports', '/acme-demo/reports', 2));
  fs.writeFileSync(path.join(dir, 'acme_demo_overview.yml'), page('Overview', '/acme-demo/overview', 1));
  fs.writeFileSync(path.join(dir, 'acme_demo_reports_archived.yml'), page('Archived', '/acme-demo/reports/archived', 1));
  assert.deepEqual(navPages(app).map((p) => p.url), ['/acme-demo/overview', '/acme-demo/reports', '/acme-demo/reports/archived']);
  assert.deepEqual(navPages(path.join(app, 'nope')), []);
});

test('initials and shot names', () => {
  assert.equal(initials('Ada Byron Lovelace'), 'AL');
  assert.equal(initials('cher'), 'CH');
  assert.equal(shotName(0, 'Floor plans'), '01-floor-plans.png');
  assert.equal(shotName(11, 'Plan · 3D'), '12-plan-3d.png');
});

test('userSwaps replaces the name, its initials and every email, case-insensitively for emails', () => {
  const swaps = userSwaps({ name: 'Ada Lovelace', emails: ['Ada@Example.org', { email: 'ada.l@corp.io' }] });
  const apply = (s) => swaps.reduce((t, [re, to, flags]) => t.replace(new RegExp(re, flags), to), s);
  assert.equal(apply('Ada Lovelace (AL) ada@example.org, ada.l@corp.io'), 'Demo User (DU) demo@example.com, demo@example.com');
  assert.equal(apply('ALPHA stays'), 'ALPHA stays', 'initials only as a word');
  assert.deepEqual(userSwaps(null), []);
});

test('anonymizeScript is a self-contained expression', () => {
  const script = anonymizeScript(userSwaps({ name: 'Ada Lovelace', emails: [] }));
  // Parsing only (new Function doesn't run it), so the page-side code needs no browser here.
  assert.doesNotThrow(() => new Function(`return ${script}`));
  assert.match(script, /nextjs-portal/);
});
