/**
 * Task lines in the Obsidian Tasks "Dataview" format:
 *
 *   - [ ] Email Kobilarov #research [priority:: high] [due:: 2026-10-01]
 *
 * The parser records where each field sits in the raw line, so edits replace
 * just that span and leave the rest of the line byte-for-byte intact.
 */

export type StatusType = 'TODO' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
export type Priority = 'highest' | 'high' | 'medium' | 'normal' | 'low' | 'lowest';

/** The order Tasks writes fields in. New fields go in this order so Obsidian never reshuffles our lines. */
export const FIELD_ORDER = [
  'id', 'dependsOn', 'priority', 'repeat', 'onCompletion',
  'created', 'start', 'scheduled', 'due', 'cancelled', 'completion',
] as const;
export type FieldKey = (typeof FIELD_ORDER)[number];

export interface Field {
  key: FieldKey;
  value: string;
  /** Span of the whole `[key:: value]` in the raw line; end is exclusive. */
  start: number;
  end: number;
}

export interface ParsedLine {
  indent: string;
  statusChar: string;
  /** Index of the status symbol in the raw line. */
  statusIndex: number;
  status: StatusType;
  /** Description without fields, tags or block link, whitespace collapsed. */
  text: string;
  tags: string[];
  priority: Priority;
  due?: string;
  created?: string;
  completion?: string;
  cancelled?: string;
  fields: Field[];
}

export interface Task extends ParsedLine {
  /** Workspace-relative path, '/'-separated. */
  file: string;
  /** Folder of the file, '' for the workspace root. */
  folder: string;
  /** 0-based line number. */
  line: number;
  /** The exact line text, checked again before any write. */
  raw: string;
}

// The statuses configured in the vault's Tasks plugin. Tasks treats unknown symbols as open, and so do we.
const STATUS_TYPES: Record<string, StatusType> = {
  ' ': 'TODO',
  '/': 'IN_PROGRESS',
  x: 'DONE',
  X: 'DONE',
  '-': 'CANCELLED',
  c: 'CANCELLED',
};

export function statusType(symbol: string): StatusType {
  return STATUS_TYPES[symbol] ?? 'TODO';
}

export function isOpen(task: { status: StatusType }): boolean {
  return task.status === 'TODO' || task.status === 'IN_PROGRESS';
}

/** Date a closed task was finished or cancelled, if it has one. */
export function closedDate(task: ParsedLine): string | undefined {
  return task.completion ?? task.cancelled;
}

const KNOWN_FIELDS = new Set<string>(FIELD_ORDER);
const PRIORITIES = new Set<string>(['highest', 'high', 'medium', 'low', 'lowest']);

// indent (spaces, tabs, blockquote markers) · list marker · [status] followed by whitespace or end of line
const TASK_LINE = /^([ \t>]*)((?:[-*+]|\d+[.)])[ \t]+)\[(.)\](?=[ \t]|$)/;
const FIELD = /\[([A-Za-z]+)::[ \t]*([^\]]*?)[ \t]*\]|\(([A-Za-z]+)::[ \t]*([^)]*?)[ \t]*\)/g;
const TAG = /(^|\s)#([^\s#[\](),]+)/gu;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const BLOCK_LINK = /[ \t]+\^[A-Za-z0-9-]+[ \t]*$/;

export function parseLine(raw: string): ParsedLine | null {
  const m = TASK_LINE.exec(raw);
  if (!m) return null;
  const bodyStart = m[0].length;

  const fields: Field[] = [];
  FIELD.lastIndex = bodyStart;
  for (let f = FIELD.exec(raw); f; f = FIELD.exec(raw)) {
    const key = f[1] ?? f[3];
    if (!KNOWN_FIELDS.has(key)) continue; // other Dataview fields stay part of the text
    fields.push({ key: key as FieldKey, value: (f[2] ?? f[4]).trim(), start: f.index, end: f.index + f[0].length });
  }

  let body = '';
  let pos = bodyStart;
  for (const field of fields) {
    body += raw.slice(pos, field.start) + ' ';
    pos = field.end;
  }
  body = (body + raw.slice(pos)).replace(BLOCK_LINK, '');

  const tags: string[] = [];
  const text = body
    .replace(TAG, (whole: string, before: string, tag: string) => {
      if (/^\d+$/.test(tag)) return whole; // "#123" is not a tag in Obsidian
      tags.push(tag);
      return before;
    })
    .replace(/\s+/g, ' ')
    .trim();

  const value = (key: FieldKey) => fields.find(f => f.key === key)?.value;
  const date = (key: FieldKey) => {
    const v = value(key);
    return v && DATE.test(v) ? v : undefined;
  };
  const priority = value('priority')?.toLowerCase();

  return {
    indent: m[1],
    statusChar: m[3],
    statusIndex: m[1].length + m[2].length + 1,
    status: statusType(m[3]),
    text,
    tags,
    priority: priority && PRIORITIES.has(priority) ? (priority as Priority) : 'normal',
    due: date('due'),
    created: date('created'),
    completion: date('completion'),
    cancelled: date('cancelled'),
    fields,
  };
}

