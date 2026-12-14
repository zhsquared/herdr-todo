// The Tasks view's data for NeoVim: the folder tree with its counts, and every task with its marks.
// The view only picks from it, so the core decides what shows, in what order and how it reads.
import { shortDate } from '../src/core/dates';
import { FolderNode, ViewOptions, allTasks, buildTree, countTasks, isFolderVisible, isTaskVisible } from '../src/core/rollup';
import { compareTasks } from '../src/core/sort';
import { Task, isOpen } from '../src/core/task';

const GLYPH = { TODO: '○', IN_PROGRESS: '◐', DONE: '✓', CANCELLED: '✕' } as const;

/** Whether something shows with completed tasks hidden, then with them shown. */
export type Shown = [boolean, boolean];

export interface ViewTask {
  file: string;
  folder: string;
  /** 0-based. */
  line: number;
  /** The exact line, which a check-off finds again before it writes. */
  raw: string;
  glyph: string;
  open: boolean;
  text: string;
  /** Priority, due date and completion date, as the Herdr mod shows them. */
  meta: string;
  tone: 'late' | 'today' | '';
  /** Place in the one sort order (compareTasks). */
  rank: number;
  shown: Shown;
}

export interface ViewFolder {
  name: string;
  path: string;
  open: number;
  overdue: number;
  shown: Shown;
  /** This folder's own tasks, as indexes into View.tasks, in sort order. */
  tasks: number[];
  /** By name. */
  children: ViewFolder[];
}

export interface View {
  today: string;
  tasks: ViewTask[];
  tree: ViewFolder;
}

// Markdown links show as their text.
const plain = (text: string) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');

export function view(files: Iterable<[string, Task[]]>, today: string): View {
  const root = buildTree(files);
  const all = allTasks(root);
  const rank = new Map([...all].sort(compareTasks).map((task, i) => [task, i]));
  const options: [ViewOptions, ViewOptions] = [false, true].map(showCompleted =>
    ({ showCompleted, completedDays: 0, hideEmptyFolders: true, today })) as [ViewOptions, ViewOptions];
  const index = new Map(all.map((task, i) => [task, i]));
  const tasks = all.map(task => viewTask(task, rank.get(task)!, today, options));
  return { today, tasks, tree: viewFolder(root, index, rank, today, options) };
}

function viewTask(task: Task, rank: number, today: string, options: [ViewOptions, ViewOptions]): ViewTask {
  const open = isOpen(task);
  const late = open && !!task.due && task.due < today;
  const now = open && task.due === today;
  const due = !task.due ? '' : late ? `overdue · ${shortDate(task.due, today)}` : now ? 'today' : shortDate(task.due, today);
  const done = task.status === 'DONE' && task.completion ? `done ${shortDate(task.completion, today)}` : '';
  return {
    file: task.file,
    folder: task.folder,
    line: task.line,
    raw: task.raw,
    glyph: GLYPH[task.status],
    open,
    text: plain(task.text),
    meta: [task.priority === 'normal' ? '' : task.priority, due, done].filter(Boolean).join(' · '),
    tone: late ? 'late' : now ? 'today' : '',
    rank,
    shown: [isTaskVisible(task, options[0]), isTaskVisible(task, options[1])],
  };
}

function viewFolder(node: FolderNode, index: Map<Task, number>, rank: Map<Task, number>, today: string,
  options: [ViewOptions, ViewOptions]): ViewFolder {
  const counts = countTasks(node, today);
  return {
    name: node.name,
    path: node.path,
    open: counts.open,
    overdue: counts.overdue,
    shown: [isFolderVisible(node, options[0]), isFolderVisible(node, options[1])],
    tasks: [...node.tasks].sort((a, b) => rank.get(a)! - rank.get(b)!).map(task => index.get(task)!),
    children: [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name))
      .map(child => viewFolder(child, index, rank, today, options)),
  };
}
