// Bundles the extension into dist/, the unit tests into out/test/ (--tests), the core into
// herdr/core.js for the Herdr mod (--herdr), or the Tasks view's data command into nvim/core.js
// for NeoVim (--nvim).
import * as esbuild from 'esbuild';
import { readdirSync } from 'node:fs';

const watch = process.argv.includes('--watch');
const tests = process.argv.includes('--tests');
const production = process.argv.includes('--production');
const herdr = process.argv.includes('--herdr');
const nvim = process.argv.includes('--nvim');

const common = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: !production,
  logLevel: 'info',
};

if (tests) {
  // Tests only touch src/core, which has no dependency on the vscode module.
  await esbuild.build({
    ...common,
    entryPoints: readdirSync('test').filter(f => f.endsWith('.test.ts')).map(f => `test/${f}`),
    outdir: 'out/test',
  });
} else if (nvim) {
  // NeoVim runs the view's data command with Node; apt on Ubuntu 24.04 has Node 18.
  await esbuild.build({
    ...common,
    entryPoints: ['nvim/cli.ts'],
    outfile: 'nvim/core.js',
    target: 'node18',
    sourcemap: false,
  });
} else if (herdr) {
  // Herdr loads mods as plain ES modules, with no Node or vscode module around them.
  await esbuild.build({
    entryPoints: ['herdr/core.ts'],
    outfile: 'herdr/core.js',
    bundle: true,
    platform: 'neutral',
    format: 'esm',
    target: 'es2020',
    logLevel: 'info',
  });
} else {
  const ctx = await esbuild.context({
    ...common,
    entryPoints: ['src/extension.ts'],
    outfile: 'dist/extension.js',
    external: ['vscode'],
    minify: production,
  });
  if (watch) {
    await ctx.watch();
  } else {
    await ctx.rebuild();
    await ctx.dispose();
  }
}
