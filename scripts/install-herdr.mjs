// Installs the Herdr mod into ~/.config/herdr-app/mods/todo and gives the personal layout
// my-main a hidden Tasks column; Herdr must be running the first time, to clone my-main from main.
//
//   node scripts/install-herdr.mjs --root DIR [--skip NAME]... [--skip-path PATH]...
//
// --skip: a folder name skipped anywhere under DIR (a find -name pattern).
// --skip-path: a folder skipped by its path from DIR.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const HERDR = join(homedir(), '.config', 'herdr-app');
const LAYOUT = 'my-main';

function parseArgs(argv) {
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

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

const args = parseArgs(process.argv.slice(2));

const mod = join(HERDR, 'mods', 'todo');
mkdirSync(mod, { recursive: true });
for (const file of ['main.js', 'core.js', 'mod.json']) copyFileSync(join('herdr', file), join(mod, file));

const layoutFile = join(HERDR, 'layouts', `${LAYOUT}.json`);
if (!existsSync(layoutFile)) {
  // Herdr replaces its own layouts on every start, so the column goes into a personal copy.
  // Cloning also switches the window to the copy.
  execFileSync('herdr-app', ['do', 'layout.clone', JSON.stringify({ name: 'main', as: LAYOUT })], { stdio: 'inherit' });
  if (!existsSync(layoutFile)) throw new Error(`Herdr didn't write ${layoutFile}`);
}

const layout = JSON.parse(readFileSync(layoutFile, 'utf8'));
const sheet = findNode(layout, 'sheet');
if (!sheet) throw new Error(`${layoutFile} has no "sheet" row to put the Tasks column in`);
const block = {
  id: 'tasks-body',
  type: 'block',
  content: { mod: 'todo', props: { bare: true, panel: 'tasks', root: args.root, skip: args.skip, skipPaths: args.skipPaths } },
};
const column = findNode(layout, 'tasks');
if (column) column.children = [block];
else sheet.children.push({ id: 'tasks', type: 'column', hidden: true, size: { px: 368 }, min: 280, max: 900, padding: [1, 0], children: [block] });
writeFileSync(layoutFile, `${JSON.stringify(layout, null, 2)}\n`);

console.log(`Installed the mod in ${mod} and the Tasks column in ${layoutFile}.`);
console.log(`Use the layout: herdr-app do layout.switch '{"name":"${LAYOUT}"}'`);
console.log(`Show it: Ctrl+Shift+P, then Tasks (herdr-app do layout.toggle '{"id":"tasks"}').`);
