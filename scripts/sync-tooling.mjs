#!/usr/bin/env node
/**
 * sync-tooling — copy the shared tooling of zerobias-org/app into a repo that uses it (zerobias-com/app).
 *
 *   node scripts/sync-tooling.mjs [--ref upstream/dev] [--remote <url>] [--no-commit]
 *
 * Run it at the root of the receiving repo, on a clean tree. It copies every top-level entry of the upstream ref
 * except package/, README.md and REPO.md, deletes the files the upstream deleted, keeps this repo's own `name` line
 * in zbb.yaml, and commits "chore: sync tooling from zerobias-org/app <sha>". Change shared files upstream, never
 * here: the next sync overwrites them. Adds the `upstream` remote (push disabled) when it is missing.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const KEEP = new Set(['package', 'README.md', 'REPO.md']);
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
if (!git('remote').split('\n').includes('upstream')) {
  git('remote', 'add', 'upstream', remoteUrl);
  git('remote', 'set-url', '--push', 'upstream', 'DISABLE');
}
git('fetch', '-q', 'upstream');

const ownName = fs.existsSync('zbb.yaml') ? fs.readFileSync('zbb.yaml', 'utf8').match(NAME_LINE)?.[0] : undefined;
if (!ownName) fail('zbb.yaml has no name line in this repo');

const upstreamFiles = new Set(git('ls-tree', '-r', '--name-only', ref).split('\n').filter((f) => f && shared(f)));
const removed = git('ls-files').split('\n').filter((f) => f && shared(f) && !upstreamFiles.has(f));
if (removed.length) git('rm', '-q', '--', ...removed);
const entries = [...new Set([...upstreamFiles].map((f) => f.split('/')[0]))];
git('checkout', ref, '--', ...entries);

const zbb = fs.readFileSync('zbb.yaml', 'utf8');
if (!NAME_LINE.test(zbb)) fail(`zbb.yaml from ${ref} has no name line`);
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
