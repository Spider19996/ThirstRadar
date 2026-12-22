// The list of relays that can be changed for everybody: only the operator's signature counts, and nothing gets lost.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';

import { BUILT_IN, fetchList, keeps, nameOf, nextList, publishList, readList, serverNameOf, signList, withStandIns } from '../src/data/relays.ts';
import { checkPicture, setServers } from '../src/lib/blossom.ts';
import { startRelay } from '../tools/test-relay.mjs';

const key = generateSecretKey();
const admin = getPublicKey(key);
const swapped = ['relay.nostrhub.fr', ...BUILT_IN.use.slice(1)];

test('a signed list replaces relays, and what drops out is read for more than a year', () => {
  const list = readList(JSON.parse(JSON.stringify(signList(nextList(BUILT_IN, { use: swapped }), key, admin))), admin);
  assert.deepEqual(list.use, swapped);
  const gone = list.read.find((r) => r.name === BUILT_IN.use[0]);
  assert.ok(gone.until > Date.now() + 366 * 24 * 3_600_000);
  // What was being phased out before still is.
  assert.ok(list.read.some((r) => r.name === 'relay.primal.net'));
  // Brought back, it is in use only.
  const back = nextList(list, { use: BUILT_IN.use });
  assert.ok(!back.read.some((r) => BUILT_IN.use.includes(r.name)));
  assert.ok(back.at > list.at);
  // Asking everybody to copy changes nothing else, and outlasts the next change.
  const copy = readList(JSON.parse(JSON.stringify(signList(nextList(list, { copyAt: 123 }), key, admin))), admin);
  assert.deepEqual([copy.use, copy.read, copy.copyAt], [list.use, list.read, 123]);
  assert.equal(nextList(copy, { use: BUILT_IN.use }).copyAt, 123);
});

test('a picture server that was added and removed again is still believed', () => {
  const added = nextList(BUILT_IN, { pictures: { use: ['my.pictures', '24242.io'], next: [] } });
  assert.equal(added.pictures.old, undefined);
  const removed = nextList(added, { pictures: BUILT_IN.pictures });
  assert.deepEqual(removed.pictures.old, ['my.pictures']);
  // It outlasts other changes, and ends when the server is chosen again.
  assert.deepEqual(readList(JSON.parse(JSON.stringify(signList(nextList(removed, { copyAt: 1 }), key, admin))), admin).pictures.old, ['my.pictures']);
  assert.equal(nextList(removed, { pictures: added.pictures }).pictures.old, undefined);
  setServers(removed.pictures);
  const x = 'a'.repeat(64);
  assert.ok(checkPicture({ x, urls: [`https://my.pictures/${x}`], w: 1, h: 1 }));
  assert.equal(checkPicture({ x, urls: [`https://evil.example/${x}`], w: 1, h: 1 }), undefined);
  setServers(BUILT_IN.pictures);
});

test('forged, altered, unknown and too short lists are ignored', () => {
  const good = JSON.parse(JSON.stringify(signList(nextList(BUILT_IN, { use: swapped }), key, admin)));
  assert.equal(readList(good), undefined); // not the real operator
  assert.equal(readList({ ...good, content: good.content.replace('nos.lol', 'relay.edufeed.org') }, admin), undefined);
  assert.equal(readList(null, admin), undefined);
  const sign = (content) => JSON.parse(JSON.stringify(finalizeEvent({ kind: 30078, created_at: 1, tags: [['d', 'durstradar-relays']], content: JSON.stringify(content) }, key)));
  assert.equal(readList(sign({ use: ['nos.lol'], read: [] }), admin), undefined);
  assert.equal(readList(sign({ use: ['nos.lol', 'x" onload=1', '//evil', 'a b.de'], read: [] }), admin), undefined);
  // The operator may add any relay and any picture server; an older list has no picture servers.
  const own = readList(sign({ use: ['relay.example', 'nos.lol'], next: ['nos.lol', 'my.relay:8443/inbox'], read: [], pictures: { use: ['my.pictures', '24242.io', 'http://evil', 'evil.example/path'], next: ['24242.io', 'media.monostr.com'], old: ['once.example', 'x y'] } }), admin);
  assert.deepEqual([own.use, own.next, own.pictures], [['relay.example', 'nos.lol'], ['my.relay:8443/inbox'], { use: ['my.pictures', '24242.io'], next: ['media.monostr.com'], old: ['once.example'] }]);
  assert.deepEqual(readList(sign({ use: ['relay.example', 'nos.lol'], read: [] }), admin).pictures, BUILT_IN.pictures);
  assert.throws(() => signList(nextList(BUILT_IN, { use: swapped }), key));
  assert.throws(() => signList(nextList(BUILT_IN, { use: ['nos.lol'] }), key, admin));
});

test('the newest list is found, also when a relay is down', async () => {
  const { server } = startRelay(7793);
  const urls = ['ws://localhost:7793', 'ws://localhost:7792'];
  const first = nextList(BUILT_IN, { use: swapped });
  assert.equal(await publishList(signList(first, key, admin), urls), 1);
  await publishList(signList(nextList(first, { use: BUILT_IN.use }), key, admin), urls);
  assert.deepEqual(readList(await fetchList(urls, admin), admin).use, BUILT_IN.use);
  server.close();
});

test('an address typed in is taken in the usual forms, and nothing else', () => {
  assert.deepEqual(['wss://Relay.Example.com/', ' relay.example.com ', 'wss://a.b:444/Inbox'].map(nameOf), ['relay.example.com', 'relay.example.com', 'a.b:444/Inbox']);
  for (const bad of ['', 'relay', 'https://relay.example.com', 'ws://relay.example.com', 'user@relay.example.com', 'a.b?x=1', 'javascript:alert(1)']) assert.equal(nameOf(bad), undefined, bad);
  assert.deepEqual(['https://Pictures.Example.com/', ' a.b:444 '].map(serverNameOf), ['pictures.example.com', 'a.b:444']);
  for (const bad of ['', 'pictures', 'http://a.b', 'wss://a.b', 'a.b/path', 'user@a.b', 'a.b?x=1']) assert.equal(serverNameOf(bad), undefined, bad);
});

test('the next in line steps in for one that has been gone for days, and is read on afterwards', () => {
  const now = Date.now();
  const list = { ...BUILT_IN, next: ['one.example', 'two.example'] };
  const gone = (days) => ({ 'nos.lol': now - days * 24 * 3_600_000 });
  assert.deepEqual(withStandIns(list, gone(2), []).standIns, []);
  const late = withStandIns(list, gone(4), []);
  // The missing one stays: friends whose app does not see it gone still send there.
  assert.deepEqual(late.use, [...list.use, 'one.example']);
  assert.ok(late.read.every((r) => r.name !== 'one.example'));
  const back = withStandIns(list, {}, late.stoodIn);
  assert.deepEqual(back.use, list.use);
  assert.ok(back.read.some((r) => r.name === 'one.example' && r.until > now));
  assert.equal(withStandIns(list, { 'nos.lol': 1, 'relay.angor.io': 1 }, []).standIns.length, 2);
});

test('a relay is tried out before it can be added', async () => {
  const { server } = startRelay(7793);
  assert.equal(await keeps('ws://localhost:7793'), true);
  assert.equal(await keeps('ws://localhost:7792'), false);
  server.close();
});

test('the browser may connect to every relay and every picture server, but only encrypted', () => {
  const csp = readFileSync(new URL('../tools/csp.mjs', import.meta.url), 'utf8');
  assert.ok(csp.includes("'wss:', 'https:'"));
  assert.ok(!/'(ws|http):'/.test(csp));
});
