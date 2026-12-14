// The Tasks panel: every TODO.md under props.root, as a folder tree or one sorted list,
// for the focused folder or for all of the root.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, readTextFile, writeTextFile, theme, props, layout, window, checking, spaces, panes, focused, run } from "herdr";
import { allTasks, buildTree, compareTasks, countTasks, isFolderVisible, isOpen, isTaskVisible, parseFile, shortDate, textWithDone, todayISO } from "./core.js";

// Folder names skipped anywhere under the root, as find -name patterns; props.skip adds more.
const SKIP = ["node_modules", "build", ".obsidian", ".trash", "*.repo"];
const STAT_MS = 5000, SCAN_MS = 300000;
const GLYPH = { TODO: "○", IN_PROGRESS: "◐", DONE: "✓", CANCELLED: "✕" };
// $XDG_RUNTIME_DIR, read once: NeoVim's sockets go there, inside the 108-character limit on a socket's path.
let runtime = null;
// Markdown links show as their text.
const plain = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

function load(key, fallback) {
  try { return localStorage.getItem(`todo.${key}`) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(`todo.${key}`, value); } catch {}
}

// Whether the layout node with this id shows: nothing above it hidden, and it the chosen child of each stack above it.
function showing(node, id) {
  if (!node || node.hidden) return false;
  if (node.id === id) return true;
  const children = node.children ?? [], active = node.active ?? children[0]?.id;
  return (node.type === "stack" ? children.filter(child => child.id === active) : children).some(child => showing(child, id));
}

// Each TODO.md under root with its change time, keyed by its root-relative path.
async function findFiles(root, skip, skipPaths) {
  const prune = [...skip.flatMap(name => ["-o", "-name", name]), ...skipPaths.flatMap(path => ["-o", "-path", `${root}/${path}`])].slice(1);
  // -prune stops find before it enters a folder, so nothing inside a skipped one is ever listed.
  const r = await exec("find", [root, ...(prune.length ? ["(", ...prune, ")", "-prune", "-o"] : []),
    "-name", ".git", "-printf", "g\t%P\n", "-prune", "-o", "-type", "f", "-name", "TODO.md", "-printf", "f\t%T@\t%P\n"], { timeout: 60000 });
  if (r.code !== 0 && !r.stdout) throw new Error(r.stderr || "find failed");
  const repos = [], files = new Map();
  for (const line of r.stdout.split("\n")) {
    const [kind, a, b] = line.split("\t");
    if (kind === "g") repos.push(a === ".git" ? "" : a.slice(0, -"/.git".length));
    else if (kind === "f") files.set(b, a);
  }
  // A folder holding .git is a project of its own, so its lists stay out, as in the extension.
  for (const file of files.keys()) {
    if (repos.some(repo => repo === "" || file.startsWith(`${repo}/`))) files.delete(file);
  }
  return files;
}

// The change times of files already known; a file that is gone is left out.
async function stamps(root, files) {
  if (!files.length) return new Map();
  const r = await exec("find", [...files.map(file => `${root}/${file}`), "-maxdepth", "0", "-printf", "%T@\t%p\n"]);
  const out = new Map();
  for (const line of r.stdout.split("\n")) {
    const [stamp, path] = line.split("\t");
    if (path?.startsWith(`${root}/`)) out.set(path.slice(root.length + 1), stamp);
  }
  return out;
}

export default class Tasks extends View {
  init(_props, cx) {
    this.files = new Map();
    this.tree = buildTree([]);
    this.open = new Set();
    this.view = load("view", "tree");
    this.all = load("all", "0") === "1";
    this.done = load("done", "0") === "1";
    this.scannedAt = 0;
    if (checking()) return;
    this.scan(cx);
    cx.timer.every(STAT_MS, cx => this.tick(cx));
  }

  root() {
    return props()?.root?.replace(/\/+$/, "") || null;
  }

