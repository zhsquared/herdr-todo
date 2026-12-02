import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ancestorDirs, globToRegExp } from '../src/core/paths';
import { allTasks, buildTree, countTasks, findFolder, isFolderVisible, isTaskVisible } from '../src/core/rollup';
import { Task, parseFile } from '../src/core/task';

function files(entries: Record<string, string>): Map<string, Task[]> {
  return new Map(Object.entries(entries).map(([file, content]) => [file, parseFile(content, file)]));
}

const today = '2026-09-24';

test('buildTree fills in folders without a TODO.md and rolls counts up', () => {
  const root = buildTree(files({
    'TODO.md': '- [ ] root [due:: 2026-09-01]',
    '003.University/Schools/JHU/TODO.md': '- [ ] a [due:: 2026-09-24]\n- [x] b',
  }));
  const schools = findFolder(root, '003.University/Schools');
  assert.ok(schools);
  assert.equal(schools.hasFile, false);
  assert.equal(schools.tasks.length, 0);
  assert.equal(findFolder(root, '003.University/Schools/JHU')?.path, '003.University/Schools/JHU');
  assert.deepEqual(countTasks(root, today), { open: 2, overdue: 1, dueToday: 1, total: 3 });
  assert.deepEqual(countTasks(schools, today), { open: 1, overdue: 0, dueToday: 1, total: 2 });
  assert.equal(allTasks(root).length, 3);
  assert.equal(findFolder(root, 'nope'), undefined);
});

test('completed tasks follow the show and days options', () => {
  const [recent, old, cancelled] = parseFile(
    '- [x] recent [completion:: 2026-09-22]\n- [x] old [completion:: 2026-08-01]\n- [-] gone [cancelled:: 2026-09-23]',
    'TODO.md',
  );
  const o = { showCompleted: true, completedDays: 7, hideEmptyFolders: true, today };
  assert.ok(isTaskVisible(recent, o));
  assert.ok(!isTaskVisible(old, o));
  assert.ok(isTaskVisible(cancelled, o));
  assert.ok(!isTaskVisible(recent, { ...o, showCompleted: false }));
  assert.ok(isTaskVisible(old, { ...o, completedDays: 0 }));
});

test('folders with nothing visible below them are hidden', () => {
  const root = buildTree(files({ 'a/TODO.md': '- [x] done', 'b/TODO.md': '' }));
  const o = { showCompleted: false, completedDays: 0, hideEmptyFolders: true, today };
  assert.ok(!isFolderVisible(findFolder(root, 'a')!, o));
  assert.ok(isFolderVisible(findFolder(root, 'a')!, { ...o, showCompleted: true }));
  assert.ok(!isFolderVisible(findFolder(root, 'b')!, { ...o, showCompleted: true }));
  assert.ok(isFolderVisible(findFolder(root, 'b')!, { ...o, hideEmptyFolders: false }));
});

test('ancestorDirs', () => {
  assert.deepEqual(ancestorDirs('a/b/TODO.md'), ['a', 'a/b']);
  assert.deepEqual(ancestorDirs('TODO.md'), []);
});

test('globToRegExp', () => {
  const m = (glob: string, path: string) => globToRegExp(glob).test(path);
  assert.ok(m('**/node_modules/**', 'node_modules/x/TODO.md'));
  assert.ok(m('**/node_modules/**', 'a/node_modules/TODO.md'));
  assert.ok(!m('**/node_modules/**', 'a/node_modulesx/TODO.md'));
  assert.ok(m('Templates/**', 'Templates/TODO.md'));
  assert.ok(!m('Templates/**', 'a/Templates/TODO.md'));
  assert.ok(m('**/kicad-footprints-master/**', '004.Blueprint/Keyboards/Parts/Components/kicad-footprints-master/TODO.md'));
  assert.ok(m('{a,b}/**', 'b/TODO.md'));
  assert.ok(m('*.md', 'TODO.md'));
  assert.ok(!m('*.md', 'a/TODO.md'));
  assert.ok(m('004.Blueprint/**', '004.Blueprint/TODO.md'));
  assert.ok(!m('004.Blueprint/**', '004xBlueprint/TODO.md'));
});
