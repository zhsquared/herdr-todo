// Prints the Tasks view's data (view.ts) as JSON for NeoVim: every TODO.md under the root, minus the
// skipped folders and the folders holding a .git, with each file's change time.
//
//   node nvim/core.js CONFIG
//
// CONFIG is the JSON that `npm run install-nvim` writes: { root, skip, skipPaths }.
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { todayISO } from '../src/core/dates';
import { parseFile } from '../src/core/task';
import { view } from './view';

// Folder names skipped anywhere under the root, as find -name patterns; the config's skip adds more.
const SKIP = ['node_modules', 'build', '.obsidian', '.trash', '*.repo'];

interface Config {
  root: string;
  skip?: string[];
  skipPaths?: string[];
}

/** Root-relative paths of the TODO.md files. */
function findFiles(root: string, skip: string[], skipPaths: string[]): string[] {
  const prune = [...skip.flatMap(name => ['-o', '-name', name]),
    ...skipPaths.flatMap(path => ['-o', '-path', `${root}/${path}`])].slice(1);
  // -prune stops find before it enters a folder, so nothing inside a skipped one is ever listed.
  const r = spawnSync('find', [root, ...(prune.length ? ['(', ...prune, ')', '-prune', '-o'] : []),
    '-name', '.git', '-printf', 'g\t%P\n', '-prune', '-o', '-type', 'f', '-name', 'TODO.md', '-printf', 'f\t%P\n'],
  { encoding: 'utf8', maxBuffer: 64 << 20 });
  // find exits 1 after an unreadable folder, with the rest of its output intact.
  if (r.error || (r.status !== 0 && !r.stdout)) throw new Error(r.error?.message || r.stderr || 'find failed');
  const repos: string[] = [];
  const files: string[] = [];
  for (const line of r.stdout.split('\n')) {
    const [kind, path] = line.split('\t');
    if (kind === 'g') repos.push(path === '.git' ? '' : path.slice(0, -'/.git'.length));
    else if (kind === 'f') files.push(path);
  }
  // A folder holding .git is a project of its own, so its lists stay out.
  return files.filter(file => !repos.some(repo => repo === '' || file.startsWith(`${repo}/`)));
}

/** The change time as seconds.nanoseconds, the form NeoVim's vim.uv.fs_stat gives it. */
function stamp(path: string): string {
  const ns = statSync(path, { bigint: true }).mtimeNs;
  return `${ns / 1_000_000_000n}.${ns % 1_000_000_000n}`;
}

function main(): void {
  const config = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Config;
  const root = config.root.replace(/\/+$/, '');
  const stamps: Record<string, string> = {};
  const parsed: [string, ReturnType<typeof parseFile>][] = [];
  for (const file of findFiles(root, [...SKIP, ...(config.skip ?? [])], config.skipPaths ?? [])) {
    const path = `${root}/${file}`;
    try {
      // The time first: a file changed while it's read looks changed again on the next check.
      stamps[file] = stamp(path);
      parsed.push([file, parseFile(readFileSync(path, 'utf8'), file)]);
    } catch {
      // Removed since find listed it.
      delete stamps[file];
    }
  }
  process.stdout.write(JSON.stringify({ root, files: stamps, ...view(parsed, todayISO()) }));
}

try {
  main();
} catch (e) {
  process.stdout.write(JSON.stringify({ error: String((e as Error)?.message ?? e) }));
  process.exitCode = 1;
}
