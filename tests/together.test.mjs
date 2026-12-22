import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stillComing } from '../src/lib/together.ts';

const here = { lat: 50.1, lng: 8.6 };
const near = { lat: 50.1005, lng: 8.6 }; // about 55 m
const far = { lat: 50.102, lng: 8.6 }; // about 220 m
const at = (min) => Date.UTC(2026, 0, 1, 20, min);
const checkin = (userId, position, min) => ({ userId, position, createdAt: new Date(at(min)).toISOString() });
const host = checkin('host', here, 10);
const coming = (userId, min) => ({ userId, kind: 'coming', at: at(min) });
const names = (responses, all, c = host) => stillComing(responses, c, all).map((r) => r.userId);

test('whoever has logged a drink at the spot is no longer on the way', () => {
  const both = [coming('a', 15), coming('b', 15)];
  assert.deepEqual(names(both, [host, checkin('a', near, 30)]), ['b']);
  assert.deepEqual(names(both, [host, checkin('a', far, 30)]), ['a', 'b']);
  assert.deepEqual(names(both, [host, checkin('a', undefined, 30)]), ['a', 'b']);
  // An older drink at the same place says nothing about this visit.
  assert.deepEqual(names(both, [host, checkin('a', near, 5)]), ['a', 'b']);
});

test('the yes may come after they arrived, and a next drink of the host keeps it that way', () => {
  assert.deepEqual(names([coming('a', 25)], [checkin('a', near, 20)]), []);
  assert.deepEqual(names([coming('a', 15)], [checkin('a', near, 30)], checkin('host', here, 45)), []);
});

test('a toast stays', () => {
  assert.deepEqual(names([{ userId: 'a', kind: 'cheers', at: at(15) }], [checkin('a', near, 30)]), ['a']);
});
