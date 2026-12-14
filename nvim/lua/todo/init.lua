-- The Tasks view: every TODO.md under the vault's root, read by todo-app's core (core.js, run with
-- Node), in a Snacks picker beside the editor, as a folder tree or one sorted list.
local M = {}

-- The plugin's folder, which holds core.js: three levels up from lua/todo/init.lua.
local PLUGIN = vim.fn.fnamemodify(debug.getinfo(1, "S").source:sub(2), ":h:h:h")
local STAT_MS, SCAN_S = 5000, 300

M.opts = {
  -- Written by todo-app's `npm run install-nvim`: { root, skip, skipPaths }.
  config = (vim.env.XDG_CONFIG_HOME or vim.fn.expand("~/.config")) .. "/todo-app/nvim.json",
}

local state = {
  data = nil, -- the last output of core.js
  loading = false,
  scanned = 0, -- os.time() of the last read
  folder = nil, -- the folder the view was opened for
  all = false,
  done = false,
  list = false,
  expanded = {}, -- folder path -> true
  picker = nil,
  timer = nil,
}

-- A colorscheme clears every highlight group, so the links are set again after each one.
local function link_highlights()
  for name, link in pairs({
    TodoFolder = "Directory",
    TodoChevron = "Comment",
    TodoMeta = "Comment",
    TodoLate = "DiagnosticError",
    TodoToday = "DiagnosticWarn",
    TodoText = "Normal",
    TodoClosed = "Comment",
  }) do
    vim.api.nvim_set_hl(0, name, { link = link, default = true })
  end
end
link_highlights()

local function notify(msg)
  vim.notify("Tasks: " .. msg, vim.log.levels.ERROR)
end

-- Reads every list again with core.js, then calls on_done.
local function load(on_done)
  if state.loading then
    return
  end
  if vim.fn.filereadable(M.opts.config) == 0 then
    return notify("no " .. M.opts.config .. "; run `npm run install-nvim` in todo-app")
  end
  state.loading = true
  local ok, err = pcall(vim.system, { "node", PLUGIN .. "/core.js", M.opts.config }, { text = true }, function(r)
    vim.schedule(function()
      state.loading = false
      local decoded, data = pcall(vim.json.decode, r.stdout or "")
      if not decoded or type(data) ~= "table" or data.error then
        local msg = decoded and type(data) == "table" and data.error or vim.trim(r.stderr or "")
        return notify(msg ~= "" and msg or "core.js failed")
      end
      state.data, state.scanned = data, os.time()
      if on_done then
        on_done()
      end
    end)
  end)
  if not ok then
    state.loading = false
    notify("Node didn't start: " .. tostring(err))
  end
end

-- The change time in the form core.js writes it.
local function stamp(path)
  local st = vim.uv.fs_stat(path)
  return st and (st.mtime.sec .. "." .. st.mtime.nsec)
end

local function changed()
  for file, known in pairs(state.data.files) do
    if stamp(state.data.root .. "/" .. file) ~= known then
      return true
    end
  end
  return false
end

