// Installs the packaged .vsix into VS Code, or removes it with --uninstall.
// Uses `code` from PATH, falling back to the macOS app's built-in copy.
// Set VSCODE_CLI to use another CLI, e.g. VSCODE_CLI=code-server.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const { name, publisher, version } = JSON.parse(readFileSync('package.json', 'utf8'));
const id = `${publisher}.${name}`;
const vsix = `${name}-${version}.vsix`;
const shell = process.platform === 'win32'; // `code` is code.cmd on Windows

const candidates = [
  process.env.VSCODE_CLI,
  'code',
  '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code',
].filter(Boolean);

const cli = candidates.find(c => {
  try {
    execFileSync(c, ['--version'], { stdio: 'ignore', shell });
    return true;
  } catch {
    return false;
  }
});
if (!cli) {
  console.error('VS Code CLI not found. Put `code` on PATH (see docs/install.md) or set VSCODE_CLI.');
  process.exit(1);
}

const run = args => execFileSync(cli, args, { stdio: 'inherit', shell });

if (process.argv.includes('--uninstall')) {
  run(['--uninstall-extension', id]);
} else {
  if (!existsSync(vsix)) {
    console.error(`${vsix} not found. Run \`npm run package\` first.`);
    process.exit(1);
  }
  run(['--install-extension', vsix, '--force']);
  console.log(`Installed ${id}@${version}. Reload open windows: Command Palette → "Developer: Reload Window".`);
}
