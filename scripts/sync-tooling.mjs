#!/usr/bin/env node
/**
 * sync-tooling — copy the shared tooling of zerobias-org/app into a repo that uses it (zerobias-com/app, a customer's
 * app repo).
 *
 *   node scripts/sync-tooling.mjs [--ref upstream/dev] [--remote <url>] [--no-commit]
 *
 * Run it at the root of the receiving repo, on a clean branch named chore/sync-tooling from dev (the Sync Guard
 * workflow lets only that branch change shared files). It copies every top-level entry of the upstream ref
 * except package/, README.md, REPO.md and the root .npmrc, deletes every tracked file outside those that the upstream
 * does not have (files this repo added itself too), keeps this repo's own `name` line
 * in zbb.yaml, and commits "chore: sync tooling from zerobias-org/app <sha>". Change shared files upstream, never
 * here: the next sync overwrites them. Adds the `upstream` remote (push disabled) when it is missing.
 *
 * A repo with more of its own at the top level lists it in a `.sync-keep` file: one top-level file or folder name per
 * line, `#` for a comment. The sync never changes or deletes what is listed, nor `.sync-keep` itself. The file also
 * marks the repo as a receiving one, so its zbb.yaml may have the same name as the upstream's.
 *
 * The root .npmrc is each repo's own because the two publish to different registries: zerobias-org/app publishes
 * @zerobias-org to pkg.zerobias.org, and zerobias-com/app publishes @zerobias-com to GitHub Packages, as the other
 * zerobias-com repos do (pkg.zerobias.org refuses every publish in that scope).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const KEEP_FILE = '.sync-keep';
const KEEP = new Set(['package', 'README.md', 'REPO.md', '.npmrc', KEEP_FILE]);
const NAME_LINE = /^name:.*$/m;

const args = process.argv.slice(2);
const opt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const ref = opt('--ref', 'upstream/dev');
const remoteUrl = opt('--remote', 'https://github.com/zerobias-org/app.git');
const commit = !args.includes('--no-commit');

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const fail = (message) => {
  console.error(`sync-tooling: ${message}`);
  process.exit(1);
};
const shared = (file) => !KEEP.has(file.split('/')[0]);

if (git('status', '--porcelain')) fail('the working tree is not clean');
const hasKeepFile = fs.existsSync(KEEP_FILE);
if (hasKeepFile) {
  for (const line of fs.readFileSync(KEEP_FILE, 'utf8').split('\n')) {
    const name = line.trim().replace(/\/$/, '');
    if (!name || name.startsWith('#')) continue;
    if (/[/*?]/.test(name) || name === '.' || name === '..') fail(`${KEEP_FILE}: "${name}" is not a top-level file or folder name`);
    KEEP.add(name);
  }
}
const sameRepo = (a, b) => a.replace(/\.git$/, '').replace(/^git@github\.com:/, 'https://github.com/') ===
  b.replace(/\.git$/, '').replace(/^git@github\.com:/, 'https://github.com/');
const remotes = git('remote').split('\n');
if (remotes.includes('origin') && sameRepo(git('remote', 'get-url', 'origin'), remoteUrl)) {
  fail('this repo is the upstream itself; run it in the repo that receives the tooling');
}
if (!remotes.includes('upstream')) {
  git('remote', 'add', 'upstream', remoteUrl);
  git('remote', 'set-url', '--push', 'upstream', 'DISABLE');
} else if (!sameRepo(git('remote', 'get-url', 'upstream'), remoteUrl)) {
  fail(`the upstream remote is ${git('remote', 'get-url', 'upstream')}, not ${remoteUrl}`);
}
git('fetch', '-q', 'upstream');

const ownName = fs.existsSync('zbb.yaml') ? fs.readFileSync('zbb.yaml', 'utf8').match(NAME_LINE)?.[0] : undefined;
if (!ownName) fail('zbb.yaml has no name line in this repo');
const upstreamName = git('show', `${ref}:zbb.yaml`).match(NAME_LINE)?.[0];
if (!upstreamName) fail(`zbb.yaml from ${ref} has no name line`);
if (upstreamName === ownName && !hasKeepFile) {
  fail(`zbb.yaml has the same name as ${ref}; this repo is the upstream itself`);
}

const upstreamFiles = new Set(git('ls-tree', '-r', '--name-only', ref).split('\n').filter((f) => f && shared(f)));
const removed = git('ls-files').split('\n').filter((f) => f && shared(f) && !upstreamFiles.has(f));
if (removed.length) git('rm', '-q', '--', ...removed);
const entries = [...new Set([...upstreamFiles].map((f) => f.split('/')[0]))];
if (!entries.length) fail(`${ref} has no shared files`);
git('checkout', ref, '--', ...entries);

const zbb = fs.readFileSync('zbb.yaml', 'utf8');
fs.writeFileSync('zbb.yaml', zbb.replace(NAME_LINE, ownName));
git('add', '--', 'zbb.yaml');

if (!git('status', '--porcelain')) {
  console.log(`sync-tooling: already in step with ${ref}`);
} else if (commit) {
  git('commit', '-q', '-m', `chore: sync tooling from zerobias-org/app ${git('rev-parse', '--short', ref)}`);
  console.log(`sync-tooling: committed the sync from ${ref}`);
} else {
  console.log(`sync-tooling: staged the sync from ${ref}, not committed`);
}
