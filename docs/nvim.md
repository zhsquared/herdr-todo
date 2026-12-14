# The NeoVim view

*The same lists in NeoVim, as a Tasks sidebar left of the editor, built on the picker that LazyVim's file explorer uses ([Snacks](https://github.com/folke/snacks.nvim)). Back to [README](../README.md).*

---

## Install

```bash
cd "004.Blueprint/Workflow/Herdr/Todo Application/extension.repo"
npm install                    # once: the build tools
npm run install-nvim -- --root /path/to/vault --skip-path Templates
```

What it does:

1. Builds `nvim/core.js` from `nvim/cli.ts` and `src/core/`.
2. Writes the root and skips to `~/.config/todo-app/nvim.json`.
3. Links `~/.local/share/todo-app/nvim` to this clone's `nvim/`, so a NeoVim config loads the plugin from the link and holds no path to the clone. Run again, it rewrites the options and keeps the link.

The options are the Herdr mod's ([herdr.md](herdr.md), "Options").

Then load the plugin from the link. With lazy.nvim (LazyVim), in a file under `lua/plugins/`:

```lua
local dir = vim.fn.expand("~/.local/share/todo-app/nvim")
return {
  dir = dir,
  name = "todo",
  cond = vim.uv.fs_stat(dir) ~= nil,
  cmd = "TodoTasks",
  keys = { { "<leader>T", function() require("todo").toggle() end, desc = "Tasks" } },
}
```

Without a plugin manager: `set runtimepath+=~/.local/share/todo-app/nvim`.

## Use

| To | Key | Command |
|---|---|---|
| Open the view for NeoVim's folder, or close it | `<leader>T` | `:lua require("todo").toggle()` |
| Open the view for a folder | | `:TodoTasks [folder]` |
| Open a folder, or a task's `TODO.md` at its line | Enter or a double-click | |
| Check a task off, or reopen it | `x`, or a click on its mark | |
| Switch between the folder tree and one sorted list | `v` | |
| Show every list, or the folder's again | `a` | |
| Show or hide completed tasks | `h` | |
| Read the lists again | `R` | |
| Show the `TODO.md` around a task in the editor window | `P` | |
| Filter the tasks | `/`, then type | |
| Close the view | `q` | |

- **The folder:** the view starts in the deepest listed folder holding the one it's opened for: the folder given to `:TodoTasks`, else NeoVim's folder. A folder outside the root shows every list.
- **The title:** the folder, its open tasks and how many are overdue.
- **A task:** its status mark (○ open, ◐ in progress, ✓ done, ✕ cancelled), its text, and at the right edge its priority and due date, red when overdue and yellow when due today. In the sorted list, each task also shows its folder.
- **Checking off:** as in the Herdr panel, only the task's line changes, and only while it still reads as the view shows it. A check-off adds today's `[completion:: ]`; a reopen removes it.
  - A `TODO.md` that NeoVim holds with unsaved changes gets the change in its buffer, saved with the rest.
  - Otherwise the file is written, and a buffer showing it reloads.
  - The mark changes at once, and the task moves in the sort order, or hides, when the lists are read again.
- **Edits:** every 5 seconds while the view is open, it checks the known files' change times and reads the lists again when one changed. It finds the files again every 5 minutes, and at once when NeoVim saves a `TODO.md`.

## Needs

- NeoVim with snacks.nvim's picker (LazyVim has it), tested on NeoVim 0.13.0.
- Node 18 or later on the PATH, to run `nvim/core.js`.
- GNU `find` (it uses `-printf`).

## Limits

- Filtering finds tasks in open folders only; the sorted list (`v`) has every task.

## Uninstall

Remove the plugin's spec from the NeoVim config, then:

```bash
rm -r ~/.local/share/todo-app ~/.config/todo-app/nvim.json
```

## How it's built

- `nvim/cli.ts` finds the `TODO.md` files, parses them with `src/core/`, and prints `nvim/view.ts`'s data as JSON: the folder tree with its counts, each task with its marks and its place in the one sort order, and each file's change time. `npm run build:nvim` bundles it into `nvim/core.js`, which git ignores.
- `nvim/lua/todo/init.lua` runs `core.js` with Node in the background, builds the picker's rows from its JSON, and watches the files' change times with `vim.uv.fs_stat`. The view only picks from the JSON, so what shows, in what order and how it reads come from the same code as the extension and the Herdr mod.
- `nvim/plugin/todo.lua` defines `:TodoTasks`.
- `core.js done` checks a task off or reopens it with the core's `textWithDone`, in a buffer's text sent on stdin or in the file, which it writes only if the file didn't change meanwhile.
- `test/nvim-view.test.ts` tests the JSON.
