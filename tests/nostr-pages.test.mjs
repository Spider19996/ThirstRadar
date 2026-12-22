// SPDX-License-Identifier: GPL-3.0-or-later
// A mailbox with more messages than one look returns.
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
const inApp = (key, data, relays) => createNostrApi({ keyStore: key, data, defaultRelays: relays, reuseMs: 60_000 });

test('a mailbox with more than 500 messages is read to the end, and copied as a whole', async () => {
  const [one, two] = [startRelay(7790), startRelay(7791)];
  const urls = ['ws://localhost:7790', 'ws://localhost:7791'];
  const [key, data] = [memory(), memory()];
  const app = inApp(key, data, urls);
  await app.createAccount();
  await app.saveProfile('Pia');
  await until(async () => one.events.length > 0 && one.events.length === two.events.length && !JSON.parse(await data.get()).outbox?.length);
  const own = one.events.length;
  const me = one.events[0].tags.find((tag) => tag[0] === 'p')[1];
  const at = Math.floor(Date.now() / 1000) - 7200;
  for (let i = 0; i < 600; i++) one.events.push(finalizeEvent({ kind: 1059, created_at: at - i * 60, tags: [['p', me]], content: 'x' }, generateSecretKey()));
  const stored = JSON.parse(await data.get()).seen.length;
  await app.checkRelays();
  assert.equal(two.events.length, 600 + own);
  const report = await app.relayReport();
  assert.deepEqual([report.messages, report.single], [600 + own, 0]);
  // Pressed while it is already copying, and with a look at another app in between, it still ends complete.
  two.events.length = 0;
  const twice = [app.checkRelays(), app.checkRelays()];
  await new Promise((done) => setTimeout(done, 150));
  await app.resume();
  await Promise.all(twice);
  assert.equal(two.events.filter((e) => e.kind === 1059).length, 600 + own);
  // The old ones count as seen from the next look on, so they are never taken for new.
  await app.setMood('🍺', 1);
  await inApp(key, data, urls).friends();
  await until(async () => JSON.parse(await data.get()).seen.length >= stored + 600);
  // A device that joins reads all of it.
  const joined = memory();
  const late = inApp(memory(), joined, urls);
  await late.restoreAccount(await app.backupKey());
  assert.ok(JSON.parse(await joined.get()).seen.length >= 600);
  one.server.close();
  two.server.close();
});
