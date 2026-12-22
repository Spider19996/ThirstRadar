// SPDX-License-Identifier: GPL-3.0-or-later
// The error log of the developer menu: counts what repeats, survives a restart, and gives no secrets away.
import assert from 'node:assert/strict';
import test from 'node:test';

import { describe, merge, redact } from '../src/lib/errorLog.ts';

test('the same message counts up, with first and last time, and the list has an end', () => {
  const entry = (text, at, kind = 'error') => ({ kind, text, page: '/', count: 1, first: at, last: at });
  const list = merge(merge([], [entry('took 12 ms', 1)]), [entry('took 345 ms', 5), entry('took 12 ms', 3, 'warning')]);
  assert.deepEqual(list.map((e) => [e.kind, e.text, e.count, e.first, e.last]), [['error', 'took 345 ms', 2, 1, 5], ['warning', 'took 12 ms', 1, 3, 3]]);
  const many = merge([], Array.from({ length: 300 }, (_, i) => entry('x'.repeat(i + 1), i)));
  assert.equal(many.length, 200);
  assert.equal(many[0].last, 299);
});

test('keys, invitations and what follows an address are left out', () => {
  const text = redact(`nsec1${'q'.repeat(58)} ${'ab'.repeat(32)} https://x.de/a?key=1#b /add/secretcode`);
  assert.equal(text, 'nsec1… abababab… https://x.de/a /add/…');
});

test('what the console is given becomes one text', () => {
  assert.equal(describe(['%s is %d', 'one', 1, new TypeError('broken')]), 'one is 1 TypeError: broken');
  assert.equal(describe(['%cHello', 'color: red']), 'Hello');
  assert.equal(describe([{ code: 2, message: 'no place' }]), 'Object: no place');
  assert.equal(describe([{ a: 1 }]), '{"a":1}');
});

test('collects in a page, over a restart, only while it is on', async () => {
  const stored = new Map();
  const page = new EventTarget();
  const area = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)), removeItem: (k) => stored.delete(k) };
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define('localStorage', area);
  define('sessionStorage', { getItem: () => null });
  define('window', page);
  define('document', new EventTarget());
  define('location', { pathname: '/add/secretcode' });
  page.fetch = async () => ({ status: 404 });
  const usual = console.warn;
  console.warn = () => {};
  const log = await import('../src/lib/errorLog.ts?first');
  console.warn('before');
  assert.equal(log.errorLog(), undefined);
  log.setLogging(true);
  console.warn('one');
  console.warn('one');
  await page.fetch('https://x.de/file?secret=1');
  log.noteSocket('wss://relay.de/', 1006, true);
  assert.deepEqual(log.errorLog().entries.map((e) => [e.kind, e.text, e.count, e.page]).sort(), [
    ['network', 'GET https://x.de/file → 404', 1, '/add/…'],
    ['network', 'WebSocket wss://relay.de/ hung up (1006)', 1, '/add/…'],
    ['warning', 'one', 2, '/add/…'],
  ]);
  // The app starts again: it goes on, and counts the start.
  const again = await import('../src/lib/errorLog.ts?second');
  assert.equal(again.isLogging(), true);
  assert.deepEqual([again.errorLog().starts, again.errorLog().entries.length], [2, 3]);
  again.clearLog();
  assert.deepEqual([again.errorLog().starts, again.errorLog().entries.length], [1, 0]);
  again.setLogging(false);
  log.setLogging(false);
  console.warn('after');
  assert.equal(again.errorLog().entries.length, 0);
  console.warn = usual;
});
