import * as vscode from 'vscode';
import { TodoConfig } from './config';
import { todayISO } from './core/dates';
import { Task, parseLine, withField, withStatus } from './core/task';

/**
 * Replaces one line, but only if it still says what the list thinks it says.
 * If the file changed underneath (say Syncthing brought in an edit from the phone),
 * the line is found again by its content; if it's gone or appears twice, nothing is written.
 */
export async function replaceLine(uri: vscode.Uri, line: number, expected: string, replacement: string): Promise<boolean> {
  const doc = await vscode.workspace.openTextDocument(uri);
  let target = line;
  if (target >= doc.lineCount || doc.lineAt(target).text !== expected) {
    const matches: number[] = [];
    for (let i = 0; i < doc.lineCount; i++) {
      if (doc.lineAt(i).text === expected) matches.push(i);
    }
    if (matches.length !== 1) return false;
    target = matches[0];
  }

  const wasDirty = doc.isDirty;
  const edit = new vscode.WorkspaceEdit();
  edit.replace(uri, doc.lineAt(target).range, replacement);
  if (!(await vscode.workspace.applyEdit(edit))) return false;
  // Save straight away so Syncthing and Obsidian see it, unless you were mid-edit in that file.
  if (!wasDirty) await doc.save();
  return true;
}

/** Checks a task off (adding today's completion date) or reopens it (removing completion/cancelled dates). */
export function setDone(root: vscode.Uri, task: Task, done: boolean, cfg: TodoConfig): Promise<boolean> {
  let raw = withStatus(task.raw, task, done ? 'x' : ' ');
  raw = withField(raw, parseLine(raw)!, 'completion', done && cfg.setDoneDate ? todayISO() : undefined);
  if (!done) raw = withField(raw, parseLine(raw)!, 'cancelled', undefined);
  return replaceLine(vscode.Uri.joinPath(root, task.file), task.line, task.raw, raw);
}
