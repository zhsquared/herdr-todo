# The Herdr mod

*The same lists in the [Herdr](https://herdr.dev) app, as a Tasks panel beside Files and Changes. Back to [README](../README.md).*

---

## Install

Herdr must be running the first time, because the install copies Herdr's main layout and tab strip.

```bash
cd "004.Blueprint/Workflow/Herdr/Todo Application/extension.repo"
npm install                    # once: the build tools
npm run install-herdr -- --root /path/to/vault --skip-path Templates
```

What it does:

1. Builds `herdr/core.js` from `src/core/`.
2. Copies `herdr/main.js`, `core.js`, `mod.json` and `tasks.svg` to `~/.config/herdr-app/mods/todo/`.
3. The first time, clones Herdr's `main` layout to `my-main`, which Herdr switches to, and Herdr's tab strip `sheet-tabs` to `my-sheet-tabs`, with four edits that add the Tasks button after Files and Changes.
4. Adds Tasks to the side panel in `my-main`, beside Files and Changes, and points the layout at `my-sheet-tabs`. Run again, it only updates the Tasks block's options.

Herdr replaces its own layouts and mods on every start, so changes go into copies: Herdr's guide makes them with `layout.clone` and `mod.clone`, as shared layouts on herdr.dev do. The copies are yours, and Herdr never updates them. To pick up newer ones after a Herdr update, delete `~/.config/herdr-app/layouts/my-main.json` and `~/.config/herdr-app/mods/my-sheet-tabs`, then run the install again. If Herdr's tab strip changed where the edits go, the install stops and names the line it couldn't find.

### Options

| Option | Meaning |
|---|---|
| `--root DIR` | The folder whose `TODO.md` files are listed. Required |
| `--skip NAME` | A folder name skipped anywhere, as a `find -name` pattern. Always skipped: `node_modules`, `build`, `.obsidian`, `.trash`, `*.repo` |
| `--skip-path PATH` | A folder skipped by its path from the root |

Folders holding a `.git` are skipped too, as in the extension. A skipped folder is never entered, so nothing inside it is listed. The options are stored as the Tasks block's `props` in `my-main.json`.

## Use

| To | Keyboard or menu | Terminal |
|---|---|---|
| Show Tasks | The **Tasks** button at the top right, after Files and Changes | `herdr-app do layout.select '{"stack":"panel-body","child":"todo"}'`, then `herdr-app do layout.show '{"id":"panel"}'` |
| Hide it | The **Tasks** button again | `herdr-app do layout.hide '{"id":"panel"}'` |

Tasks, Files and Changes share the side panel, one at a time, and each space remembers which was open.

| Header button | What it does |
|---|---|
| **All** | Shows every list under the root instead of the focused folder's |
| **Done** | Shows done and cancelled tasks too |
| **List** / **Tree** | Switches between one sorted list and the folders as on disk |
| ↻ | Searches the root for `TODO.md` files again |

The header names the folder shown, its open tasks, and in red how many are overdue.

**Which folder:** the focused pane's folder, as the Files panel uses it (a terminal's current folder), narrowed to the deepest folder with lists under it. Outside the root, or in a space on another machine, the whole root shows.

**A task's row:** its status (○ to do, ◐ in progress, ✓ done, ✕ cancelled) and its text, with Markdown links shown as their text. Under it: the folder (in the list), the priority, the due date (red when overdue, yellow when due today) and the done date. The order is the extension's ([usage.md](usage.md), "The sidebar").

**Clicking a task's mark** (○ ◐ ✓ ✕) checks it off with today's completion date, or reopens a done or cancelled task, as the extension's checkbox does. Only that line changes, and only if it still reads as the panel shows it: a line that moved is found again by its text, and one that changed or appears twice is left alone, with a red note under the header (click the note to close it). The save also stops if the file changes while it's being written.

**Clicking a task's text** opens its `TODO.md` in the tab's NeoVim with the cursor on the task's line. That's the NeoVim the Files panel opens files in, through its socket `$XDG_RUNTIME_DIR/nvim-herdr-<tab>.sock`; with none open, a new one starts beside the focused pane. Unsaved changes in it are kept. In a terminal: `nvim +<line> <file>`.

**Updates:** while Tasks shows, the known files are checked for edits every 5 seconds. Every 5 minutes, and on ↻, the root is searched for new or removed `TODO.md` files. Nothing runs while Tasks or the window is hidden.

## Needs

- The Herdr app, tested on 0.1.21 on Linux.
- GNU `find` (it uses `-printf`).
- For opening tasks: NeoVim (`nvim`) on the PATH.

## Limits

- Lists on this computer only.

## Uninstall

```bash
herdr-app do layout.switch '{"name":"main"}'
rm -r ~/.config/herdr-app/mods/todo ~/.config/herdr-app/mods/my-sheet-tabs ~/.config/herdr-app/layouts/my-main.json
```

## How it's built

- `herdr/core.ts` re-exports `src/core/`. `npm run build:herdr` bundles it into `herdr/core.js`, an ES module that git ignores, so the mod parses, rolls up and sorts tasks exactly as the extension does.
- `herdr/main.js` is the panel and `herdr/tasks.svg` its button's icon. `main.js` is written in plain JavaScript on Herdr's gpui-kit, as Herdr's own mods are written. Herdr's guide to mods is `~/.config/herdr-app/AGENTS.md`.
- `herdr-app check ~/.config/herdr-app/mods/todo` loads and renders the installed mod.
