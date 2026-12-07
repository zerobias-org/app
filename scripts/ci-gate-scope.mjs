#!/usr/bin/env node
/**
 * For gate.yml: which of a pull request's changes the shared gate workflow should look at.
 *
 * That workflow (zerobias-org/devops zbb-gate-reusable.yml) takes every changed file under package/ to belong to a
 * package, the nearest folder above it with a build.gradle.kts, and fails on a file that has none. Here an app is a
 * package only when it has that file, and most apps do not. So this prints, as GitHub step outputs:
 *
 *   gated=true|false       whether the pull request changes a file of an app that is a package
 *   not-packages=<regex>   the paths under package/ that belong to no package, for the workflow's
 *                          `non-package-paths`: every package/<org>/<app> folder without a build.gradle.kts, and
 *                          loose files above the apps
 *
 * Usage: node scripts/ci-gate-scope.mjs <base ref>
 * Run it from the repo root with the pull request's head checked out. The base ref is the branch the pull request
 * goes into, e.g. origin/dev.
 */
import { appFolders, changedAppFolders, git } from './ci-apps.mjs';

const fail = (message) => {
  console.error(`ci-gate-scope: ${message}`);
  process.exit(1);
};

/**
 * An extended regular expression, as bash's `=~` reads one, for the paths under package/ that belong to no
 * package: a file directly in package/ or in an org's folder, and anything in one of the [others] folders.
 */
function notPackagesPattern(others) {
  const unsafe = others.filter((name) => !/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name));
  if (unsafe.length > 0) {
    fail(`cannot name these folders in a pattern (letters, digits, dot, dash and underscore only): ${JSON.stringify(unsafe)}`);
  }
  const alternatives = ['[^/]+', '[^/]+/[^/]+'];
  if (others.length > 0) alternatives.push(`(${others.map((name) => name.replaceAll('.', '\\.')).join('|')})/.*`);
  return `^package/(${alternatives.join('|')})$`;
}

const baseRef = process.argv[2];
if (!baseRef) fail('usage: node scripts/ci-gate-scope.mjs <base ref>');

const { packages, others } = appFolders(process.cwd());
const pattern = notPackagesPattern(others);
const changed = changedAppFolders(git('merge-base', baseRef, 'HEAD').trim(), ['--no-renames']);
const gated = packages.filter((name) => changed.has(name));

console.error(`ci-gate-scope: app packages changed since ${baseRef}: ${gated.length > 0 ? gated.join(', ') : 'none'}`);
console.log(`gated=${gated.length > 0}`);
console.log(`not-packages=${pattern}`);
