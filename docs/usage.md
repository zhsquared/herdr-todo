# Using the extension

*How to write tasks, what the sidebar shows, and what you can change. Back to [README](../README.md).*

---

## Where tasks go

Any folder can have a file named `TODO.md`. The extension reads only files with that exact name. You can change the name with the `todoApp.fileName` setting.

Two kinds of folder are skipped:

- folders that are their own git repo (they contain a `.git`)
- folders matched by the `todoApp.exclude` setting

## Writing a task

```markdown
- [ ] Email Kobilarov about research #research [priority:: high] [due:: 2026-10-01]
```

| Part | How to write it |
|---|---|
| Status | `[ ]` to do · `[/]` in progress · `[x]` done · `[-]` cancelled · `[c]` skipped |
| Due date | `[due:: YYYY-MM-DD]` |
| Priority | `[priority:: highest]`, `high`, `medium`, `low` or `lowest` (leave it out for normal) |
| Tags | `#anything`, as many as you like |
| Done date | `[completion:: YYYY-MM-DD]`. Added for you when you check a task off in the sidebar |

Lines inside ```` ``` ```` code blocks are ignored, so Obsidian `tasks` query blocks never show up as tasks. Any other text in the file (headings, notes) is left alone.

## The sidebar

Click the checklist icon in the Activity Bar, the strip of icons on the far left. The number on the icon counts tasks that are overdue or due today.

| Button (top of the view) | What it does |
|---|---|
| List / tree icon | Switch between **tree** (folders as they are on disk) and **list** (one sorted list of everything) |
| Eye | Show or hide completed tasks |
| Clear | Leave a single-folder view and show everything again. It appears only when you're viewing one folder |
| Refresh | Rescan every `TODO.md` |
| Collapse all | Collapse the tree |

| On a row | What happens |
|---|---|
| Click a task's text | Opens its `TODO.md` at that line |
| Click a task's checkbox | Marks it done (adding today's completion date) or reopens it. The file is saved right away |
| Hover a folder, then click the filter icon | Shows a sorted list of everything under that folder |
| ⚠ icon | Overdue |
| Calendar icon | Due today |

In the Explorer, right-clicking any folder and choosing **Show Tasks for This Folder** does the same as the filter icon.

**Sort order:** open tasks come before closed ones. Open tasks are sorted by due date (tasks with no due date go last), then by priority, then by their order in the file. Closed tasks show the most recently finished first.

## Commands

Open the Command Palette with ⇧⌘P and type "Todo":

| Command | Same as |
|---|---|
| Todo: Refresh | the refresh button |
| Todo: Show as Sorted List / Todo: Show as Folder Tree | the list/tree button |
| Todo: Show Completed / Todo: Hide Completed | the eye button |
| Todo: Show All Folders | the clear button |

The extension doesn't add any keyboard shortcuts of its own. To give the sidebar one, open ⇧⌘P → **Preferences: Open Keyboard Shortcuts (JSON)** and add a line like this (pick a key that isn't already taken):

```json
{ "key": "ctrl+alt+shift+t", "command": "workbench.view.extension.todoApp" }
```

## Settings

Set these in a workspace's `.vscode/settings.json` (the vault has one) or in your user settings (⌘, and search "todoApp"):

| Setting | Default | Meaning |
|---|---|---|
| `todoApp.fileName` | `TODO.md` | Name of the to-do file in each folder |
| `todoApp.exclude` | `**/node_modules/**`, `**/build/**`, `**/.obsidian/**`, `**/.trash/**` | Folders never scanned (globs relative to the workspace) |
| `todoApp.skipGitRepos` | `true` | Skip folders that contain a `.git` |
| `todoApp.completedDays` | `0` | When completed tasks are shown, only show those finished in the last N days (`0` shows all) |
| `todoApp.hideEmptyFolders` | `true` | Hide folders with nothing to show below them |
| `todoApp.setDoneDate` | `true` | Add `[completion:: …]` when a task is checked off |

The vault's `.vscode/settings.json` replaces the default exclude list with its own, which adds `Templates/**`, `lost+found/**` and `**/kicad-footprints-master/**`.

The list/tree choice and the eye toggle are remembered per workspace by VS Code. They aren't settings.

## Obsidian

The same files work in Obsidian with the Tasks plugin, as long as its task format is set to **Dataview**, which is already the case in this vault. A task checked off in either tool shows as done in the other once the file saves.
