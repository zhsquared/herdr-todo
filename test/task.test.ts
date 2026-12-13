import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ParsedLine, findLine, parseFile, parseLine, textWithDone, withDone, withField, withStatus } from '../src/core/task';

function p(raw: string): ParsedLine {
  const parsed = parseLine(raw);
  assert.ok(parsed, `should parse: ${raw}`);
  return parsed;
}

test('plain open task', () => {
  const t = p('- [ ] Plain task');
  assert.equal(t.status, 'TODO');
  assert.equal(t.text, 'Plain task');
  assert.equal(t.priority, 'normal');
  assert.deepEqual(t.tags, []);
  assert.equal(t.due, undefined);
});

test('fields and tags come out of the text', () => {
  const t = p('- [ ] Email Kobilarov about research #research [priority:: high] [due:: 2026-10-01]');
  assert.equal(t.text, 'Email Kobilarov about research');
  assert.deepEqual(t.tags, ['research']);
  assert.equal(t.priority, 'high');
  assert.equal(t.due, '2026-10-01');
});

test('statuses match the vault Tasks settings', () => {
  assert.equal(p('- [x] a').status, 'DONE');
  assert.equal(p('- [X] a').status, 'DONE');
  assert.equal(p('- [/] a').status, 'IN_PROGRESS');
  assert.equal(p('- [-] a').status, 'CANCELLED');
  assert.equal(p('- [c] a').status, 'CANCELLED');
  assert.equal(p('- [?] a').status, 'TODO');
});

test('list markers, indentation and quotes', () => {
  assert.equal(p('* [ ] a').text, 'a');
  assert.equal(p('+ [ ] a').text, 'a');
  assert.equal(p('1. [ ] a').text, 'a');
  assert.equal(p('\t- [ ] a').indent, '\t');
  assert.equal(p('> - [ ] a').text, 'a');
});

test('lines that are not tasks', () => {
  for (const raw of ['- item', 'text [ ] x', '-[ ] x', '- [ ]x', '- [xx] a', '', '# Heading']) {
    assert.equal(parseLine(raw), null, raw);
  }
});

test('parentheses fields; unknown fields stay in the text', () => {
  assert.equal(p('- [ ] a (due:: 2026-12-24)').due, '2026-12-24');
  const t = p('- [ ] keep [owner:: me]');
  assert.equal(t.text, 'keep [owner:: me]');
  assert.equal(t.fields.length, 0);
});

test('#123 is not a tag, block links are not text, bad dates are ignored', () => {
  const t = p('- [ ] Fix issue #123 #bug');
  assert.deepEqual(t.tags, ['bug']);
  assert.equal(t.text, 'Fix issue #123');
  assert.equal(p('- [ ] a [due:: 2026-10-02] ^abc123').text, 'a');
  assert.equal(p('- [ ] a [due:: tomorrow]').due, undefined);
});

test('withStatus changes only the symbol', () => {
  const raw = '- [ ] a [due:: 2026-10-01]';
  assert.equal(withStatus(raw, p(raw), 'x'), '- [x] a [due:: 2026-10-01]');
});

test('withField replaces only that field and keeps its bracket style', () => {
  const raw = '- [ ] a #t [priority:: high] [due:: 2026-10-01]';
  assert.equal(withField(raw, p(raw), 'due', '2026-10-05'), '- [ ] a #t [priority:: high] [due:: 2026-10-05]');
  const paren = '- [ ] a (due:: 2026-10-01)';
  assert.equal(withField(paren, p(paren), 'due', '2026-10-05'), '- [ ] a (due:: 2026-10-05)');
});

test('withField inserts new fields where Tasks would', () => {
  const raw = '- [ ] a [due:: 2026-10-01]';
  assert.equal(withField(raw, p(raw), 'priority', 'high'), '- [ ] a [priority:: high] [due:: 2026-10-01]');
  assert.equal(withField(raw, p(raw), 'completion', '2026-09-24'), '- [ ] a [due:: 2026-10-01] [completion:: 2026-09-24]');
  const linked = '- [ ] a ^abc';
  assert.equal(withField(linked, p(linked), 'completion', '2026-09-24'), '- [ ] a [completion:: 2026-09-24] ^abc');
  const bare = '- [ ] a';
  assert.equal(withField(bare, p(bare), 'due', '2026-10-01'), '- [ ] a [due:: 2026-10-01]');
});

