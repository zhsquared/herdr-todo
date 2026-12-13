// The Tasks panel: every TODO.md under props.root, as a folder tree or one sorted list.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, readTextFile, theme, props, layout, window, checking } from "herdr";
import { allTasks, buildTree, compareTasks, countTasks, isFolderVisible, isOpen, isTaskVisible, parseFile, shortDate, todayISO } from "./core.js";

// Folder names skipped anywhere under the root, as find -name patterns.
const SKIP = ["node_modules", "build", ".obsidian", ".trash", "*.repo"];
const STAT_MS = 5000, SCAN_MS = 300000;
const GLYPH = { TODO: "○", IN_PROGRESS: "◐", DONE: "✓", CANCELLED: "✕" };
// Markdown links show as their text.
const plain = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

function load(key, fallback) {
  try { return localStorage.getItem(`todo.${key}`) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(`todo.${key}`, value); } catch {}
}

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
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
    this.scannedAt = 0;
    if (checking()) return;
    this.scan(cx);
    cx.timer.every(STAT_MS, cx => this.tick(cx));
  }

  root() {
    return props()?.root?.replace(/\/+$/, "") || null;
  }

  // Hidden panels and hidden windows don't poll.
  shown() {
    if (window()?.visible === false) return false;
    const panel = props()?.panel;
    return !panel || findNode(layout(), panel)?.hidden !== true;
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
        const found = known ? await stamps(root, [...this.files.keys()]) : await findFiles(root, p.skip ?? SKIP, p.skipPaths ?? []);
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
    if (changed) this.tree = buildTree([...this.files].map(([file, f]) => [file, f.tasks]));
    return changed;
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
    return h_flex().id(`task-${task.file}:${task.line}`).flex_none().pl(8 + depth * 18).pr(8).py(4).gap(7).items_start().rounded(7)
      .hover(s => s.bg(t.hover))
      .child(div().w(12).flex_none().text_color(open ? t.muted : t.dim).child(GLYPH[task.status]))
      .child(v_flex().flex_1().min_w(0)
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
    const o = { showCompleted: false, completedDays: 0, hideEmptyFolders: true, today };
    const node = this.tree, c = countTasks(node, today);
    const rows = this.view === "list" ? this.listRows(node, o, t) : this.treeRows(node, 0, o, t, []);
    const empty = this.error || (!this.root() ? "No folder: give the layout block a root in its props"
      : !this.loaded ? "Loading tasks…" : "No open tasks");
    return v_flex().id("todo").size_full().min_h(0).overflow_hidden().text_color(t.foreground).text_size(13)
      .when(!bare, el => el.rounded(10).bg(t.background).border_1().border_color(t.border))
      .child(h_flex().h(bare ? 32 : 42).flex_none().px(14).gap(8).items_center()
        .when(bare, el => el.text_size(12.5))
        .when(!bare, el => el.border_b(1).border_color(t.border))
        .child((bare ? div().font_medium() : div().font_semibold()).child("Tasks"))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(c.overdue ? t.ansi1 : t.dim)
          .child(this.loaded ? `${c.open} open${c.overdue ? ` · ${c.overdue} overdue` : ""}` : ""))
        .child(this.button("todo-view", this.view === "list" ? "Tree" : "List", (_e, cx) => {
          this.view = this.view === "list" ? "tree" : "list"; save("view", this.view); cx.notify();
        }, t))
        .child(this.button("todo-refresh", "↻", (_e, cx) => { if (!this.busy) this.scan(cx); }, t)))
      .child(v_flex().id("todo-rows").flex_1().min_h(0).overflow_y_scrollbar().p(6).children(rows)
        .when(!rows.length, el => el.child(div().p(8).text_size(12).text_color(t.dim).child(empty))));
  }
}
