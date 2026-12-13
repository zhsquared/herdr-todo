# Developing

*Running, testing and debugging while you change the code. Installing for daily use is in [install.md](install.md). Back to [README](../README.md).*

---

## Prerequisites

| Tool | Check | Notes |
|---|---|---|
| Node.js 22 or newer | `node --version` | This Mac has v23.6 |
| npm | `npm --version` | Comes with Node |
| VS Code | `code --version` | If `code` isn't found, see [install.md → The `code` command](install.md#the-code-command) |
| git | `git --version` | |

## First time on a machine

```bash
cd "004.Blueprint/Workflow/Herdr/Todo Application/extension.repo"
npm install
```

On a machine that syncs the vault with Syncthing, first add the same ignore lines that this Mac has in the vault's `.stignore`. That keeps `node_modules`, `dist`, `out` and `.git` local to each machine. Ignore patterns are not synced, so each machine needs its own copy.

## Everyday commands

Run the terminal commands from the `extension/` folder. In VS Code, open that folder on its own (**File → Open Folder…**, or `code .` from the terminal) so F5 and the tasks work.

| Task | Terminal | Keyboard / UI |
|---|---|---|
| Run the unit tests | `npm test` | ⇧⌘P → **Tasks: Run Test Task** |
| Check types | `npm run typecheck` | Errors appear in the Problems panel (⇧⌘M) as you type |
| Build once | `npm run build` | ⇧⌘B |
| Rebuild on every save | `npm run watch` (leave it running) | — |
| Try it on the sample vault | `code --extensionDevelopmentPath="$PWD" --disable-extensions --new-window test/fixtures/vault` | F5, then pick **Run: sample vault** |
| Try it on the real vault | `code --extensionDevelopmentPath="$PWD" --disable-extensions --new-window ../../../../..` | F5, then pick **Run: Consciousness vault** |
| Reload after a code change | Build, then close that window and run the same command again | ⇧⌘F5 |
| Stop | Close the window | ⇧F5 |

Notes:

- **The terminal launch doesn't build.** Run `npm run build` (or keep `npm run watch` running) first. F5 builds for you.
- **The terminal launch has no debugger,** so breakpoints won't stop. Use F5 when you need to debug.
- **`--disable-extensions`** turns off your other extensions, including the *installed* copy of this one, in the test window. That way you see only the version you're working on.

## Debugging

- **Breakpoints:** start with F5 and set them in `src/*.ts`. Source maps connect `dist/extension.js` back to the TypeScript.
- **`console.log`** output appears in the **Debug Console** of the window you pressed F5 in.
- **Errors in the test window:** ⇧⌘P → **Developer: Toggle Developer Tools** → Console. Or open the Output panel (⇧⌘U) and choose **Extension Host**.

## Adding a feature

1. **Logic first.** Put it in `src/core/` with a test in `test/`, then run `npm test`.
2. **Connect it to VS Code.** Declare it in `package.json` under `contributes` (a command, button or setting), then handle it in `src/extension.ts` or the relevant module.
3. Run `npm run typecheck`.
4. Try it in the test window (F5 or the terminal command above).
5. Install it for daily use: [install.md → Update after changing code](install.md#update-after-changing-code).

**Testing a line Obsidian wrote:** paste it into `test/fixtures/task-lines.md` and run `npm test`. Every line in that file must parse, and a no-op edit must leave it unchanged.

## Git

The repo is local only: branch `master`, no commits and no remote yet. `.gitignore` leaves out `node_modules/`, `dist/`, `out/` and `*.vsix`.

When it's time to share it, for example through Gitea:

```bash
git add -A && git commit -m "Todo extension 0.1.0"
git remote add origin <gitea-repo-url>
git push -u origin master
```

None of that has been done yet.