test('withField removes a field and one space', () => {
  const end = '- [x] a [due:: 2026-10-01] [completion:: 2026-09-24]';
  assert.equal(withField(end, p(end), 'completion'), '- [x] a [due:: 2026-10-01]');
  const middle = '- [ ] a [priority:: high] [due:: 2026-10-01]';
  assert.equal(withField(middle, p(middle), 'priority'), '- [ ] a [due:: 2026-10-01]');
  assert.equal(withField(middle, p(middle), 'created'), middle);
});

test('every fixture line parses and survives a no-op edit unchanged', () => {
  const file = join(__dirname, '../../test/fixtures/task-lines.md');
  const lines = readFileSync(file, 'utf8').split('\n').filter(line => line.trim());
  for (const raw of lines) {
    const t = p(raw);
    assert.equal(withStatus(raw, t, t.statusChar), raw);
    for (const f of t.fields) assert.equal(withField(raw, t, f.key, f.value), raw, raw);
  }
});

test('parseFile skips fenced blocks and records where each task is', () => {
  const content = '# X\n- [ ] one\n```tasks\n- [ ] not a task\n```\n- [x] two\n';
  const tasks = parseFile(content, 'a/b/TODO.md');
  assert.deepEqual(tasks.map(t => [t.text, t.line, t.folder]), [['one', 1, 'a/b'], ['two', 5, 'a/b']]);
  assert.equal(parseFile('- [ ] x', 'TODO.md')[0].folder, '');
  assert.equal(parseFile('- [ ] x\r\n- [ ] y\r\n', 'TODO.md')[1].raw, '- [ ] y');
});

test('withDone checks a task off with its completion date', () => {
  assert.equal(withDone('- [ ] a [due:: 2026-10-01]', true, '2026-12-12'), '- [x] a [due:: 2026-10-01] [completion:: 2026-12-12]');
  assert.equal(withDone('- [/] a', true), '- [x] a');
});

test('withDone reopens a task without its completion or cancelled date', () => {
  assert.equal(withDone('- [x] a #t [completion:: 2026-12-01]', false), '- [ ] a #t');
  assert.equal(withDone('- [-] a [cancelled:: 2026-12-01]', false), '- [ ] a');
});

test('withDone leaves a line that is not a task alone', () => {
  assert.equal(withDone('Just a note', true, '2026-12-12'), 'Just a note');
});

test('findLine finds a line where it was, where it moved, and nowhere when gone or doubled', () => {
  const lines = ['# Head', '- [ ] a', '- [ ] b'];
  assert.equal(findLine(lines, 1, '- [ ] a'), 1);
  assert.equal(findLine(['# Head', 'new', '- [ ] a'], 1, '- [ ] a'), 2);
  assert.equal(findLine(lines, 1, '- [ ] c'), undefined);
  assert.equal(findLine(['- [ ] a', 'x', '- [ ] a'], 1, '- [ ] a'), undefined);
});

test('textWithDone edits only the task line and keeps CRLF endings', () => {
  const text = '# Head\r\n- [ ] t\r\n- [ ] u\r\n';
  assert.equal(textWithDone(text, { line: 1, raw: '- [ ] t' }, true, '2026-12-12'), '# Head\r\n- [x] t [completion:: 2026-12-12]\r\n- [ ] u\r\n');
});

test('textWithDone follows a moved line and refuses a missing one', () => {
  assert.equal(textWithDone('new\n- [x] t [completion:: 2026-12-01]', { line: 0, raw: '- [x] t [completion:: 2026-12-01]' }, false), 'new\n- [ ] t');
  assert.equal(textWithDone('- [ ] other', { line: 0, raw: '- [ ] t' }, true), undefined);
});