/** Every task in a file. Lines inside fenced code blocks (such as Obsidian `tasks` queries) are skipped. */
export function parseFile(content: string, file: string): Task[] {
  const slash = file.lastIndexOf('/');
  const folder = slash < 0 ? '' : file.slice(0, slash);
  const tasks: Task[] = [];
  let inFence = false;
  content.split(/\r?\n/).forEach((raw, line) => {
    if (/^\s*(```|~~~)/.test(raw)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    const parsed = parseLine(raw);
    if (parsed) tasks.push({ ...parsed, file, folder, line, raw });
  });
  return tasks;
}

/** Replaces the status symbol. The line length doesn't change, so field positions stay valid. */
export function withStatus(raw: string, parsed: ParsedLine, symbol: string): string {
  return raw.slice(0, parsed.statusIndex) + symbol + raw.slice(parsed.statusIndex + 1);
}

/**
 * Sets, replaces or (with no value) removes one field, touching nothing else on the line.
 * A new field goes where Tasks would put it: before the first field that Tasks writes after it,
 * otherwise at the end of the line but before a block link.
 */
export function withField(raw: string, parsed: ParsedLine, key: FieldKey, value?: string): string {
  const existing = parsed.fields.find(f => f.key === key);
  if (existing) {
    if (value === existing.value) return raw;
    if (value === undefined) {
      let { start, end } = existing;
      if (raw[start - 1] === ' ') start--;
      else if (raw[end] === ' ') end++;
      return raw.slice(0, start) + raw.slice(end);
    }
    const open = raw[existing.start];
    const close = open === '(' ? ')' : ']';
    return raw.slice(0, existing.start) + `${open}${key}:: ${value}${close}` + raw.slice(existing.end);
  }
  if (value === undefined) return raw;

  const text = `[${key}:: ${value}]`;
  const rank = FIELD_ORDER.indexOf(key);
  const next = parsed.fields.find(f => FIELD_ORDER.indexOf(f.key) > rank);
  if (next) return raw.slice(0, next.start) + text + ' ' + raw.slice(next.start);

  const trimmed = raw.replace(/[ \t]+$/, '');
  const link = BLOCK_LINK.exec(trimmed);
  const at = link ? link.index : trimmed.length;
  return trimmed.slice(0, at) + ' ' + text + trimmed.slice(at) + raw.slice(trimmed.length);
}

/** Checks a task line off, with its completion date when given, or reopens it without completion or cancelled dates. */
export function withDone(raw: string, done: boolean, completion?: string): string {
  const parsed = parseLine(raw);
  if (!parsed) return raw;
  let next = withStatus(raw, parsed, done ? 'x' : ' ');
  next = withField(next, parseLine(next)!, 'completion', done ? completion : undefined);
  if (!done) next = withField(next, parseLine(next)!, 'cancelled', undefined);
  return next;
}

/**
 * Where a line still reads `expected`: at `line` if it hasn't moved, else at its one copy elsewhere.
 * Undefined when it's gone or appears more than once, so an edit never lands on another task.
 */
export function findLine(lines: readonly string[], line: number, expected: string): number | undefined {
  if (lines[line] === expected) return line;
  let found: number | undefined;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== expected) continue;
    if (found !== undefined) return undefined;
    found = i;
  }
  return found;
}

/** A file's text with one task checked off or reopened, keeping line endings; undefined when findLine can't place it. */
export function textWithDone(text: string, task: Pick<Task, 'line' | 'raw'>, done: boolean, completion?: string): string | undefined {
  // Lines compare without a \r, as parseFile reads them, and keep it when written back.
  const lines = text.split('\n');
  const at = findLine(lines.map(line => line.replace(/\r$/, '')), task.line, task.raw);
  if (at === undefined) return undefined;
  lines[at] = withDone(task.raw, done, completion) + (lines[at].endsWith('\r') ? '\r' : '');
  return lines.join('\n');
}