-- The deepest listed folder holding the view's folder; the whole root for All or a folder outside it.
local function scope()
  local node, root = state.data.tree, state.data.root
  local folder = state.folder or ""
  if state.all or (folder ~= root and folder:sub(1, #root + 1) ~= root .. "/") then
    return node
  end
  for part in folder:sub(#root + 2):gmatch("[^/]+") do
    local next_node
    for _, child in ipairs(node.children) do
      if child.name == part then
        next_node = child
        break
      end
    end
    if not next_node then
      break
    end
    node = next_node
  end
  return node
end

local function shown(entry)
  return entry.shown[state.done and 2 or 1]
end

-- core.js indexes its tasks from 0.
local function task_at(i)
  return state.data.tasks[i + 1]
end

local function task_item(items, task, depth, where)
  items[#items + 1] = {
    text = table.concat({ task.text, where or "", task.meta }, " "),
    file = state.data.root .. "/" .. task.file,
    pos = { task.line + 1, 0 },
    task = task,
    depth = depth,
    where = where,
  }
end

-- Folders as they are on disk: a folder's own tasks first, then its subfolders.
local function tree_items(node, depth, items)
  for _, i in ipairs(node.tasks) do
    if shown(task_at(i)) then
      task_item(items, task_at(i), depth)
    end
  end
  for _, child in ipairs(node.children) do
    if shown(child) then
      items[#items + 1] = { text = child.name, folder = child, depth = depth }
      if state.expanded[child.path] then
        tree_items(child, depth + 1, items)
      end
    end
  end
  return items
end

-- Every task below the folder in the one sort order, each with its folder from there.
local function list_items(node)
  local tasks = {}
  local function walk(n)
    for _, i in ipairs(n.tasks) do
      if shown(task_at(i)) then
        tasks[#tasks + 1] = task_at(i)
      end
    end
    for _, child in ipairs(n.children) do
      walk(child)
    end
  end
  walk(node)
  table.sort(tasks, function(a, b)
    return a.rank < b.rank
  end)
  local strip = node.path == "" and 1 or #node.path + 2
  local items = {}
  for _, task in ipairs(tasks) do
    task_item(items, task, 0, task.folder:sub(strip))
  end
  return items
end

local function items()
  if not state.data then
    return {}
  end
  return state.list and list_items(scope()) or tree_items(scope(), 0, {})
end

local function title()
  if not state.data then
    return "Tasks: reading"
  end
  local node = scope()
  local name = node.path == "" and vim.fn.fnamemodify(state.data.root, ":t") or node.name
  local late = node.overdue > 0 and (" · %d overdue"):format(node.overdue) or ""
  return ("Tasks · %s · %d%s"):format(name, node.open, late)
end

local function format(item)
  local ret = { { string.rep("  ", item.depth) } }
  if item.folder then
    local f = item.folder
    ret[#ret + 1] = { state.expanded[f.path] and "▾ " or "▸ ", "TodoChevron" }
    ret[#ret + 1] = { f.name, "TodoFolder" }
    local late = f.overdue > 0 and (" · %d overdue"):format(f.overdue) or ""
    ret[#ret + 1] = { ("  %d%s"):format(f.open, late), f.overdue > 0 and "TodoLate" or "TodoMeta" }
    return ret
  end
  local t = item.task
  ret[#ret + 1] = { t.glyph .. " ", t.open and "TodoText" or "TodoClosed" }
  ret[#ret + 1] = { t.text, t.open and "TodoText" or "TodoClosed" }
  if item.where and item.where ~= "" then
    ret[#ret + 1] = { "  " .. item.where, "TodoMeta" }
  end
  if t.meta ~= "" then
    -- At the right edge, over the end of a long task, so the dates stay in view.
    local hl = t.tone == "late" and "TodoLate" or t.tone == "today" and "TodoToday" or "TodoMeta"
    ret[#ret + 1] = { col = 0, virt_text = { { " " .. t.meta, hl } }, virt_text_pos = "right_align", hl_mode = "combine" }
  end
  return ret
end

-- Draws the items again, keeping the cursor where it is.
local function refresh(picker)
  if picker.closed then
    return
  end
  picker.title = title()
  picker.list:set_target()
  picker:find()
end

local function stop_timer()
  if state.timer then
    state.timer:stop()
    state.timer:close()
    state.timer = nil
  end
end

-- While the view is open: reads the lists again when a known file changed, and every 5 minutes
-- for lists added or removed.
local function start_timer()
  stop_timer()
  state.timer = vim.uv.new_timer()
  state.timer:start(STAT_MS, STAT_MS, vim.schedule_wrap(function()
    local picker = state.picker
    if not picker or picker.closed then
      return stop_timer()
    end
    if state.data and not state.loading and (os.time() - state.scanned >= SCAN_S or changed()) then
      load(function()
        refresh(picker)
      end)
    end
  end))
end

local function toggle(key)
  return function(picker)
    state[key] = not state[key]
    refresh(picker)
  end
end

-- Checks the task off with today's date, or reopens it, through the core: in its buffer when
-- NeoVim holds it with unsaved changes (the change then waits for a save there), else in its file.
local function set_done(picker, item)
  local task = item and item.task
  if not task then
    return
  end
  local path = state.data.root .. "/" .. task.file
  local req = { file = path, line = task.line, raw = task.raw, done = task.open }
  local buf = vim.fn.bufnr(path)
  local lines
  if buf ~= -1 and vim.bo[buf].modified then
    lines = vim.api.nvim_buf_get_lines(buf, 0, -1, false)
    req.text = table.concat(lines, "\n")
  end
  local cmd = { "node", PLUGIN .. "/core.js", "done" }
  local ok, err = pcall(vim.system, cmd, { stdin = vim.json.encode(req), text = true }, function(r)
    vim.schedule(function()
      local decoded, res = pcall(vim.json.decode, r.stdout or "")
      if not decoded or type(res) ~= "table" or res.error then
        local msg = decoded and type(res) == "table" and res.error or vim.trim(r.stderr or "")
        return notify("not saved: " .. (msg ~= "" and msg or "core.js failed"))
      end
      if res.text then
        -- Only the task's line changed, so only that line is set, keeping the buffer's undo and marks.
        for i, line in ipairs(vim.split(res.text, "\n", { plain = true })) do
          if lines[i] ~= line then
            vim.api.nvim_buf_set_lines(buf, i - 1, i, false, { line })
            break
          end
        end
      elseif buf ~= -1 then
        vim.cmd.checktime(buf)
      end
      -- Shown at once; reading the lists again then places it in the sort order, or hides it.
      task.open = not task.open
      task.glyph = task.open and "○" or "✓"
      refresh(picker)
      load(function()
        refresh(picker)
      end)
    end)
  end)
  if not ok then
    notify("Node didn't start: " .. tostring(err))
  end
end

-- A click on a task's mark checks it off or reopens it. The click's row is read from the mouse,
-- since the list's cursor follows a click only after this runs.
local function click(picker)
  local pos = vim.fn.getmousepos()
  if pos.winid ~= picker.list.win.win then
    return
  end
  local item = picker.list:get(picker.list:row2idx(pos.winrow))
  if not (item and item.task) then
    return
  end
  local text = vim.api.nvim_buf_get_lines(picker.list.win.buf, pos.line - 1, pos.line, false)[1] or ""
  local at = text:find(item.task.glyph, 1, true)
  if not (at and pos.column >= at and pos.column < at + #item.task.glyph) then
    return
  end
  -- A double-click's second click on the same mark would undo the first.
  local key, now = item.task.file .. ":" .. item.task.line, vim.uv.now()
  if state.clicked and state.clicked.key == key and now - state.clicked.at < 500 then
    return
  end
  state.clicked = { key = key, at = now }
  set_done(picker, item)
end

--- Opens the view for a folder (NeoVim's folder by default), or focuses it.
---@param folder? string
function M.open(folder)
  local snacks = rawget(_G, "Snacks")
  if not (snacks and snacks.picker) then
    return notify("the view needs snacks.nvim's picker")
  end
  state.folder = vim.fn.fnamemodify(folder or vim.fn.getcwd(), ":p"):gsub("/$", "")
  if state.picker and not state.picker.closed then
    state.picker:focus()
    return refresh(state.picker)
  end
  state.picker = snacks.picker.pick({
    source = "todo_tasks",
    title = title(),
    finder = items,
    format = format,
    show_empty = true,
    focus = "list",
    auto_close = false,
    jump = { close = false },
    -- Kept in the tree's order until something is typed.
    matcher = { sort_empty = false },
    layout = { preset = "sidebar", hidden = { "preview" }, layout = { width = 0.4, min_width = 40 } },
    confirm = function(picker, item)
      if item and item.folder then
        state.expanded[item.folder.path] = not state.expanded[item.folder.path] or nil
        return refresh(picker)
      end
      if item then
        picker:action("jump")
      end
    end,
    actions = {
      todo_list = toggle("list"),
      todo_all = toggle("all"),
      todo_done = toggle("done"),
      todo_reload = function(picker)
        load(function()
          refresh(picker)
        end)
      end,
      todo_check = function(picker, item)
        set_done(picker, item)
      end,
      todo_click = click,
    },
    win = {
      list = {
        keys = {
          ["v"] = "todo_list",
          ["a"] = "todo_all",
          ["h"] = "todo_done",
          ["R"] = "todo_reload",
          ["P"] = "toggle_preview",
          ["x"] = "todo_check",
          ["<LeftRelease>"] = "todo_click",
        },
      },
    },
    on_close = function()
      state.picker = nil
      stop_timer()
    end,
  })
  start_timer()
  if not state.data or os.time() - state.scanned >= SCAN_S then
    load(function()
      if state.picker then
        refresh(state.picker)
      end
    end)
  end
end

--- Closes the view if it's open, else opens it for NeoVim's folder.
function M.toggle()
  if state.picker and not state.picker.closed then
    return state.picker:close()
  end
  M.open()
end

---@param opts? { config?: string }
function M.setup(opts)
  M.opts = vim.tbl_extend("force", M.opts, opts or {})
end

local group = vim.api.nvim_create_augroup("todo_tasks", { clear = true })
vim.api.nvim_create_autocmd("ColorScheme", { group = group, callback = link_highlights })

-- A list saved here shows at once instead of at the next check.
vim.api.nvim_create_autocmd("BufWritePost", {
  group = group,
  pattern = "TODO.md",
  callback = function()
    if state.picker and not state.picker.closed then
      load(function()
        refresh(state.picker)
      end)
    end
  end,
})

return M
