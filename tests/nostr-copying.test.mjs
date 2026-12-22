// SPDX-License-Identifier: GPL-3.0-or-later
// Copying between relays that hang up or refuse.
// A file of its own, so that it runs beside the other network tests.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure';
import { createNostrApi } from '../src/data/nostr.ts';
import { setLang } from '../src/lib/i18n.ts';
import { startRelay } from '../tools/test-relay.mjs';

await setLang('de');
after(() => setTimeout(() => process.exit(), 100));

const memory = () => {
  let v = '';
  return { get: async () => v, set: async (n) => void (v = n) };
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ok) => {
  for (let i = 0; i < 80 && !(await ok()); i++) await pause(50);
  assert.ok(await ok());
};

test('copying goes on when a relay hangs up or refuses old messages, and a relay no longer in use drops out', async () => {
  let handed = 0;
  // One hangs up time and again, one takes nothing older than three days.
  const old = startRelay(7783);
  const one = startRelay(7784, () => (++handed % 40 === 0 ? false : undefined));
  const two = startRelay(7785, (e) => (e.created_at < Date.now() / 1000 - 3 * 86_400 ? 'Event timestamp too old (72 hours)' : undefined));
  const three = startRelay(7786);
  const [key, data] = [memory(), memory()];
  const app = createNostrApi({ keyStore: key, data, defaultRelays: [7784, 7785, 7786].map((port) => `ws://localhost:${port}`), oldRelays: ['ws://localhost:7783'], reuseMs: 60_000 });
  await app.createAccount();
  await app.saveProfile('Pia');
  await until(async () => three.events.length > 0 && !JSON.parse(await data.get()).outbox?.length);
  const me = three.events[0].tags.find((tag) => tag[0] === 'p')[1];
  const at = Math.floor(Date.now() / 1000);
  const mail = (age, more = []) => finalizeEvent({ kind: 1059, created_at: at - age, tags: [['p', me], ...more], content: 'x' }, generateSecretKey());
  const fresh = Array.from({ length: 150 }, (_, i) => mail(7200 + i));
  const aged = Array.from({ length: 150 }, (_, i) => mail(10 * 86_400 + i));
  old.events.push(...fresh, ...aged, mail(9000, [['expiration', String(at - 10)]]));
  await app.checkRelays();
  const has = (relay, list) => list.filter((e) => relay.events.some((x) => x.id === e.id)).length;
  assert.deepEqual([has(one, fresh), has(one, aged), has(two, fresh), has(two, aged), has(three, fresh), has(three, aged)], [150, 150, 150, 0, 150, 150]);
  const report = await app.relayReport();
  const by = (port) => report.relays.find((r) => r.name === `localhost:${port}`);
  assert.equal(report.single, 0);
  assert.deepEqual([by(7784).missing, by(7785).missing, by(7785).refused, by(7785).reason], [0, 0, 150, 'Event timestamp too old (72 hours)']);
  assert.ok(by(7783).until > Date.now() + 13 * 86_400_000);
  assert.equal(by(7783).left, 0);
  // Two weeks later it is no longer read.
  const state = JSON.parse(await data.get());
  state.readOut['ws://localhost:7783'] -= 15 * 86_400_000;
  await data.set(JSON.stringify(state));
  const later = createNostrApi({ keyStore: key, data, defaultRelays: ['ws://localhost:7784', 'ws://localhost:7785', 'ws://localhost:7786'], oldRelays: ['ws://localhost:7783'], reuseMs: 60_000 });
  await later.friends();
  const used = ['localhost:7784', 'localhost:7785', 'localhost:7786'];
  assert.deepEqual((await later.relayReport()).relays.map((r) => r.name), used);
  // Or at once by hand, but never one in use, and it stays away.
  assert.equal(await app.dropRelay('localhost:7784'), false);
  assert.equal(await app.dropRelay('localhost:7783'), true);
  assert.deepEqual((await app.relayReport()).relays.map((r) => r.name), used);
  await app.checkRelays();
  assert.deepEqual((await app.relayReport()).relays.map((r) => r.name), used);
  assert.deepEqual((await app.relayReport()).dropped, ['localhost:7783']);
  // Taken back, it is read again, with what came in meanwhile, and gets its two weeks anew.
  const missed = mail(7000);
  old.events.push(missed);
  await app.readRelay('localhost:7783');
  await app.checkRelays();
  assert.equal(has(one, [missed]), 1);
  const back = await app.relayReport();
  assert.deepEqual(back.dropped, []);
  assert.ok(back.relays.find((r) => r.name === 'localhost:7783').until > Date.now() + 13 * 86_400_000);
  for (const { server } of [old, one, two, three]) {
    for (const socket of server.clients) socket.terminate();
    server.close();
  }
});
