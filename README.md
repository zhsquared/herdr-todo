# Todo (folder lists)

*A VS Code extension, a mod for the Herdr app ([herdr.md](docs/herdr.md)), and a NeoVim view ([nvim.md](docs/nvim.md)). Any folder can have a `TODO.md`. The **Todo** sidebar shows each folder's tasks together with everything below it, and checking a box edits the one real line in that folder's file. Task lines use the Obsidian Tasks Dataview format, so Obsidian reads the same files.*

The criteria, design and build plan are one folder up, in [Todo Application.md](../Todo%20Application.md).

## Docs

Each doc covers one topic. Start with whichever matches what you're doing.

| Doc | Read it to… |
|---|---|
| [usage.md](docs/usage.md) | use the sidebar: task format, buttons, commands, settings |
| [vscode-extensions.md](docs/vscode-extensions.md) | understand what a VS Code extension is, using this one as the example |
| [architecture.md](docs/architecture.md) | see how this extension's code fits together, and what happens when you click |
| [develop.md](docs/develop.md) | run, test and debug it while changing the code |
| [herdr.md](docs/herdr.md) | install and use the Tasks panel in the Herdr app |
| [nvim.md](docs/nvim.md) | install and use the Tasks view in NeoVim |
| [install.md](docs/install.md) | build it, install it permanently, update or uninstall it, use it on other machines |

Every procedure is given two ways: **terminal commands**, which work anywhere, and **keyboard/UI steps**. Shortcuts are written for macOS; on Windows and Linux, use Ctrl for ⌘.

## Quick start (terminal)

```bash
cd "004.Blueprint/Workflow/Herdr/Todo Application/extension.repo"
npm install              # once: downloads the build tools into node_modules/
npm test                 # unit tests; no VS Code needed
npm run install-local    # typecheck, test, package, and install into VS Code
```

Then reload any VS Code window that's already open: ⇧⌘P → **Developer: Reload Window**, or quit and reopen VS Code.

## What's in this folder

| Path | What it is | Git | Syncthing |
|---|---|---|---|
| `package.json` | The manifest: name, version, what the extension adds to VS Code, npm scripts | ✅ | ✅ |
| `package-lock.json` | Exact versions of the build tools | ✅ | ✅ |
| `src/` | The TypeScript source ([architecture.md](docs/architecture.md)) | ✅ | ✅ |
| `herdr/` | The Herdr mod: `main.js` (the panel), `tasks.svg` (its button), `mod.json`, and `core.ts`, which bundles `src/core/` ([herdr.md](docs/herdr.md)) | ✅ | ✅ |
| `nvim/` | The NeoVim view: `lua/todo/` (the sidebar), `plugin/todo.lua` (`:TodoTasks`), and `cli.ts` with `view.ts`, which bundle `src/core/` into `core.js` ([nvim.md](docs/nvim.md)) | ✅ | ✅ |
| `test/` | Unit tests, sample task lines, and a small sample vault | ✅ | ✅ |
| `docs/` | These docs | ✅ | ✅ |
| `media/` | The sidebar icon | ✅ | ✅ |
| `scripts/install.mjs` | Finds VS Code's `code` command and installs or uninstalls the `.vsix` | ✅ | ✅ |
| `scripts/install-herdr.mjs` | Installs the Herdr mod and its Tasks button | ✅ | ✅ |
| `scripts/install-nvim.mjs` | Installs the NeoVim view's options and link | ✅ | ✅ |
| `scripts/args.mjs` | The install scripts' options | ✅ | ✅ |
| `esbuild.mjs` | Bundles `src/` into `dist/extension.js`, the tests into `out/`, and the core into `herdr/core.js` | ✅ | ✅ |
| `tsconfig.json` | TypeScript settings, used for type checking only | ✅ | ✅ |
| `.vscode/` | F5 launch configurations and the build/test tasks | ✅ | ✅ |
| `.vscodeignore` | Files left out of the `.vsix` | ✅ | ✅ |
| `node_modules/` | Build tools, from `npm install` | ❌ | ❌ |
| `dist/` | The built extension | ❌ | ❌ |
| `out/` | The built tests | ❌ | ❌ |
| `herdr/core.js` | The core bundled for the Herdr mod | ❌ | ❌ |
| `todo-app-<version>.vsix` | The installable package | ❌ | ✅ (so other machines can install it) |

## Status

- **0.1.0:** the folder rollup sidebar (tree and list modes), and checking tasks off or reopening them from the sidebar.
- **Herdr mod:** the Tasks panel, which also checks tasks off and reopens them ([herdr.md](docs/herdr.md)).
- **NeoVim view:** the Tasks sidebar, which also checks tasks off and reopens them ([nvim.md](docs/nvim.md)).
- The repo is on GitHub: [zhsquared/herdr-todo](https://github.com/zhsquared/herdr-todo) (public, MIT license).
- **Next** (phase 2 in the design doc): add a task here, edit fields, move a task to a subfolder, delete.
