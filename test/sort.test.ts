import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareTasks } from '../src/core/sort';
import { parseFile } from '../src/core/task';

test('open before closed; due date (undated last); priority; closed newest first', () => {
  const tasks = parseFile(
    [
      '- [x] done late [completion:: 2026-09-10]',
      '- [ ] no date',
      '- [ ] later [due:: 2026-10-05]',
      '- [ ] sooner [due:: 2026-10-01]',
      '- [ ] sooner but high [priority:: high] [due:: 2026-10-01]',
      '- [/] started, no date [priority:: highest]',
      '- [x] done recently [completion:: 2026-09-20]',
      '- [-] cancelled [cancelled:: 2026-09-15]',
    ].join('\n'),
    'TODO.md',
  );
  assert.deepEqual(
    tasks.sort(compareTasks).map(t => t.text),
    ['sooner but high', 'sooner', 'later', 'started, no date', 'no date', 'done recently', 'cancelled', 'done late'],
  );
});

test('ties fall back to file, then line', () => {
  const a = parseFile('- [ ] a2\n- [ ] a1', 'a/TODO.md');
  const b = parseFile('- [ ] b', 'TODO.md');
  assert.deepEqual([...a, ...b].sort(compareTasks).map(t => t.text), ['b', 'a2', 'a1']);
});
