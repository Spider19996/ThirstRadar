import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countJoined } from '../src/data/core/state.ts';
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

const iso = (min) => new Date(Date.now() + min * 60_000).toISOString();
const drink = (id, userId, position, min, responses = []) => ({ id, userId, position, responses, createdAt: iso(min), expiresAt: iso(min + 120) });
/** Who is noted on the entries of `me`, after the host has let the guest in to a round that began ten minutes ago. */
const noted = (me, ...guests) => {
  const all = [drink('round', 'host', here, -10, [{ userId: 'guest', kind: 'coming' }]), ...guests];
  const s = { checkins: Object.fromEntries(all.map((c) => [c.id, c])), log: all.filter((c) => c.userId === me).map((c) => ({ key: c.id, mine: true, with: [] })) };
  countJoined(s, me);
  return Object.fromEntries(s.log.map((e) => [e.key, e.with.join()]));
};

test('whoever was let in counts once they drink at the spot, not while an older drink runs elsewhere', () => {
  const before = drink('before', 'guest', far, -80);
  assert.deepEqual(noted('host', before), { round: '' });
  assert.deepEqual(noted('guest', before), { before: '' });
  // Another one at home, before leaving.
  assert.deepEqual(noted('host', before, drink('home', 'guest', far, -5)), { round: '' });
  const there = drink('there', 'guest', near, -1);
  assert.deepEqual(noted('host', before, there), { round: 'guest' });
  assert.deepEqual(noted('guest', before, there), { before: '', there: 'host' });
});

test('without a place, a drink logged since the round began counts', () => {
  assert.deepEqual(noted('host', drink('there', 'guest', undefined, -1)), { round: 'guest' });
  assert.deepEqual(noted('host', drink('before', 'guest', undefined, -80)), { round: '' });
});
