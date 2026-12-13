// Installs the Herdr mod into ~/.config/herdr-app/mods/todo and puts Tasks in the personal layout
// my-main, beside Files and Changes. Herdr must be running the first time, to clone my-main from
// main and my-sheet-tabs from sheet-tabs, the tab strip that draws the panel buttons.
//
//   node scripts/install-herdr.mjs --root DIR [--skip NAME]... [--skip-path PATH]...
//
// --skip: a folder name skipped anywhere under DIR (a find -name pattern).
// --skip-path: a folder skipped by its path from DIR.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const HERDR = join(homedir(), '.config', 'herdr-app');
const LAYOUT = 'my-main';
const TABS = 'my-sheet-tabs';

// The tab strip's Files and Changes buttons are written into its code, so its copy gets these edits.
const TAB_EDITS = [
  ['const enabled = shared("workspace.panels") ?? ["files", "changes"];',
    'const enabled = [...(shared("workspace.panels") ?? ["files", "changes"]), "todo"];'],
  ['(enabled.includes("changes") ? 86 : 0);',
    '(enabled.includes("changes") ? 86 : 0) + (enabled.includes("todo") ? 70 : 0);'],
  ['panel === "files" || panel === "changes"',
    'panel === "files" || panel === "changes" || panel === "todo"'],
  ['.when(panelIcons && enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))',
    '.when(panelIcons && enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))\n' +
    '        .when(panelIcons && enabled.includes("todo"), el => el.child(panelButton("todo", "Tasks", "mods/todo/tasks.svg")))'],
];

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

function* nodes(node) {
  if (!node || typeof node !== 'object') return;
  yield node;
  for (const value of Object.values(node)) yield* nodes(value);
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
for (const file of ['main.js', 'core.js', 'mod.json', 'tasks.svg']) copyFileSync(join('herdr', file), join(mod, file));

const layoutFile = join(HERDR, 'layouts', `${LAYOUT}.json`);
if (!existsSync(layoutFile)) {
  // Herdr replaces its own layouts on every start, so the column goes into a personal copy.
  // Cloning also switches the window to the copy.
  execFileSync('herdr-app', ['do', 'layout.clone', JSON.stringify({ name: 'main', as: LAYOUT })], { stdio: 'inherit' });
  if (!existsSync(layoutFile)) throw new Error(`Herdr didn't write ${layoutFile}`);
}

const tabs = join(HERDR, 'mods', TABS);
if (!existsSync(tabs)) {
  execFileSync('herdr-app', ['do', 'mod.clone', JSON.stringify({ name: 'sheet-tabs', as: TABS })], { stdio: 'inherit' });
  const file = join(tabs, 'main.js');
  let code = readFileSync(file, 'utf8');
  for (const [from, to] of TAB_EDITS) {
    if (code.split(from).length !== 2) {
      // An unedited copy would be kept by every later install, so it goes.
      rmSync(tabs, { recursive: true, force: true });
      throw new Error(`Herdr's sheet-tabs changed: ${file} doesn't have exactly one\n  ${from}`);
    }
    code = code.replace(from, () => to);
  }
  writeFileSync(file, code);
}

const layout = JSON.parse(readFileSync(layoutFile, 'utf8'));
const stack = findNode(layout, 'panel-body');
if (!stack) throw new Error(`${layoutFile} has no "panel-body" stack for Files, Changes and Tasks`);
// The block's id is the one the Tasks button selects.
const block = {
  id: 'todo',
  type: 'block',
  content: { mod: 'todo', props: { bare: true, block: 'todo', root: args.root, skip: args.skip, skipPaths: args.skipPaths } },
};
const at = stack.children.findIndex(child => child.id === 'todo');
if (at >= 0) stack.children[at] = block;
else stack.children.push(block);
for (const node of nodes(layout)) {
  if (node.mod === 'sheet-tabs') node.mod = TABS;
}
writeFileSync(layoutFile, `${JSON.stringify(layout, null, 2)}\n`);

console.log(`Installed the mod in ${mod}, the tab strip in ${tabs} and Tasks in ${layoutFile}.`);
console.log(`Use the layout: herdr-app do layout.switch '{"name":"${LAYOUT}"}'`);
