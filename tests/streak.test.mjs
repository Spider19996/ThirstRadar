import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badges } from '../src/lib/badges.ts';

const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const drank = (when, drink = 'Bier') => ({ key: `${when}`, mine: true, drink, at: when, with: [] });
// Read from the longest of the series, so that nothing is cut off.
const streak = (log, facts) => badges(log, null, facts).find((b) => b.icon === '🍶').have;
// Monday to Sunday without Thursday, the 17th.
const others = [14, 15, 16, 18, 19, 20].map((day) => drank(at(day, 20)));

test('a day the log shows counts for the streak, whatever the hour', () => {
  assert.equal(streak(others), 3);
  for (const hour of [0, 3, 5, 6, 12, 23]) assert.equal(streak([...others, drank(at(17, hour, 30))]), 7, `Thursday ${hour}:30`);
});

test('what was drunk after midnight can fill the evening before, but never two days', () => {
  assert.equal(streak([...others, drank(at(18, 0, 30))]), 7);
  assert.equal(streak([drank(at(18, 0, 30)), drank(at(18, 2))]), 1);
  // Thursday and Friday evening are both missing: one of them stays open.
  assert.equal(streak([...[14, 15, 16, 19, 20].map((day) => drank(at(day, 20))), drank(at(18, 0, 30))]), 4);
});

test('only alcohol counts for the streak, also in drinks of your own', () => {
  assert.equal(streak([...others, drank(at(17, 20), 'Alkoholfreies Bier')]), 3);
  assert.equal(streak([...others, drank(at(17, 20), 'Augustiner')]), 3);
  assert.equal(streak([...others, drank(at(17, 20), 'Augustiner')], { strong: ['Augustiner'] }), 7);
});