  // The deepest listed folder holding the focused folder; the whole root for All,
  // for a space on another machine, or for a folder outside the root.
  scope() {
    const root = this.root(), space = spaces().find(s => s.active), f = focused();
    // As in the Files panel: a space's own folder is only where its new terminals start.
    const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
    const folder = (pane?.cwd || f?.cwd || space?.folder || "").replace(/\/+$/, "");
    if (this.all || !root || space?.machine || !folder) return this.tree;
    if (folder !== root && !folder.startsWith(`${root}/`)) return this.tree;
    let node = this.tree;
    for (const part of folder.slice(root.length + 1).split("/").filter(Boolean)) {
      const next = node.children.get(part);
      if (!next) break;
      node = next;
    }
    return node;
  }

  // Opens the task's file at its line in the tab's NeoVim, through the socket the Files panel opens
  // files with, or in a new NeoVim beside the focused pane.
  openTask(task, cx) {
    const file = `${this.root()}/${task.file}`, line = task.line + 1, tab = focused()?.tab;
    if (!tab) return;
    cx.spawn(async cx => {
      runtime ??= (await exec("sh", ["-c", 'printf %s "${XDG_RUNTIME_DIR:-/tmp}"']).catch(() => null))?.stdout || "/tmp";
      const socket = `${runtime}/nvim-herdr-${tab}.sock`;
      // drop, unlike edit, also works while the file or the current buffer has unsaved changes.
      // --remote-expr fails when nothing listens; its answer is the NeoVim's terminal, to focus.
      const name = file.replace(/'/g, "''");
      const expr = `execute('drop ' .. fnameescape('${name}') .. ' | call cursor(${line}, 1) | normal! zz') .. $HC_TERMINAL_ID`;
      const r = await exec("nvim", ["--server", socket, "--remote-expr", expr], { timeout: 5000 }).catch(() => null);
      if (r?.code === 0) {
        const terminal = r.stdout.trim();
        if (terminal) run("pane.focus", { terminal });
        return;
      }
      // A socket left by a NeoVim that didn't exit cleanly would stop the new one from listening.
      await exec("rm", ["-f", socket]).catch(() => null);
      const before = new Set(panes().map(p => p.pane));
      run("pane.split", { direction: "right", argv: ["nvim", "--listen", socket, `+${line}`, file] });
      // A split's terminal keeps its first size until the layout next changes, so NeoVim would draw
      // for the wrong size; moving the pane's border 1 px and back sends the real one.
      for (let i = 0; i < 20; i++) {
        await cx.sleep(50);
        const added = panes().find(p => p.terminal && !before.has(p.pane));
        if (added) {
          run("pane.resize", { pane: added.pane, direction: "left", px: 1 });
          run("pane.resize", { pane: added.pane, direction: "right", px: 1 });
          return;
        }
      }
    });
  }

  // A hidden block or window doesn't poll; props.block names this copy's layout block.
  shown() {
    if (window()?.visible === false) return false;
    const block = props()?.block;
    return !block || showing(layout(), block);
  }

  tick(cx) {
    if (this.busy || !this.shown()) return;
    this.scan(cx, Date.now() - this.scannedAt < SCAN_MS);
  }

  // Finds every TODO.md again, or with known only, checks the known ones for edits.
  scan(cx, known = false) {
    const root = this.root();
    if (!root) return;
    this.busy = true;
    cx.spawn(async cx => {
      try {
        const p = props() ?? {};
        const found = known ? await stamps(root, [...this.files.keys()]) : await findFiles(root, [...SKIP, ...(p.skip ?? [])], p.skipPaths ?? []);
        if (await this.read(root, found)) cx.notify();
        this.error = null;
      } catch (e) {
        this.error = String(e?.message ?? e);
        cx.notify();
      } finally {
        this.busy = false;
        if (!known) { this.scannedAt = Date.now(); this.loaded = true; cx.notify(); }
      }
    });
  }

  // Reads the files whose change time moved, drops the ones that are gone, and says whether anything changed.
  async read(root, found) {
    let changed = false;
    for (const file of this.files.keys()) {
      if (!found.has(file)) { this.files.delete(file); changed = true; }
    }
    for (const [file, stamp] of found) {
      if (this.files.get(file)?.stamp === stamp) continue;
      const text = await readTextFile(`${root}/${file}`);
      this.files.set(file, { stamp, tasks: text === null ? [] : parseFile(text, file) });
      changed = true;
    }
    if (changed) this.rebuild();
    return changed;
  }

  rebuild() {
    this.tree = buildTree([...this.files].map(([file, f]) => [file, f.tasks]));
  }

  // Checks the task off with today's date, or reopens it, in its file. The line must still be there once,
  // and writeTextFile refuses if the file changes between this read and the write.
  setDone(task, done, cx) {
    const file = `${this.root()}/${task.file}`;
    cx.spawn(async cx => {
      try {
        const text = await readTextFile(file);
        if (text === null) throw new Error("its file is gone");
        const next = textWithDone(text, task, done, todayISO());
        if (next === undefined) throw new Error("its line changed in the file");
        await writeTextFile(file, next, text);
        // No stamp, so the next check reads the file again with its new change time.
        this.files.set(task.file, { stamp: null, tasks: parseFile(next, task.file) });
        this.rebuild();
        this.notice = null;
      } catch (e) {
        this.notice = `Not saved: ${e?.message ?? e}`;
      }
      cx.notify();
    });
  }

  button(id, label, onClick, t, on = false) {
    return div().id(id).h(22).px(6).flex().flex_none().items_center().rounded(6).text_size(12).cursor_pointer()
      .text_color(on ? t.foreground : t.muted).when(on, el => el.bg(t.selected)).hover(s => s.bg(t.hover))
      .on_click(onClick).child(label);
  }

  taskRow(task, depth, t, today, where) {
    const open = isOpen(task), late = open && task.due && task.due < today, now = open && task.due === today;
    const due = !task.due ? "" : late ? `overdue · ${shortDate(task.due, today)}` : now ? "today" : shortDate(task.due, today);
    const meta = [where, task.priority === "normal" ? "" : task.priority, due,
      task.status === "DONE" && task.completion ? `done ${shortDate(task.completion, today)}` : ""].filter(Boolean).join(" · ");
    const id = `${task.file}:${task.line}`;
    return h_flex().id(`task-${id}`).flex_none().pl(8 + depth * 18).pr(8).py(4).gap(7).items_start().rounded(7).hover(s => s.bg(t.hover))
      .child(div().id(`check-${id}`).w(14).flex_none().cursor_pointer().text_color(open ? t.muted : t.dim).hover(s => s.text_color(t.foreground))
        .on_click((_e, cx) => this.setDone(task, open, cx)).child(GLYPH[task.status]))
      .child(v_flex().id(`open-${id}`).flex_1().min_w(0).cursor_pointer().on_click((_e, cx) => this.openTask(task, cx))
        .child(div().text_color(open ? t.foreground : t.dim).child(plain(task.text)))
        .when(Boolean(meta), el => el.child(div().text_size(11.5).text_color(late ? t.ansi1 : now ? t.ansi3 : t.dim).child(meta))));
  }

  folderRow(node, depth, t, today) {
    const open = this.open.has(node.path), c = countTasks(node, today);
    return h_flex().id(`folder-${node.path}`).h(28).flex_none().pl(8 + depth * 18).pr(8).gap(7).items_center().rounded(7)
      .cursor_pointer().hover(s => s.bg(t.hover))
      .on_click((_e, cx) => { if (open) this.open.delete(node.path); else this.open.add(node.path); cx.notify(); })
      .child(svg(`mods/files/chevron-${open ? "down" : "right"}.svg`).size(12).flex_none().text_color(t.dim))
      .child(svg("mods/files/folder.svg").size(14).flex_none().text_color(t.muted))
      .child(div().flex_1().min_w(0).truncate().child(node.name))
      .child(div().flex_none().text_size(11.5).text_color(c.overdue ? t.ansi1 : t.dim)
        .child(c.overdue ? `${c.open} · ${c.overdue} overdue` : String(c.open)));
  }

  // Folders as they are on disk: a folder's own tasks first, then its subfolders.
  treeRows(node, depth, o, t, out) {
    for (const task of node.tasks.filter(task => isTaskVisible(task, o)).sort(compareTasks)) out.push(this.taskRow(task, depth, t, o.today, ""));
    const children = [...node.children.values()].filter(child => isFolderVisible(child, o)).sort((a, b) => a.name.localeCompare(b.name));
    for (const child of children) {
      out.push(this.folderRow(child, depth, t, o.today));
      if (this.open.has(child.path)) this.treeRows(child, depth + 1, o, t, out);
    }
    return out;
  }

  listRows(node, o, t) {
    const strip = node.path ? node.path.length + 1 : 0;
    return allTasks(node).filter(task => isTaskVisible(task, o)).sort(compareTasks)
      .map(task => this.taskRow(task, 0, t, o.today, task.folder.slice(strip)));
  }

  render(cx) {
    const t = theme(), today = todayISO(), bare = props()?.bare === true;
    const o = { showCompleted: this.done, completedDays: 0, hideEmptyFolders: true, today };
    const node = this.scope(), c = countTasks(node, today);
    const rows = this.view === "list" ? this.listRows(node, o, t) : this.treeRows(node, 0, o, t, []);
    const empty = this.error || (!this.root() ? "No folder: give the layout block a root in its props"
      : !this.loaded ? "Loading tasks…" : this.done ? "No tasks" : "No open tasks");
    const toggle = (key, value) => (_e, cx) => { this[key] = value; save(key, value ? "1" : "0"); cx.notify(); };
    return v_flex().id("todo").size_full().min_h(0).overflow_hidden().text_color(t.foreground).text_size(13)
      .when(!bare, el => el.rounded(10).bg(t.background).border_1().border_color(t.border))
      .child(h_flex().h(bare ? 32 : 42).flex_none().px(14).gap(8).items_center()
        .when(bare, el => el.text_size(12.5))
        .when(!bare, el => el.border_b(1).border_color(t.border))
        .child((bare ? div().font_medium() : div().font_semibold()).child("Tasks"))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim)
          .child(node.path ? node.name : this.root()?.split("/").pop() ?? ""))
        .child(div().flex_none().text_size(12).text_color(c.overdue ? t.ansi1 : t.dim)
          .child(this.loaded ? `${c.open}${c.overdue ? ` · ${c.overdue} overdue` : ""}` : ""))
        .child(this.button("todo-all", "All", toggle("all", !this.all), t, this.all))
        .child(this.button("todo-done", "Done", toggle("done", !this.done), t, this.done))
        .child(this.button("todo-view", this.view === "list" ? "Tree" : "List", (_e, cx) => {
          this.view = this.view === "list" ? "tree" : "list"; save("view", this.view); cx.notify();
        }, t))
        .child(this.button("todo-refresh", "↻", (_e, cx) => { if (!this.busy) this.scan(cx); }, t)))
      .when(Boolean(this.notice), el => el.child(div().id("todo-notice").px(14).pb(4).text_size(12).text_color(t.ansi1).cursor_pointer()
        .on_click((_e, cx) => { this.notice = null; cx.notify(); }).child(this.notice)))
      .child(v_flex().id("todo-rows").flex_1().min_h(0).overflow_y_scrollbar().p(6).children(rows)
        .when(!rows.length, el => el.child(div().p(8).text_size(12).text_color(t.dim).child(empty))));
  }
}
