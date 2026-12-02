import * as vscode from 'vscode';

export interface TodoConfig {
  fileName: string;
  exclude: string[];
  skipGitRepos: boolean;
  completedDays: number;
  hideEmptyFolders: boolean;
  setDoneDate: boolean;
}

export function readConfig(): TodoConfig {
  const c = vscode.workspace.getConfiguration('todoApp');
  return {
    fileName: c.get('fileName', 'TODO.md'),
    exclude: c.get<string[]>('exclude', []),
    skipGitRepos: c.get('skipGitRepos', true),
    completedDays: c.get('completedDays', 0),
    hideEmptyFolders: c.get('hideEmptyFolders', true),
    setDoneDate: c.get('setDoneDate', true),
  };
}
