import * as vscode from 'vscode';
import { TodoConfig } from './config';
import { ancestorDirs, globToRegExp } from './core/paths';
import { Task, parseFile } from './core/task';

/**
 * Keeps every TODO.md in the workspace parsed in memory and fires onDidChange whenever one changes:
 * on disk (Syncthing, Obsidian, git) or in an editor, before it's saved.
 */
export class TaskModel implements vscode.Disposable {
  private readonly files = new Map<string, Task[]>();
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;

  private cfg: TodoConfig;
  private excludes: RegExp[] = [];
  /** Folder path → whether that folder itself contains a .git. */
  private readonly repoDirs = new Map<string, boolean>();
  private watcher: vscode.Disposable | undefined;
  private readonly listeners: vscode.Disposable[];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    readonly root: vscode.WorkspaceFolder,
    private readonly readConfig: () => TodoConfig,
  ) {
    this.cfg = readConfig();
    this.listeners = [
      vscode.workspace.onDidChangeTextDocument(e => void this.update(e.document.uri, e.document.getText())),
      // Closing a file with unsaved edits discards them, so fall back to what's on disk.
      vscode.workspace.onDidCloseTextDocument(doc => void this.update(doc.uri)),
    ];
  }

  get snapshot(): ReadonlyMap<string, Task[]> {
    return this.files;
  }

  /** Re-reads settings, recreates the file watcher and rescans the workspace. */
  async start(): Promise<void> {
    this.cfg = this.readConfig();
    this.excludes = this.cfg.exclude.map(globToRegExp);
    this.repoDirs.clear();

    this.watcher?.dispose();
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(this.root, `**/${this.cfg.fileName}`),
    );
    watcher.onDidCreate(uri => void this.update(uri));
    watcher.onDidChange(uri => void this.update(uri));
    watcher.onDidDelete(uri => this.remove(uri));
    this.watcher = watcher;

    await this.rescan();
  }

  async rescan(): Promise<void> {
    const uris = await vscode.workspace.findFiles(
      new vscode.RelativePattern(this.root, `**/${this.cfg.fileName}`),
      `{${['**/.git/**', ...this.cfg.exclude].join(',')}}`,
    );
    this.files.clear();
    await Promise.all(uris.map(uri => this.load(uri).catch(() => false)));
    this.fire(true);
  }

  /** Workspace-relative path of a URI inside the workspace; '' for the root itself. */
  relative(uri: vscode.Uri): string | undefined {
    const base = this.root.uri.path.replace(/\/$/, '');
    if (uri.path === base) return '';
    return uri.path.startsWith(base + '/') ? uri.path.slice(base.length + 1) : undefined;
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.watcher?.dispose();
    this.listeners.forEach(l => l.dispose());
    this.changed.dispose();
  }

  private async update(uri: vscode.Uri, text?: string): Promise<void> {
    if (uri.scheme !== 'file' || !uri.path.endsWith(`/${this.cfg.fileName}`)) return;
    try {
      if (await this.load(uri, text)) this.fire();
    } catch {
      this.remove(uri); // unreadable, most likely deleted
    }
  }

  /** Parses one file into the model. Returns false if the file is filtered out. */
  private async load(uri: vscode.Uri, text?: string): Promise<boolean> {
    const rel = this.relative(uri);
    if (!rel || !(await this.accepts(rel))) return false;
    if (text === undefined) {
      const open = vscode.workspace.textDocuments.find(d => d.uri.toString() === uri.toString());
      text = open ? open.getText() : new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
    }
    this.files.set(rel, parseFile(text, rel));
    return true;
  }

  private remove(uri: vscode.Uri): void {
    const rel = this.relative(uri);
    if (rel && this.files.delete(rel)) this.fire();
  }

  private async accepts(rel: string): Promise<boolean> {
    if (this.excludes.some(re => re.test(rel))) return false;
    if (!this.cfg.skipGitRepos) return true;
    for (const dir of ancestorDirs(rel)) {
      let isRepo = this.repoDirs.get(dir);
      if (isRepo === undefined) {
        isRepo = await exists(vscode.Uri.joinPath(this.root.uri, dir, '.git'));
        this.repoDirs.set(dir, isRepo);
      }
      if (isRepo) return false;
    }
    return true;
  }

  /** Coalesces bursts (typing, a sync bringing in several files) into one refresh. */
  private fire(now = false): void {
    clearTimeout(this.timer);
    if (now) this.changed.fire();
    else this.timer = setTimeout(() => this.changed.fire(), 150);
  }
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}
