import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logFile } from '../src/lib/logFile.ts';

test("a friend's log as a file has readable times and nothing that leads to the friend", () => {
  const at = new Date(2026, 11, 17, 0, 30).getTime();
  const position = { lat: 50, lng: 8 };
  const { name, entries } = JSON.parse(logFile('Anna', [
    { key: 'a1b2c3:x', mine: false, drink: 'Bier', place: 'Stammkneipe', position, at, until: at + 60_000, with: [] },
    { key: 'a1b2c3:y', mine: false, drink: 'Wein', at, with: [] },
  ], []));
  assert.equal(name, 'Anna');
  assert.match(entries[0].time, /17\.12\..*00:30/);
  assert.deepEqual({ ...entries[0], time: '' }, { time: '', drink: 'Bier', place: 'Stammkneipe', position, at, until: at + 60_000 });
  assert.deepEqual(Object.keys(entries[1]), ['time', 'drink', 'at']);
});

test('your own log also names who was there, and says what was made in test mode', () => {
  const at = new Date(2026, 11, 17, 20, 30).getTime();
  const file = logFile('Ich', [
    { key: 'd4e5f6:x', mine: true, drink: 'Bier', at, with: ['a1b2c3', 'gone'] },
    { key: 'd4e5f6:y', mine: true, drink: 'Wein', at, with: [], test: true },
  ], [{ id: 'a1b2c3', name: 'Anna' }]);
  const { entries } = JSON.parse(file);
  // Somebody who is no friend any more still counted as company.
  assert.deepEqual(entries[0].with, ['Anna', '?']);
  assert.equal(entries[1].with, undefined);
  assert.equal(entries[1].test, true);
  assert.doesNotMatch(file, /a1b2c3|d4e5f6/);
});
