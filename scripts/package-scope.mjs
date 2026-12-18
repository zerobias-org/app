/**
 * The npm scope of this repo's app packages: the scope of `name` in zbb.yaml, the one place each repo sets it.
 * build.gradle.kts reads it with the same pattern.
 */
import fs from 'node:fs';
import path from 'node:path';

export const NAME_PATTERN = /^name:\s*["'](@[^/"']+)\//m;

/** The scope in `<repoRoot>/zbb.yaml`, e.g. `@zerobias-org`. Throws when `name` has no scope. */
export function packageScope(repoRoot) {
  const scope = fs.readFileSync(path.join(repoRoot, 'zbb.yaml'), 'utf8').match(NAME_PATTERN)?.[1];
  if (!scope) throw new Error('zbb.yaml: name must be "@<scope>/app"');
  return scope;
}
