import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendLog } from '../src/lib/friendLog.ts';

test("a friend's log as a file has readable times and nothing that leads to the friend", () => {
  const at = new Date(2026, 11, 17, 0, 30).getTime();
  const position = { lat: 50, lng: 8 };
  const { name, entries } = JSON.parse(friendLog('Anna', [
    { key: 'a1b2c3:x', mine: false, drink: 'Bier', place: 'Stammkneipe', position, at, until: at + 60_000, with: [] },
    { key: 'a1b2c3:y', mine: false, drink: 'Wein', at, with: [] },
  ]));
  assert.equal(name, 'Anna');
  assert.match(entries[0].time, /17\.12\..*00:30/);
  assert.deepEqual({ ...entries[0], time: '' }, { time: '', drink: 'Bier', place: 'Stammkneipe', position, at, until: at + 60_000 });
  assert.deepEqual(Object.keys(entries[1]), ['time', 'drink', 'at']);
});
