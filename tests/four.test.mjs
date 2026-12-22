import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flag, fourOClock } from '../src/lib/four.ts';

test('there is always a country where it has struck four', () => {
  for (const month of [0, 2, 3, 6, 8, 9, 10])
    for (let minutes = 0; minutes < 24 * 60; minutes += 15) {
      const now = new Date(Date.UTC(2026, month, 15, 0, minutes));
      assert.match(fourOClock(now, 0.99)?.time ?? '', /^(1[6-9]|2\d):/, now.toISOString());
    }
  assert.equal(flag('DE'), '🇩🇪');
});
