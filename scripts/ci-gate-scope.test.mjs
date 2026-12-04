/**
 * Tests for ci-gate-scope. Run: node --test scripts/ci-gate-scope.test.mjs
 *
 * Each test builds its own git repository in a temp folder: a base branch, then a pull request's commit on top.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ci-gate-scope.mjs');

/** A temp repository whose base branch `dev` holds [files], with HEAD on a branch cut from it. */
function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-gate-scope-'));
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  };
  const write = (changes) => {
    for (const [file, content] of Object.entries(changes)) {
      const target = path.join(dir, file);
      if (content === null) {
        fs.rmSync(target, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
      }
    }
  };
  const commit = (changes, message) => {
    write(changes);
    git('add', '-A');
    git('commit', '-q', '-m', message);
  };
  git('init', '-q', '-b', 'dev');
  commit(files, 'base');
  git('checkout', '-q', '-b', 'feature');
  return { dir, commit };
}

/** Runs the script against the base branch and returns its two outputs. */
function scope(dir) {
  const r = spawnSync(process.execPath, [script, 'dev'], { cwd: dir, encoding: 'utf8' });
  const outputs = Object.fromEntries(r.stdout.split('\n').filter(Boolean).map((line) => {
    const at = line.indexOf('=');
    return [line.slice(0, at), line.slice(at + 1)];
  }));
  return { code: r.status, err: r.stderr, ...outputs };
}

/** Whether the shared workflow would leave [file] alone: it tests each path with bash's `[[ $f =~ $IGNORE ]]`. */
const ignored = (pattern, file) => spawnSync('bash', ['-c', '[[ $1 =~ $2 ]]', 'bash', file, pattern]).status === 0;

const BASE = {
  'package/acme/tracker/build.gradle.kts': 'plugins { id("zb.content") }\n',
  'package/acme/tracker/package.json': '{}\n',
  'package/acme/tracker/src/main.ts': '\n',
  'package/acme/legacy/package.json': '{}\n',
  'package/acme/legacy/src/main.ts': '\n',
  'package/README.md': '\n',
};

test('a pull request that changes an app package is gated, and the other apps are left to the pattern', () => {
  const { dir, commit } = repo(BASE);
  commit({ 'package/acme/tracker/src/main.ts': 'changed\n', 'package/acme/legacy/src/main.ts': 'changed\n' }, 'change both');
  const r = scope(dir);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.gated, 'true');
  assert.match(r.err, /app packages changed since dev: acme\/tracker/);

  for (const file of ['package/acme/legacy/src/main.ts', 'package/acme/legacy/package.json', 'package/README.md', 'package/acme/NOTES.md']) {
    assert.ok(ignored(r['not-packages'], file), file);
  }
  for (const file of ['package/acme/tracker/src/main.ts', 'package/acme/tracker/build.gradle.kts', 'package/acme/tracker/gate-stamp.json']) {
    assert.ok(!ignored(r['not-packages'], file), file);
  }
});

test('a pull request that changes only apps that are not packages is not gated', () => {
  const { dir, commit } = repo(BASE);
  commit({ 'package/acme/legacy/src/main.ts': 'changed\n', 'package/README.md': 'changed\n', 'README.md': 'changed\n' }, 'change the legacy app');
  const r = scope(dir);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.gated, 'false');
  assert.match(r.err, /app packages changed since dev: none/);
});

test('an app that becomes a package in the pull request is gated', () => {
  const { dir, commit } = repo(BASE);
  commit({ 'package/acme/legacy/build.gradle.kts': 'plugins { id("zb.content") }\n' }, 'make it a package');
  const r = scope(dir);
  assert.equal(r.gated, 'true');
  assert.ok(!ignored(r['not-packages'], 'package/acme/legacy/src/main.ts'));
});

test('a package the pull request deletes is not gated: nothing of it is left to gate', () => {
  const { dir, commit } = repo(BASE);
  commit({ 'package/acme/tracker': null }, 'delete the package');
  const r = scope(dir);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.gated, 'false');
});

test('only the commits of the pull request count, not what the base branch gained since', () => {
  const { dir, commit } = repo(BASE);
  commit({ 'package/acme/legacy/src/main.ts': 'changed\n' }, 'change the legacy app');
  const git = (...args) => assert.equal(spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: dir }).status, 0);
  git('checkout', '-q', 'dev');
  fs.writeFileSync(path.join(dir, 'package/acme/tracker/src/main.ts'), 'changed on dev\n');
  git('commit', '-q', '-am', 'dev moves on');
  git('checkout', '-q', 'feature');
  assert.equal(scope(dir).gated, 'false');
});

test('the pattern tells apart folders whose names start alike, and reads a dot as a dot', () => {
  const { dir } = repo({
    'package/zerobias/example-angular/package.json': '{}\n',
    'package/zerobias/example-angular-v2/build.gradle.kts': '\n',
    'package/zerobias/viewer.old/package.json': '{}\n',
    'package/zerobias/viewerxold/build.gradle.kts': '\n',
  });
  const { 'not-packages': pattern } = scope(dir);
  assert.ok(ignored(pattern, 'package/zerobias/example-angular/src/app.ts'));
  assert.ok(!ignored(pattern, 'package/zerobias/example-angular-v2/src/app.ts'));
  assert.ok(ignored(pattern, 'package/zerobias/viewer.old/src/app.ts'));
  assert.ok(!ignored(pattern, 'package/zerobias/viewerxold/src/app.ts'));
});

test('with every app a package, only loose files are left alone', () => {
  const { dir } = repo({ 'package/acme/tracker/build.gradle.kts': '\n', 'package/acme/tracker/src/main.ts': '\n' });
  const { 'not-packages': pattern, gated } = scope(dir);
  assert.equal(gated, 'false');
  assert.equal(pattern, '^package/([^/]+|[^/]+/[^/]+)$');
  assert.ok(ignored(pattern, 'package/README.md'));
  assert.ok(!ignored(pattern, 'package/acme/tracker/src/main.ts'));
});

test('a folder name that cannot go in a pattern stops the run', () => {
  const { dir } = repo({ 'package/acme/my app/package.json': '{}\n' });
  const r = scope(dir);
  assert.equal(r.code, 1);
  assert.match(r.err, /cannot name these folders in a pattern.*"acme\/my app"/);
  assert.equal(r.gated, undefined);
});

test('no base ref is a usage error', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: node scripts\/ci-gate-scope\.mjs <base ref>/);
});
