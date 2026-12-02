# What a VS Code extension is

*The general idea, explained through this extension. Official reference: [code.visualstudio.com/api](https://code.visualstudio.com/api). Back to [README](../README.md).*

---

## In one sentence

> An extension is a folder with a `package.json` that says **what it adds to VS Code**, plus a JavaScript file that says **what happens when it's used**. For installing, the folder is zipped into a `.vsix` file.

## The four pieces

| Piece | What it is | In this extension |
|---|---|---|
| **Manifest** | `package.json`. VS Code reads it without running any of the extension's code | [package.json](../package.json) |
| **Contributions** | Static declarations under `contributes` in the manifest: commands, sidebar views, toolbar buttons, menu items, settings | The checklist icon, the Tasks view, its buttons, the Explorer right-click item, the `todoApp.*` settings |
| **Code** | The JavaScript file named by `main`. It exports `activate()` | `dist/extension.js`, built from `src/` |
| **The API** | The `vscode` module. VS Code provides it at runtime; it doesn't come from npm | Tree views, finding and watching files, editing documents, remembering state |

## How VS Code runs an extension

1. **VS Code starts.** It reads every installed extension's manifest and shows their contributions straight away. That's why the Todo icon and its buttons exist before any of this extension's code has run.
2. **Activation.** The code is loaded only when an *activation event* fires. This extension uses `onStartupFinished`, which loads it just after VS Code finishes starting, so the badge on the icon can appear. Other common events are "a command was run" and "this view was opened".
3. **`activate(context)` runs once.** It registers everything: the tree view, command handlers, file watchers. Each registration returns a *disposable*, and those go onto `context.subscriptions` so VS Code can clean them up later.
4. **From then on, events drive everything.** A button click calls a command handler. A changed file fires a watcher. When VS Code needs to draw the view, it asks the extension's *tree data provider* for rows.
5. **Shutdown.** VS Code disposes everything in `context.subscriptions`.

**Where the code runs:** in the *extension host*, a separate Node.js process. The editor window never runs extension code itself, so a slow extension can't freeze your typing. As a result, an extension can use Node (read files, run programs) but can only touch the UI through the API.

## How the manifest and the code connect

Buttons and menu items point at **commands** by ID. The code registers a handler for each ID. Take the eye button as an example:

| Where | What it does |
|---|---|
| `package.json` → `contributes.commands` | Declares the command `todoApp.hideCompleted`, titled "Hide Completed", with an eye icon |
| `package.json` → `contributes.menus` → `view/title` | Puts it in the Tasks view's toolbar, **when** `todoApp.showCompleted` is true |
| [src/extension.ts](../src/extension.ts) | `registerCommand('todoApp.hideCompleted', …)` hides completed tasks, then calls `setContext('todoApp.showCompleted', false)` |

That last call is what swaps the eye button for "Show Completed". **When clauses** (`"when": …`) let the manifest react to state without running code: the code sets *context keys*, and the manifest shows or hides items based on them. This extension uses three: `todoApp.mode`, `todoApp.showCompleted` and `todoApp.scoped`.

## Running it versus installing it

| | Extension Development Host (F5) | Installed |
|---|---|---|
| Loaded from | This source folder, via `--extensionDevelopmentPath` | A copy in `~/.vscode/extensions/local.todo-app-<version>/` |
| Lasts | Until that window closes | Every window and every restart, until uninstalled |
| Debugger | Attached: breakpoints work in `src/*.ts` | None |
| Use it for | Trying changes | Daily use |

Details are in [develop.md](develop.md) (running) and [install.md](install.md) (installing).

## Packaging

`vsce`, the official packaging tool (a dev dependency here), builds the `.vsix`. The file is a zip holding the manifest, `dist/extension.js`, the icon and the README. Anything listed in `.vscodeignore` is left out. Before zipping, `vsce` runs the manifest's `vscode:prepublish` script, which here makes a minified production build.

An extension's ID is `publisher.name`, so this one is `local.todo-app`. `local` is a placeholder publisher, because the extension is never published to the Marketplace.

## Why TypeScript and a bundler

VS Code runs plain JavaScript. The source is written in TypeScript because the types in `@types/vscode` catch API mistakes before anything runs. **esbuild** bundles all of `src/` into the single file `dist/extension.js`. `tsc` only checks types (`npm run typecheck`) and writes no output. The bundle leaves out `vscode` (marked *external*) because VS Code supplies it at runtime.
