/**
 * What the CI scripts share: git, and the app folders of this checkout.
 *
 * An app lives at package/<org>/<app>/. It is a platform app package, which zbb gates and publishes, only when that
 * folder has a build.gradle.kts.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

const folders = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [])
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

/** The folders two levels under package/, as `<org>/<app>`, split by whether each has a build.gradle.kts. */
export function appFolders(root) {
  const packages = [];
  const others = [];
  for (const org of folders(path.join(root, 'package'))) {
    for (const app of folders(path.join(root, 'package', org))) {
      const isPackage = fs.existsSync(path.join(root, 'package', org, app, 'build.gradle.kts'));
      (isPackage ? packages : others).push(`${org}/${app}`);
    }
  }
  return { packages, others };
}

/**
 * The `<org>/<app>` folders that hold a file changed between the commit [from] and HEAD. [diffOptions] are passed
 * to `git diff`, so each caller reads renames as the shared workflow it stands beside does.
 */
export function changedAppFolders(from, diffOptions = []) {
  const changed = git('diff', '-z', '--name-only', ...diffOptions, from, 'HEAD', '--', 'package/').split('\0');
  return new Set(changed.map((file) => file.split('/')).filter((parts) => parts.length > 3).map((parts) => `${parts[1]}/${parts[2]}`));
}
