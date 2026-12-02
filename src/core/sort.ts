import { Priority, Task, closedDate, isOpen } from './task';

const PRIORITY_RANK: Record<Priority, number> = {
  highest: 0,
  high: 1,
  medium: 2,
  normal: 3,
  low: 4,
  lowest: 5,
};

/**
 * The one sort order used everywhere:
 * open before closed; open by due date (undated last), then priority;
 * closed most recently finished first; ties keep file order.
 */
export function compareTasks(a: Task, b: Task): number {
  const aOpen = isOpen(a);
  if (aOpen !== isOpen(b)) return aOpen ? -1 : 1;

  if (aOpen) {
    if (a.due !== b.due) {
      if (!a.due) return 1;
      if (!b.due) return -1;
      return a.due < b.due ? -1 : 1;
    }
    const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (byPriority) return byPriority;
  } else {
    const aDate = closedDate(a);
    const bDate = closedDate(b);
    if (aDate !== bDate) {
      if (!aDate) return 1;
      if (!bDate) return -1;
      return aDate > bDate ? -1 : 1;
    }
  }

  if (a.file !== b.file) return a.file < b.file ? -1 : 1;
  return a.line - b.line;
}
