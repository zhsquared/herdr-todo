# Build, install, update, uninstall

*Making the extension permanent in VS Code, and on other machines. Back to [README](../README.md).*

---

## Why install at all

F5 loads the extension into a temporary window that disappears when you close it. To have it in every VS Code window, including after a restart, it has to be **installed**. VS Code copies the packaged `.vsix` into its extensions folder and loads it every time it starts.

| OS | Where installed extensions live |
|---|---|
| macOS, Linux | `~/.vscode/extensions/local.todo-app-<version>/` |
| Windows | `%USERPROFILE%\.vscode\extensions\local.todo-app-<version>\` |

## The `code` command

All the terminal steps use VS Code's command-line tool, `code`.

| OS | How to get it |
|---|---|
| macOS | In VS Code: ⇧⌘P → **Shell Command: Install 'code' command in PATH**. Or in a terminal: `echo 'export PATH="$PATH:/Applications/Visual Studio Code.app/Contents/Resources/app/bin"' >> ~/.zshrc`, then open a new terminal |
| Windows | Added to PATH when VS Code is installed. Open a new terminal |
| Linux | On PATH when VS Code is installed from the .deb, .rpm or snap |

Check it with `code --version`.

`npm run install-local` works on macOS even without `code` on PATH, because `scripts/install.mjs` falls back to the copy inside the app. To point it at a different CLI, set `VSCODE_CLI`, for example `VSCODE_CLI=code-server`.

## Install

| | Steps |
|---|---|
| **Terminal** | `npm run install-local` |
| **Terminal, by hand** | `npm run package`, then `code --install-extension todo-app-0.1.0.vsix --force` |
| **UI** | `npm run package`. Then open the Extensions view (⇧⌘X), click the **…** menu at the top of the view, choose **Install from VSIX…**, and pick `todo-app-<version>.vsix` |

Then reload any windows that are already open: ⇧⌘P → **Developer: Reload Window**, or quit and reopen VS Code.

## Update after changing code

1. **Bump the version** (optional, but it makes it obvious which build you're running):
   ```bash
   npm version patch --no-git-tag-version     # 0.1.0 → 0.1.1
   ```
   Reinstalling the same version also works, because the install uses `--force`.
2. **Install:** `npm run install-local`, or use **Install from VSIX…** and pick the new file.
3. **Reload** open windows.

## Check what's installed

| | Steps |
|---|---|
| **Terminal** | `code --list-extensions --show-versions \| grep todo` prints `local.todo-app@0.1.0` |
| **UI** | Extensions view (⇧⌘X), then search **Todo (folder lists)** |

## Uninstall

| | Steps |
|---|---|
| **Terminal** | `npm run uninstall-local`, or `code --uninstall-extension local.todo-app` |
| **UI** | Extensions view (⇧⌘X) → **Todo (folder lists)** → gear icon → **Uninstall**, then reload |

Uninstalling leaves these behind:

- your `TODO.md` files, which are plain Markdown and are never touched
- any `todoApp.*` lines in settings files, which are harmless and can be deleted
- the remembered view mode, which VS Code keeps in its own workspace storage

## Other machines

The `.vsix` is a single file of about 10 KB. Syncthing syncs it with the vault (it's not ignored). A machine only needs VS Code to install it; Node is needed only to build it.

| Where | Install | Uninstall |
|---|---|---|
| Windows (PowerShell) | `code --install-extension "<path>\todo-app-0.1.0.vsix"` | `code --uninstall-extension local.todo-app` |
| Linux | `code --install-extension "<path>/todo-app-0.1.0.vsix"` | `code --uninstall-extension local.todo-app` |
| code-server (VS Code in a browser) | `code-server --install-extension todo-app-0.1.0.vsix` | `code-server --uninstall-extension local.todo-app` |

The vault's `.vscode/settings.json`, which holds `todoApp.exclude`, syncs along with the vault.

## What `npm run package` does

1. `npm run typecheck`
2. `npm test`
3. `vsce package`:
   - runs `vscode:prepublish` (a minified build into `dist/`)
   - zips the manifest, `dist/`, `media/` and the README into `todo-app-<version>.vsix`, leaving out everything in `.vscodeignore`

It passes three flags to `vsce package`:

- `--allow-missing-repository` and `--skip-license`, because the extension is never published
- `--no-rewrite-relative-links`, so the README's links to `docs/` don't need a public URL

## Troubleshooting

| Symptom | Fix |
|---|---|
| No checklist icon | Reload the window. Check it's installed (see above) |
| The icon is there but says "No tasks yet" | The open folder has no `TODO.md` files, or they're excluded or inside a git repo. Try **Todo: Refresh** |
| Code changes don't show up | You're running the installed copy. Package and install again, then reload |
| `code: command not found` | See [The `code` command](#the-code-command) |
