# The Herdr mod

*The same lists in the [Herdr](https://herdr.dev) app, as a Tasks column beside the terminals. Back to [README](../README.md).*

---

## Install

Herdr must be running the first time, because the install copies Herdr's main layout.

```bash
cd "004.Blueprint/Vault/Todo Application/extension.repo"
npm install                    # once: the build tools
npm run install-herdr -- --root /path/to/vault --skip-path Templates
```

What it does:

1. Builds `herdr/core.js` from `src/core/`.
2. Copies `herdr/main.js`, `core.js` and `mod.json` to `~/.config/herdr-app/mods/todo/`.
3. The first time, clones Herdr's `main` layout to `my-main`, which Herdr switches to. Then it adds a hidden `tasks` column beside the Files and Changes panel. Run again, it only updates that column's options.

Herdr replaces its own layouts on every start, so a column added to `main` would be lost. `my-main` is yours, and Herdr never updates it. To pick up a newer `main` after a Herdr update, delete `~/.config/herdr-app/layouts/my-main.json` and run the install again.

### Options

| Option | Meaning |
|---|---|
| `--root DIR` | The folder whose `TODO.md` files are listed. Required |
| `--skip NAME` | A folder name skipped anywhere, as a `find -name` pattern. Always skipped: `node_modules`, `build`, `.obsidian`, `.trash`, `*.repo` |
| `--skip-path PATH` | A folder skipped by its path from the root |

Folders holding a `.git` are skipped too, as in the extension. A skipped folder is never entered, so nothing inside it is listed. The options are stored as the column's `props` in `my-main.json`.

## Use

| To | Keyboard or menu | Terminal |
|---|---|---|
| Show or hide the column | Ctrl+Shift+P, then **Tasks** | `herdr-app do layout.toggle '{"id":"tasks"}'` |

| Header button | What it does |
|---|---|
| **All** | Shows every list under the root instead of the focused folder's |
| **Done** | Shows done and cancelled tasks too |
| **List** / **Tree** | Switches between one sorted list and the folders as on disk |
| ↻ | Searches the root for `TODO.md` files again |

The header names the folder shown, its open tasks, and in red how many are overdue.

**Which folder:** the focused pane's folder, as the Files panel uses it (a terminal's current folder), narrowed to the deepest folder with lists under it. Outside the root, or in a space on another machine, the whole root shows.

**A task's row:** its status (○ to do, ◐ in progress, ✓ done, ✕ cancelled) and its text, with Markdown links shown as their text. Under it: the folder (in the list), the priority, the due date (red when overdue, yellow when due today) and the done date. The order is the extension's ([usage.md](usage.md), "The sidebar").

**Clicking a row** opens its `TODO.md` in a herdr-md viewer beside the focused pane, with the task's line marked. Another task in a file already open from the column focuses that viewer.

**Updates:** while the column shows, the known files are checked for edits every 5 seconds. Every 5 minutes, and on ↻, the root is searched for new or removed `TODO.md` files. Nothing runs while the column or the window is hidden.

## Needs

- The Herdr app, tested on 0.1.21 on Linux.
- GNU `find` (it uses `-printf`).
- For opening tasks: the [herdr-md](https://github.com/ryanthedev/herdr-md) mod, and its `mdh` command on the PATH for the line mark.

## Limits

- Read only: tasks are checked off in the file itself.
- Lists on this computer only.

## Uninstall

```bash
herdr-app do layout.switch '{"name":"main"}'
rm -r ~/.config/herdr-app/mods/todo ~/.config/herdr-app/layouts/my-main.json
```

## How it's built

- `herdr/core.ts` re-exports `src/core/`. `npm run build:herdr` bundles it into `herdr/core.js`, an ES module that git ignores, so the mod parses, rolls up and sorts tasks exactly as the extension does.
- `herdr/main.js` is the column, in plain JavaScript on Herdr's gpui-kit, as Herdr's own mods are written. Herdr's guide to mods is `~/.config/herdr-app/AGENTS.md`.
- `herdr-app check ~/.config/herdr-app/mods/todo` loads and renders the installed mod.
