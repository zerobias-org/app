#!/usr/bin/env node
/**
 * For publish.yml: the apps to deploy once their packages are published.
 *
 * The shared publish workflow (zerobias-org/devops zbb-publish-reusable.yml) publishes the app packages a push
 * changed, and tells its caller nothing about which. This finds the same set the same way, and prints one line per
 * app with what deploy.yml takes: <app-name> TAB <app-path> TAB <url-name>.
 *
 * - With --app <org>/<app> (a run started by hand for one app): that app.
 * - Else the app packages that hold a file changed since --before, the commit the branch was at before the push.
 *   Without a usable one (a new branch, a forced push), a branch other than main is compared with origin/main, and
 *   main publishes nothing, so nothing is deployed either.
 *
 * Only an app with a build.gradle.kts is a package. The others are never published, so they are never listed.
 *
 * Usage: node scripts/ci-published-apps.mjs --branch <branch> [--before <sha>] [--app <org>/<app>]
 * Run it from the repo root with the pushed commit checked out and its history fetched.
 */
import fs from 'node:fs';
import path from 'node:path';
import { appFolders, changedAppFolders, git } from './ci-apps.mjs';

const fail = (message) => {
  console.error(`ci-published-apps: ${message}`);
  process.exit(1);
};

/** The values of --branch, --before and --app. An empty value counts as not given, as the workflow passes them. */
function options(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i];
    if (!['--branch', '--before', '--app'].includes(name) || argv[i + 1] === undefined) {
      fail('usage: node scripts/ci-published-apps.mjs --branch <branch> [--before <sha>] [--app <org>/<app>]');
    }
    if (argv[i + 1] !== '') out[name.slice(2)] = argv[i + 1];
  }
  if (!out.branch) fail('--branch is required');
  return out;
}

/** Whether [sha] names a commit this checkout has. A push that creates a branch reports all zeros. */
function isCommit(sha) {
  if (!sha || /^0+$/.test(sha)) return false;
  try {
    git('cat-file', '-e', `${sha}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

/** The commit a push is compared with, as the shared publish workflow picks it, or undefined when it publishes nothing. */
function baseOf({ branch, before }) {
  if (isCommit(before)) return before;
  return branch === 'main' ? undefined : 'origin/main';
}

/**
 * The URL path an app is served under: the one its package.json declares (`zerobias.nav.baseHref`), else its
 * folder's name. deploy.yml takes one path segment.
 */
function urlName(appDir) {
  let declared = '';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'));
    declared = String(pkg?.zerobias?.nav?.baseHref ?? '').split('/').filter(Boolean).join('/');
  } catch {
    declared = '';
  }
  return declared || path.basename(appDir);
}

const { branch, before, app } = options(process.argv.slice(2));
const { packages } = appFolders(process.cwd());

let published;
if (app) {
  if (!packages.includes(app)) fail(`${app} is not an app package: package/${app}/build.gradle.kts is missing`);
  published = [app];
} else {
  const base = baseOf({ branch, before });
  const changed = base ? changedAppFolders(base) : new Set();
  published = packages.filter((name) => changed.has(name));
}

for (const name of published) {
  const [org, folder] = name.split('/');
  const url = urlName(path.join('package', org, folder));
  for (const [what, value] of [['app folder', folder], ['URL path', url]]) {
    if (!/^[a-zA-Z0-9_-]+$/.test(value)) {
      fail(`${name}: its ${what} "${value}" is not one path segment of letters, digits, dashes and underscores`);
    }
  }
  console.log([folder, `package/${org}`, url].join('\t'));
}
console.error(`ci-published-apps: ${published.length > 0 ? published.join(', ') : 'no app package'} to deploy on ${branch}`);
