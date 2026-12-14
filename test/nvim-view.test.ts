import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFile } from '../src/core/task';
import { view } from '../nvim/view';

const today = '2026-09-24';

function build(entries: Record<string, string>) {
  return view(Object.entries(entries).map(([file, content]) => [file, parseFile(content, file)]), today);
}

test('the tree has counts, sorted children, and its own tasks in sort order', () => {
  const v = build({
    'TODO.md': '- [ ] later\n- [ ] soon [due:: 2026-09-01]',
    'b/TODO.md': '- [ ] in b',
    'a/x/TODO.md': '- [x] done in x [completion:: 2026-09-20]',
  });
  assert.deepEqual(v.tree.children.map(child => child.name), ['a', 'b']);
  assert.equal(v.tree.children[0].children[0].path, 'a/x');
  assert.equal(v.tree.open, 3);
  assert.equal(v.tree.overdue, 1);
  assert.deepEqual(v.tree.tasks.map(i => v.tasks[i].text), ['soon', 'later']);
  // a holds only a completed task, so it shows only with completed tasks shown.
  assert.deepEqual(v.tree.children[0].shown, [false, true]);
  assert.deepEqual(v.tree.children[1].shown, [true, true]);
});

test('tasks carry their marks, glyphs and ranks', () => {
  const v = build({
    'TODO.md': [
      '- [ ] late [priority:: high] [due:: 2026-09-01]',
      '- [/] now [due:: 2026-09-24]',
      '- [x] finished [completion:: 2026-09-20]',
      '- [ ] read [the paper](https://example.com) [due:: 2027-01-05]',
    ].join('\n'),
  });
  const [late, now, finished, read] = v.tasks;
  assert.equal(late.meta, 'high · overdue · Sep 1');
  assert.equal(late.tone, 'late');
  assert.equal(now.glyph, '◐');
  assert.equal(now.meta, 'today');
  assert.equal(now.tone, 'today');
  assert.equal(finished.glyph, '✓');
  assert.equal(finished.open, false);
  assert.equal(finished.meta, 'done Sep 20');
  assert.deepEqual(finished.shown, [false, true]);
  assert.equal(read.text, 'read the paper');
  assert.equal(read.meta, 'Jan 5, 2027');
  assert.deepEqual(v.tasks.map(task => task.rank), [0, 1, 3, 2]);
  assert.deepEqual([read.file, read.folder, read.line], ['TODO.md', '', 3]);
  assert.equal(late.raw, '- [ ] late [priority:: high] [due:: 2026-09-01]');
});
