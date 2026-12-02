import * as vscode from 'vscode';
import { readConfig } from './config';
import { Task } from './core/task';
import { TaskModel } from './model';
import { Mode, Node, TaskTree } from './tree';
import { setDone } from './writer';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return;

  const model = new TaskModel(folder, readConfig);
  const tree = new TaskTree(model, readConfig);
  tree.mode = context.workspaceState.get<Mode>('mode', 'tree');
  tree.showCompleted = context.workspaceState.get('showCompleted', true);

  const view = vscode.window.createTreeView('todoApp.tasks', {
    treeDataProvider: tree,
    manageCheckboxStateManually: true, // checking a task never ticks anything else
    showCollapseAll: true,
  });

  /** Redraws the tree and everything around it: badge, scope label, toolbar buttons. */
  const sync = () => {
    tree.refresh();
    const c = tree.totals();
    const urgent = c ? c.overdue + c.dueToday : 0;
    view.badge = urgent ? { value: urgent, tooltip: `${c!.overdue} overdue, ${c!.dueToday} due today` } : undefined;
    view.description = tree.scope || undefined;
    void vscode.commands.executeCommand('setContext', 'todoApp.mode', tree.mode);
    void vscode.commands.executeCommand('setContext', 'todoApp.showCompleted', tree.showCompleted);
    void vscode.commands.executeCommand('setContext', 'todoApp.scoped', tree.scope !== '');
  };

  const setMode = (mode: Mode) => {
    tree.mode = mode;
    void context.workspaceState.update('mode', mode);
    sync();
  };
  const setShowCompleted = (show: boolean) => {
    tree.showCompleted = show;
    void context.workspaceState.update('showCompleted', show);
    sync();
  };

  context.subscriptions.push(
    model,
    view,
    model.onDidChange(sync),

    view.onDidChangeCheckboxState(async e => {
      const cfg = readConfig();
      let failed = false;
      for (const [node, state] of e.items) {
        if (node.kind !== 'task') continue;
        const done = state === vscode.TreeItemCheckboxState.Checked;
        if (!(await setDone(folder.uri, node.task, done, cfg))) failed = true;
      }
      if (failed) {
        void vscode.window.showWarningMessage(
          'That TODO.md changed since the list was drawn, so nothing was written. The list is refreshed; try again.',
        );
        await model.rescan();
      }
    }),

    vscode.commands.registerCommand('todoApp.refresh', () => model.start()),
    vscode.commands.registerCommand('todoApp.showList', () => setMode('list')),
    vscode.commands.registerCommand('todoApp.showTree', () => setMode('tree')),
    vscode.commands.registerCommand('todoApp.showCompleted', () => setShowCompleted(true)),
    vscode.commands.registerCommand('todoApp.hideCompleted', () => setShowCompleted(false)),

    vscode.commands.registerCommand('todoApp.showFolder', (target?: vscode.Uri | Node) => {
      const path =
        target instanceof vscode.Uri ? model.relative(target)
        : target?.kind === 'folder' ? target.folder.path
        : undefined;
      if (path === undefined) return;
      tree.scope = path;
      tree.mode = 'list';
      sync();
      void vscode.commands.executeCommand('todoApp.tasks.focus');
    }),

    vscode.commands.registerCommand('todoApp.clearScope', () => {
      tree.scope = '';
      tree.mode = context.workspaceState.get<Mode>('mode', 'tree');
      sync();
    }),

    vscode.commands.registerCommand('todoApp.openTask', async (task: Task) => {
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(folder.uri, task.file));
      const at = new vscode.Position(Math.min(task.line, doc.lineCount - 1), 0);
      await vscode.window.showTextDocument(doc, { selection: new vscode.Range(at, at), preview: true });
    }),

    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('todoApp')) void model.start();
    }),
  );

  // "Overdue" and "today" move at midnight even when no file changes.
  const hourly = setInterval(sync, 60 * 60 * 1000);
  context.subscriptions.push({ dispose: () => clearInterval(hourly) });

  try {
    await model.start();
  } catch (err) {
    void vscode.window.showErrorMessage(`Todo: couldn't scan the workspace: ${err}`);
  }
}

export function deactivate(): void {}
