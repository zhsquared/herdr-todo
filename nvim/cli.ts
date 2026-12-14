// The Tasks view's commands for NeoVim, as JSON.
//
//   node nvim/core.js CONFIG   the view's data (view.ts): every TODO.md under the root, minus the
//                              skipped folders and the folders holding a .git, with each file's
//                              change time. CONFIG is what `npm run install-nvim` writes:
//                              { root, skip, skipPaths }.
//   node nvim/core.js done     checks a task off with today's date, or reopens it; the request is
//                              JSON on stdin: { file, line, raw, done, text? }.
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { todayISO } from '../src/core/dates';
import { parseFile, textWithDone } from '../src/core/task';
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

interface DoneRequest {
  file: string;
  line: number;
  raw: string;
  done: boolean;
  /** The file's text in NeoVim, when it has unsaved changes there; the answer is the new text. */
  text?: string;
}

/** As the Herdr panel does: only the task's line changes, and only while it reads as it did. */
function done(): void {
  const req = JSON.parse(readFileSync(0, 'utf8')) as DoneRequest;
  const apply = (text: string) => textWithDone(text, req, req.done, req.done ? todayISO() : undefined);
  if (req.text !== undefined) {
    const text = apply(req.text);
    if (text === undefined) throw new Error('its line changed in the buffer');
    process.stdout.write(JSON.stringify({ text }));
    return;
  }
  const before = readFileSync(req.file, 'utf8');
  const after = apply(before);
  if (after === undefined) throw new Error('its line changed in the file');
  if (readFileSync(req.file, 'utf8') !== before) throw new Error('the file changed while it was saved');
  writeFileSync(req.file, after);
  process.stdout.write(JSON.stringify({ written: true }));
}

function main(): void {
  if (process.argv[2] === 'done') return done();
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
