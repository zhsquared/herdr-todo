// The install scripts' options: --root DIR [--skip NAME]... [--skip-path PATH]...
//
// --skip: a folder name skipped anywhere under DIR (a find -name pattern).
// --skip-path: a folder skipped by its path from DIR.
import { resolve } from 'node:path';

export function parseArgs(argv) {
  const out = { root: null, skip: [], skipPaths: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    if (flag === '--root') out.root = resolve(value);
    else if (flag === '--skip') out.skip.push(value);
    else if (flag === '--skip-path') out.skipPaths.push(value.replace(/^\/+|\/+$/g, ''));
    else throw new Error(`unknown option ${flag}`);
  }
  if (!out.root) throw new Error('--root is required');
  return out;
}
