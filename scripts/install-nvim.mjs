// Installs the NeoVim view: writes the root and skips to ~/.config/todo-app/nvim.json, which the
// view reads, and links ~/.local/share/todo-app/nvim to this clone's nvim/, which NeoVim loads the
// plugin from, so no NeoVim config holds the clone's path. `npm run install-nvim` builds
// nvim/core.js first.
//
//   node scripts/install-nvim.mjs --root DIR [--skip NAME]... [--skip-path PATH]...
import { lstatSync, mkdirSync, readlinkSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './args.mjs';

const CONFIG = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'todo-app', 'nvim.json');
const LINK = join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'todo-app', 'nvim');
const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'nvim');

const args = parseArgs(process.argv.slice(2));
mkdirSync(dirname(CONFIG), { recursive: true });
writeFileSync(CONFIG, `${JSON.stringify({ root: args.root, skip: args.skip, skipPaths: args.skipPaths }, null, 2)}\n`);

mkdirSync(dirname(LINK), { recursive: true });
let current = null;
try {
  current = lstatSync(LINK).isSymbolicLink() ? readlinkSync(LINK) : '';
} catch {
  // No link yet.
}
if (current === '') throw new Error(`${LINK} exists and isn't a link; move it away first`);
if (current !== PLUGIN) {
  if (current !== null) unlinkSync(LINK);
  symlinkSync(PLUGIN, LINK);
}
console.log(`Wrote ${CONFIG} and linked ${LINK} to ${PLUGIN}.`);
