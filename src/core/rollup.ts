import { daysBetween } from './dates';
import { dirname } from './paths';
import { Task, closedDate, isOpen } from './task';

/** A folder in the rollup. Folders exist only on the way to a TODO.md, so intermediate ones may have no file. */
export interface FolderNode {
  name: string;
  /** Workspace-relative path, '' for the root. */
  path: string;
  /** This folder's own tasks, in file order. */
  tasks: Task[];
  children: Map<string, FolderNode>;
  hasFile: boolean;
}

export interface Counts {
  open: number;
  overdue: number;
  dueToday: number;
  total: number;
}

export interface ViewOptions {
  showCompleted: boolean;
  /** Only show completed tasks finished within this many days; 0 means all. */
  completedDays: number;
  hideEmptyFolders: boolean;
  today: string;
}

/** Builds the folder tree from parsed files, keyed by workspace-relative file path. */
export function buildTree(files: Iterable<[string, Task[]]>): FolderNode {
  const root = folderNode('', '');
  for (const [file, tasks] of files) {
    const node = ensureFolder(root, dirname(file));
    node.hasFile = true;
    node.tasks.push(...tasks);
  }
  return root;
}

export function findFolder(root: FolderNode, path: string): FolderNode | undefined {
  if (!path) return root;
  let node: FolderNode | undefined = root;
  for (const part of path.split('/')) {
    node = node.children.get(part);
    if (!node) return undefined;
  }
  return node;
}

/** This folder's tasks plus everything below it. */
export function allTasks(node: FolderNode): Task[] {
  const tasks = [...node.tasks];
  for (const child of node.children.values()) tasks.push(...allTasks(child));
  return tasks;
}

export function countTasks(node: FolderNode, today: string): Counts {
  const counts: Counts = { open: 0, overdue: 0, dueToday: 0, total: 0 };
  for (const task of allTasks(node)) {
    counts.total++;
    if (!isOpen(task)) continue;
    counts.open++;
    if (task.due && task.due < today) counts.overdue++;
    else if (task.due === today) counts.dueToday++;
  }
  return counts;
}

export function isTaskVisible(task: Task, o: ViewOptions): boolean {
  if (isOpen(task)) return true;
  if (!o.showCompleted) return false;
  if (o.completedDays <= 0) return true;
  const date = closedDate(task);
  return date !== undefined && daysBetween(date, o.today) <= o.completedDays;
}

export function isFolderVisible(node: FolderNode, o: ViewOptions): boolean {
  return !o.hideEmptyFolders || allTasks(node).some(task => isTaskVisible(task, o));
}

function folderNode(name: string, path: string): FolderNode {
  return { name, path, tasks: [], children: new Map(), hasFile: false };
}

function ensureFolder(root: FolderNode, path: string): FolderNode {
  let node = root;
  if (!path) return node;
  for (const part of path.split('/')) {
    let child = node.children.get(part);
    if (!child) {
      child = folderNode(part, node.path ? `${node.path}/${part}` : part);
      node.children.set(part, child);
    }
    node = child;
  }
  return node;
}
