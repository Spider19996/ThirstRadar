// The list of relays that can be changed for everybody: only the operator's signature counts, and nothing gets lost.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';

import { BUILT_IN, fetchList, KNOWN_RELAYS, nextList, publishList, readList, signList } from '../src/data/relays.ts';
import { startRelay } from '../tools/test-relay.mjs';

const key = generateSecretKey();
const admin = getPublicKey(key);
const swapped = ['relay.nostrhub.fr', ...BUILT_IN.use.slice(1)];

test('a signed list replaces relays, and what drops out is read for more than a year', () => {
  const list = readList(JSON.parse(JSON.stringify(signList(nextList(BUILT_IN, swapped), key, admin))), admin);
  assert.deepEqual(list.use, swapped);
  const gone = list.read.find((r) => r.name === BUILT_IN.use[0]);
  assert.ok(gone.until > Date.now() + 366 * 24 * 3_600_000);
  // What was being phased out before still is.
  assert.ok(list.read.some((r) => r.name === 'relay.primal.net'));
  // Brought back, it is in use only.
  const back = nextList(list, BUILT_IN.use);
  assert.ok(!back.read.some((r) => BUILT_IN.use.includes(r.name)));
  assert.ok(back.at > list.at);
  // Asking everybody to copy changes nothing else, and outlasts the next change.
  const copy = readList(JSON.parse(JSON.stringify(signList(nextList(list, list.use, 123), key, admin))), admin);
  assert.deepEqual([copy.use, copy.read, copy.copyAt], [list.use, list.read, 123]);
  assert.equal(nextList(copy, BUILT_IN.use).copyAt, 123);
});

test('forged, altered, unknown and too short lists are ignored', () => {
  const good = JSON.parse(JSON.stringify(signList(nextList(BUILT_IN, swapped), key, admin)));
  assert.equal(readList(good), undefined); // not the real operator
  assert.equal(readList({ ...good, content: good.content.replace('nos.lol', 'relay.edufeed.org') }, admin), undefined);
  assert.equal(readList(null, admin), undefined);
  const sign = (content) => JSON.parse(JSON.stringify(finalizeEvent({ kind: 30078, created_at: 1, tags: [['d', 'durstradar-relays']], content: JSON.stringify(content) }, key)));
  assert.equal(readList(sign({ use: ['nos.lol'], read: [] }), admin), undefined);
  assert.equal(readList(sign({ use: ['evil.example', 'nos.lol'], read: [] }), admin), undefined);
  assert.deepEqual(readList(sign({ use: ['evil.example', 'nos.lol', 'relay.angor.io'], read: [] }), admin).use, ['nos.lol', 'relay.angor.io']);
  assert.throws(() => signList(nextList(BUILT_IN, swapped), key));
  assert.throws(() => signList(nextList(BUILT_IN, ['nos.lol']), key, admin));
});

test('the newest list is found, also when a relay is down', async () => {
  const { server } = startRelay(7793);
  const urls = ['ws://localhost:7793', 'ws://localhost:7792'];
  const first = nextList(BUILT_IN, swapped);
  assert.equal(await publishList(signList(first, key, admin), urls), 1);
  await publishList(signList(nextList(first, BUILT_IN.use), key, admin), urls);
  assert.deepEqual(readList(await fetchList(urls, admin), admin).use, BUILT_IN.use);
  server.close();
});

test('the browser may connect to every relay the list can name', () => {
  const csp = readFileSync(new URL('../tools/csp.mjs', import.meta.url), 'utf8');
  for (const name of Object.keys(KNOWN_RELAYS)) assert.ok(csp.includes(`'${name}'`), name);
});
