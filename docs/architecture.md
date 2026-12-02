# How this extension works

*The code, and what happens step by step when you use it. For the general idea of extensions, see [vscode-extensions.md](vscode-extensions.md). Back to [README](../README.md).*

---

## The rule everything follows

> Every task is one line in one `TODO.md`. The sidebar is a live view of those lines. Nothing is copied or cached anywhere else.

## Modules

```
src/
├── extension.ts     wires it together: tree view, commands, badge, settings listener
├── config.ts        reads the todoApp.* settings
├── model.ts         finds, parses and watches every TODO.md
├── tree.ts          turns the model into sidebar rows (tree and list modes)
├── writer.ts        edits a line safely (check off / reopen)
└── core/            pure logic with no `vscode` import, unit-tested in plain Node
    ├── task.ts      parse a line; change its status or one field in place
    ├── sort.ts      the one sort order
    ├── rollup.ts    folder tree, counts, what's visible
    ├── paths.ts     relative paths, glob matching
    └── dates.ts     today, "Oct 1" labels, day differences
```

**Why `core/` has no `vscode` import:** the tests run in plain Node in milliseconds (`npm test`) without launching VS Code. The same logic could also be reused later by a web app or a command-line tool.

## What happens when…

### VS Code starts

1. `onStartupFinished` fires, and VS Code calls `activate()` in `extension.ts`.
2. `TaskModel.start()` in `model.ts` finds every `**/TODO.md` that isn't excluded. It skips a file if any folder between the workspace root and the file contains a `.git`. It parses each remaining file and stores the tasks in a map keyed by relative path.
3. The model fires `onDidChange`, which triggers `sync()`:
   - `tree.refresh()` builds the folder tree with `core/rollup.buildTree`
   - the badge, the view's description and the context keys behind the toolbar buttons are updated
4. VS Code calls `tree.getChildren()` and `tree.getTreeItem()` to draw the rows.

### You type in a `TODO.md`

`onDidChangeTextDocument` fires. The model re-parses that one file from the editor's text, including unsaved changes. It waits 150 ms for typing to pause, then the sidebar redraws.

### Syncthing or Obsidian changes a file

The file watcher on `**/TODO.md` fires. The model re-reads the file, from disk or from the editor if it's open, and the sidebar redraws. New and deleted `TODO.md` files are handled the same way.

### You click a checkbox

1. `onDidChangeCheckboxState` fires, and `writer.setDone()` runs.
2. The new line is worked out in `core/task.ts`:
   - `withStatus` swaps the single status character
   - `withField` adds or removes `[completion:: …]`
   - nothing else on the line changes, so Obsidian never sees a reshuffled line
3. `replaceLine()` checks that the line in the file still matches the line the sidebar was drawn from.
   - If it doesn't (the file changed underneath), it looks for the line by content.
   - If the line is gone or appears twice, nothing is written and you get a warning.
4. The edit goes through a `WorkspaceEdit`, which is VS Code's own edit system, so any open editor updates too. Then the file is saved, unless you already had unsaved changes in it; in that case it's left for you to save.
5. The edit fires `onDidChangeTextDocument`. The model re-parses the file and the sidebar redraws from it. **The file is always the source of truth.**

## Rules worth knowing

| Rule | Where | Why |
|---|---|---|
| Only files named `TODO.md` are read | `model.ts` | Keeps READMEs, templates and notes out |
| Folders that are git repos are skipped | `model.ts` → `accepts()` | About 10 code repos in the vault hold thousands of README checklists. It also keeps this extension's own sample vault out |
| Lines in code blocks are ignored | `core/task.ts` → `parseFile` | Obsidian `tasks` query blocks aren't tasks |
| Unknown status symbols count as open | `core/task.ts` | Same behaviour as Obsidian Tasks |
| New fields are inserted in Tasks' order | `core/task.ts` → `withField` | So Obsidian doesn't rewrite lines this extension wrote |
| One sort function for everything | `core/sort.ts` | Tree, list and badge always agree |
| Mode and show-completed are remembered per workspace | `extension.ts` (`workspaceState`) | Stored by VS Code; not synced and not in settings files |
| The sidebar redraws every hour | `extension.ts` | "Overdue" and "today" change at midnight even when no file does |

## Tests

| File | Covers |
|---|---|
| `test/task.test.ts` | Parsing, statuses, fields, tags, edits, and a round trip of every line in `test/fixtures/task-lines.md` |
| `test/sort.test.ts` | The sort order |
| `test/rollup.test.ts` | Folder tree, counts, visibility, glob matching |

The VS Code side (`model.ts`, `tree.ts`, `writer.ts`, `extension.ts`) has no automated tests. It's checked by hand in the Extension Development Host ([develop.md](develop.md)).
