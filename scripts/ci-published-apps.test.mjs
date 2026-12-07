/**
 * Tests for ci-published-apps. Run: node --test scripts/ci-published-apps.test.mjs
 *
 * Each test builds its own git repository in a temp folder: the branch before a push, then the pushed commit on top.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ci-published-apps.mjs');
const GRADLE = 'plugins { id("zb.content") }\n';
const manifest = (baseHref) => `${JSON.stringify(baseHref ? { zerobias: { nav: { baseHref } } } : {})}\n`;

/** A temp repository on branch `dev` holding [files] in one commit. `commit` adds one and returns the commit before it. */
function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-published-apps-'));
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const commit = (changes, message) => {
    const before = fs.existsSync(path.join(dir, '.git')) ? spawnSync('git', ['rev-parse', '-q', '--verify', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim() : '';
    for (const [file, content] of Object.entries(changes)) {
      const target = path.join(dir, file);
      if (content === null) {
        fs.rmSync(target, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
      }
    }
    git('add', '-A');
    git('commit', '-q', '-m', message);
    return before;
  };
  git('init', '-q', '-b', 'dev');
  commit(files, 'base');
  return { dir, git, commit };
}

/** Runs the script and returns its lines as [app-name, app-path, url-name]. */
function published(dir, ...args) {
  const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
  return { code: r.status, err: r.stderr, apps: r.stdout.split('\n').filter(Boolean).map((line) => line.split('\t')) };
}

const BASE = {
  'package/acme/floor-tracker/build.gradle.kts': GRADLE,
  'package/acme/floor-tracker/package.json': manifest('/acme-floor-tracker/'),
  'package/acme/floor-tracker/src/main.ts': '\n',
  'package/zerobias/physical-viewer/build.gradle.kts': GRADLE,
  'package/zerobias/physical-viewer/package.json': manifest(),
  'package/zerobias/physical-viewer/src/main.ts': '\n',
  'package/zerobias/example-angular/package.json': manifest(),
  'package/zerobias/example-angular/src/main.ts': '\n',
};

test('a push lists the app packages it changed, and never an app that is not a package', () => {
  const { dir, commit } = repo(BASE);
  const before = commit({
    'package/zerobias/physical-viewer/src/main.ts': 'changed\n',
    'package/zerobias/example-angular/src/main.ts': 'changed\n',
  }, 'change a package and an example');
  const r = published(dir, '--branch', 'dev', '--before', before);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.apps, [['physical-viewer', 'package/zerobias', 'physical-viewer']]);
  assert.match(r.err, /zerobias\/physical-viewer to deploy on dev/);
});

test('a push that changed only apps that are not packages lists nothing', () => {
  const { dir, commit } = repo(BASE);
  const before = commit({ 'package/zerobias/example-angular/src/main.ts': 'changed\n', 'README.md': 'changed\n' }, 'change an example');
  const r = published(dir, '--branch', 'dev', '--before', before);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.apps, []);
  assert.match(r.err, /no app package to deploy on dev/);
});

test('every changed package is listed, each with the URL path it declares, else its folder', () => {
  const { dir, commit } = repo(BASE);
  const before = commit({
    'package/acme/floor-tracker/src/main.ts': 'changed\n',
    'package/zerobias/physical-viewer/src/main.ts': 'changed\n',
  }, 'change two packages');
  assert.deepEqual(published(dir, '--branch', 'dev', '--before', before).apps, [
    ['floor-tracker', 'package/acme', 'acme-floor-tracker'],
    ['physical-viewer', 'package/zerobias', 'physical-viewer'],
  ]);
});

test('an app whose package.json cannot be read is served under its folder', () => {
  const { dir, commit } = repo(BASE);
  const before = commit({ 'package/acme/floor-tracker/package.json': 'not json' }, 'break the manifest');
  assert.deepEqual(published(dir, '--branch', 'dev', '--before', before).apps, [['floor-tracker', 'package/acme', 'floor-tracker']]);
});

test('an app that becomes a package in the push is listed, and one the push deletes is not', () => {
  const { dir, commit } = repo(BASE);
  const before = commit({
    'package/zerobias/example-angular/build.gradle.kts': GRADLE,
    'package/acme/floor-tracker': null,
  }, 'one in, one out');
  assert.deepEqual(published(dir, '--branch', 'dev', '--before', before).apps, [['example-angular', 'package/zerobias', 'example-angular']]);
});

test('without a commit to compare with, a branch is compared with origin/main, and main lists nothing', () => {
  const { dir, git, commit } = repo(BASE);
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  commit({ 'package/zerobias/physical-viewer/src/main.ts': 'changed\n' }, 'change a package');
  const expected = [['physical-viewer', 'package/zerobias', 'physical-viewer']];
  for (const before of [[], ['--before', ''], ['--before', '0'.repeat(40)], ['--before', 'f'.repeat(40)]]) {
    assert.deepEqual(published(dir, '--branch', 'dev', ...before).apps, expected, JSON.stringify(before));
    const onMain = published(dir, '--branch', 'main', ...before);
    assert.equal(onMain.code, 0, onMain.err);
    assert.deepEqual(onMain.apps, [], JSON.stringify(before));
  }
});

test('a run started by hand for one app lists that app, whatever changed', () => {
  const { dir, commit } = repo(BASE);
  const before = commit({ 'package/zerobias/physical-viewer/src/main.ts': 'changed\n' }, 'change another package');
  assert.deepEqual(published(dir, '--branch', 'dev', '--before', before, '--app', 'acme/floor-tracker').apps,
    [['floor-tracker', 'package/acme', 'acme-floor-tracker']]);
  assert.deepEqual(published(dir, '--branch', 'dev', '--before', before, '--app', '').apps,
    [['physical-viewer', 'package/zerobias', 'physical-viewer']]);
});

test('an app that is not a package cannot be asked for', () => {
  const { dir } = repo(BASE);
  const r = published(dir, '--branch', 'dev', '--app', 'zerobias/example-angular');
  assert.equal(r.code, 1);
  assert.match(r.err, /zerobias\/example-angular is not an app package: package\/zerobias\/example-angular\/build\.gradle\.kts is missing/);
  assert.deepEqual(r.apps, []);
});

test('a URL path that deploy.yml would refuse stops the run and names the app', () => {
  const { dir, commit } = repo(BASE);
  const before = commit({ 'package/acme/floor-tracker/package.json': manifest('/acme/floor tracker/') }, 'a path of two segments');
  const r = published(dir, '--branch', 'dev', '--before', before);
  assert.equal(r.code, 1);
  assert.match(r.err, /acme\/floor-tracker: its URL path "acme\/floor tracker" is not one path segment/);
});

test('the branch is required', () => {
  const r = spawnSync(process.execPath, [script, '--before', 'abc'], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--branch is required/);
  const unknown = spawnSync(process.execPath, [script, '--branch', 'dev', '--nope', 'x'], { encoding: 'utf8' });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /usage: node scripts\/ci-published-apps\.mjs/);
});
