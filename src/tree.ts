import * as vscode from 'vscode';
import { TodoConfig } from './config';
import { shortDate, todayISO } from './core/dates';
import {
  Counts, FolderNode, ViewOptions,
  allTasks, buildTree, countTasks, findFolder, isFolderVisible, isTaskVisible,
} from './core/rollup';
import { compareTasks } from './core/sort';
import { Task, isOpen } from './core/task';
import { TaskModel } from './model';

export type Node = { kind: 'folder'; folder: FolderNode } | { kind: 'task'; task: Task };
export type Mode = 'tree' | 'list';

const PRIORITY_MARK = { highest: '🔺', high: '⏫', medium: '🔼', normal: '', low: '🔽', lowest: '⏬' } as const;

/**
 * The sidebar. Tree mode mirrors the folders on disk: each folder shows its own tasks, then its
 * subfolders. List mode flattens everything under the current scope into one sorted list.
 */
export class TaskTree implements vscode.TreeDataProvider<Node> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;

  mode: Mode = 'tree';
  /** Folder the view is limited to; '' is the whole workspace. */
  scope = '';
  showCompleted = true;
  private root: FolderNode | undefined;

  constructor(
    private readonly model: TaskModel,
    private readonly settings: () => TodoConfig,
  ) {}

  refresh(): void {
    this.root = this.model.snapshot.size ? buildTree(this.model.snapshot) : undefined;
    this.changed.fire();
  }

  /** Counts for the whole workspace, for the activity bar badge. */
  totals(): Counts | undefined {
    return this.root && countTasks(this.root, todayISO());
  }

  getChildren(node?: Node): Node[] {
    const o = this.options();
    if (!node) {
      const top = this.top();
      if (!top) return [];
      return this.mode === 'list' ? this.sorted(allTasks(top), o) : [{ kind: 'folder', folder: top }];
    }
    if (node.kind === 'task') return [];
    const subfolders = [...node.folder.children.values()]
      .filter(f => isFolderVisible(f, o))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map(folder => ({ kind: 'folder' as const, folder }));
    return [...this.sorted(node.folder.tasks, o), ...subfolders];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    return node.kind === 'folder' ? this.folderItem(node.folder) : this.taskItem(node.task);
  }

  /** The scoped folder if it still exists, otherwise the whole workspace. */
  private top(): FolderNode | undefined {
    return this.root && (findFolder(this.root, this.scope) ?? this.root);
  }

  private options(): ViewOptions {
    const c = this.settings();
    return {
      showCompleted: this.showCompleted,
      completedDays: c.completedDays,
      hideEmptyFolders: c.hideEmptyFolders,
      today: todayISO(),
    };
  }

  private sorted(tasks: Task[], o: ViewOptions): Node[] {
    return tasks
      .filter(task => isTaskVisible(task, o))
      .sort(compareTasks)
      .map(task => ({ kind: 'task' as const, task }));
  }

  private folderItem(folder: FolderNode): vscode.TreeItem {
    const c = countTasks(folder, todayISO());
    const isTop = folder === this.top();
    const item = new vscode.TreeItem(
      folder.path === '' ? this.model.root.name : folder.name,
      isTop ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed,
    );
    item.id = `folder:${folder.path}`;
    item.iconPath = new vscode.ThemeIcon('folder');
    item.description = [
      `${c.open} open`,
      c.overdue ? `${c.overdue} overdue` : '',
      c.dueToday ? `${c.dueToday} today` : '',
    ].filter(Boolean).join(' · ');
    item.tooltip = folder.path || this.model.root.name;
    item.contextValue = 'folder';
    return item;
  }

  private taskItem(task: Task): vscode.TreeItem {
    const today = todayISO();
    const item = new vscode.TreeItem(task.text || '(no text)', vscode.TreeItemCollapsibleState.None);
    item.id = `task:${task.file}:${task.line}`;
    item.checkboxState = isOpen(task)
      ? vscode.TreeItemCheckboxState.Unchecked
      : vscode.TreeItemCheckboxState.Checked;

    if (isOpen(task) && task.due && task.due < today) {
      item.iconPath = new vscode.ThemeIcon('warning', new vscode.ThemeColor('list.warningForeground'));
    } else if (isOpen(task) && task.due === today) {
      item.iconPath = new vscode.ThemeIcon('calendar');
    }

    const where = this.mode === 'list' ? this.whereLabel(task.folder) : '';
    item.description = describe(task, today, where);
    item.tooltip = tooltip(task);
    item.command = { command: 'todoApp.openTask', title: 'Open in TODO.md', arguments: [task] };
    item.contextValue = isOpen(task) ? 'task.open' : 'task.closed';
    return item;
  }

  /** In list mode, where a task lives, relative to the scope. */
  private whereLabel(folder: string): string {
    if (!this.scope) return folder;
    return folder === this.scope ? '' : folder.slice(this.scope.length + 1);
  }
}

function describe(task: Task, today: string, where: string): string {
  const parts: string[] = [];
  if (PRIORITY_MARK[task.priority]) parts.push(PRIORITY_MARK[task.priority]);
  if (isOpen(task) && task.due) {
    if (task.due < today) parts.push(`overdue · ${shortDate(task.due, today)}`);
    else if (task.due === today) parts.push('due today');
    else parts.push(shortDate(task.due, today));
  }
  if (task.status === 'IN_PROGRESS') parts.push('in progress');
  if (task.status === 'CANCELLED') parts.push(task.statusChar === 'c' ? 'skipped' : 'cancelled');
  if (task.status === 'DONE' && task.completion) parts.push(`done ${shortDate(task.completion, today)}`);
  parts.push(...task.tags.map(tag => `#${tag}`));
  if (where) parts.push(`· ${where}`);
  return parts.join('  ');
}

function tooltip(task: Task): vscode.MarkdownString {
  const status =
    task.status === 'TODO' ? 'To do'
    : task.status === 'IN_PROGRESS' ? 'In progress'
    : task.status === 'DONE' ? 'Done'
    : task.statusChar === 'c' ? 'Skipped' : 'Cancelled';
  const rows: [string, string | undefined][] = [
    ['Status', status],
    ['Due', task.due],
    ['Priority', task.priority === 'normal' ? undefined : task.priority],
    ['Tags', task.tags.map(t => `#${t}`).join(' ') || undefined],
    ['Completed', task.completion],
    ['File', `${task.file}:${task.line + 1}`],
  ];
  const md = new vscode.MarkdownString();
  md.appendText(task.text || '(no text)').appendMarkdown('\n\n');
  for (const [label, value] of rows) {
    if (value) md.appendMarkdown(`**${label}:** `).appendText(value).appendMarkdown('  \n');
  }
  return md;
}
