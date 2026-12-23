/**
 * Tests for sync-tooling. Run: node --test scripts/sync-tooling.test.mjs
 *
 * Each run builds a throwaway upstream repo and a receiving repo in a temp folder.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sync-tooling.mjs');
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
const write = (dir, file, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
};
const temps = [];
after(() => temps.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
const tempRoot = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-sync-tooling-'));
  temps.push(dir);
  return dir;
};
const repo = (dir, files) => {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'dev');
  git(dir, 'config', 'user.email', 'test@example.com');
  git(dir, 'config', 'user.name', 'test');
  for (const [file, text] of Object.entries(files)) write(dir, file, text);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'start');
};

test('sync copies the shared files, deletes removed ones, keeps package/, README, REPO, the root .npmrc and the zbb.yaml name', () => {
  const root = tempRoot();
  const up = path.join(root, 'up');
  const down = path.join(root, 'down');
  repo(up, {
    'zbb.yaml': 'name: "@zerobias-org/app"\nversion: "2.0.0"\n',
    '.npmrc': '@zerobias-com:registry=https://pkg.zerobias.org\n',
    'scripts/a.mjs': 'new a\n',
    'templates/t.txt': 'template\n',
    'templates/app/.npmrc': 'template npmrc\n',
    'README.md': 'upstream readme\n',
    'REPO.md': 'upstream repo\n',
    'package/zerobias/example/x.txt': 'example\n',
  });
  repo(down, {
    'zbb.yaml': 'name: "@zerobias-com/app"\nversion: "1.0.0"\n',
    '.npmrc': '@zerobias-com:registry=https://npm.pkg.github.com/\n',
    'scripts/a.mjs': 'old a\n',
    'scripts/gone.mjs': 'deleted upstream\n',
    'README.md': 'own readme\n',
    'REPO.md': 'own repo\n',
    'package/zerobias/projects/y.txt': 'own app\n',
  });

  const r = spawnSync(process.execPath, [script, '--remote', up], { cwd: down, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);

  const read = (f) => fs.readFileSync(path.join(down, f), 'utf8');
  assert.equal(read('zbb.yaml'), 'name: "@zerobias-com/app"\nversion: "2.0.0"\n');
  assert.equal(read('scripts/a.mjs'), 'new a\n');
  assert.equal(read('templates/t.txt'), 'template\n');
  assert.equal(read('templates/app/.npmrc'), 'template npmrc\n', 'only the root .npmrc is kept');
  assert.equal(fs.existsSync(path.join(down, 'scripts/gone.mjs')), false);
  assert.equal(read('README.md'), 'own readme\n');
  assert.equal(read('REPO.md'), 'own repo\n');
  assert.equal(read('.npmrc'), '@zerobias-com:registry=https://npm.pkg.github.com/\n');
  assert.equal(read('package/zerobias/projects/y.txt'), 'own app\n');
  assert.equal(fs.existsSync(path.join(down, 'package/zerobias/example')), false);
  assert.match(git(down, 'log', '-1', '--format=%s'), /^chore: sync tooling from zerobias-org\/app [0-9a-f]+$/);
  assert.equal(git(down, 'remote', 'get-url', '--push', 'upstream'), 'DISABLE');

  const again = spawnSync(process.execPath, [script, '--remote', up], { cwd: down, encoding: 'utf8' });
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /already in step/);
});

test('sync refuses to run in the upstream repo itself', () => {
  const root = tempRoot();
  const up = path.join(root, 'up');
  const clone = path.join(root, 'clone');
  repo(up, { 'zbb.yaml': 'name: "@zerobias-org/app"\n', 'scripts/a.mjs': 'a\n' });
  execFileSync('git', ['clone', '-q', up, clone]);
  const r = spawnSync(process.execPath, [script, '--remote', up], { cwd: clone, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /upstream itself/);
});

test('sync keeps the folders and files listed in .sync-keep, and package/, in a repo with the upstream zbb.yaml name', () => {
  const root = tempRoot();
  const up = path.join(root, 'up');
  const down = path.join(root, 'down');
  repo(up, {
    'zbb.yaml': 'name: "@zerobias-org/app"\nversion: "2.0.0"\n',
    'scripts/a.mjs': 'new a\n',
    'docs/up.txt': 'upstream docs\n',
    'package/zerobias/example/x.txt': 'example\n',
  });
  repo(down, {
    'zbb.yaml': 'name: "@zerobias-org/app"\nversion: "1.0.0"\n',
    '.sync-keep': '# This repo\'s own\nmarketing/\n\nNOTES.md\ndocs\n',
    'scripts/a.mjs': 'old a\n',
    'scripts/gone.mjs': 'deleted upstream\n',
    'marketing/film/script.txt': 'own film\n',
    'NOTES.md': 'own notes\n',
    'docs/own.txt': 'own docs\n',
    'package/acme/tracker/y.txt': 'own app\n',
  });
  const own = ['package', 'marketing', 'docs', 'NOTES.md', '.sync-keep'];
  const ids = () => own.map((p) => git(down, 'rev-parse', `HEAD:${p}`));
  const before = ids();

  const r = spawnSync(process.execPath, [script, '--remote', up], { cwd: down, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);

  assert.deepEqual(ids(), before);
  assert.equal(fs.readFileSync(path.join(down, 'scripts/a.mjs'), 'utf8'), 'new a\n');
  assert.equal(fs.existsSync(path.join(down, 'scripts/gone.mjs')), false);
});

test('sync refuses a .sync-keep line that is not a top-level name, and changes nothing', () => {
  const root = tempRoot();
  const up = path.join(root, 'up');
  const down = path.join(root, 'down');
  repo(up, { 'zbb.yaml': 'name: "@zerobias-org/app"\n', 'scripts/a.mjs': 'new a\n' });
  repo(down, { 'zbb.yaml': 'name: "@acme/app"\n', '.sync-keep': 'scripts/own.mjs\n', 'scripts/a.mjs': 'old a\n' });
  const r = spawnSync(process.execPath, [script, '--remote', up], { cwd: down, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\.sync-keep.*scripts\/own\.mjs/);
  assert.equal(git(down, 'status', '--porcelain'), '');
});
