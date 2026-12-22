import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_DRINKS, drinkIcon } from '../src/lib/drinks.ts';

test('every drink has a name and an icon of its own', () => {
  assert.equal(new Set(BASE_DRINKS.map((d) => d.name)).size, BASE_DRINKS.length);
  assert.equal(new Set(BASE_DRINKS.map((d) => drinkIcon(d.name))).size, BASE_DRINKS.length);
});
