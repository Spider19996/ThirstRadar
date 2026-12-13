// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { whatsappNumber } from '../src/lib/whatsapp.ts';
import { badges } from '../src/lib/badges.ts';
import { duration, parseWhen, ranking } from '../src/lib/stats.ts';
import { createNostrApi } from '../src/data/nostr.ts';
import { startRelay } from '../tools/test-relay.mjs';

const relay = startRelay(7799);
after(() => setTimeout(() => process.exit(), 100));

const memory = () => {
  let v = '';
  return { get: async () => v, set: async (n) => void (v = n) };
};
const phone = (demo) => createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], demo });
const account = async (name, demo) => {
  const api = phone(demo);
  await api.createAccount();
  await api.saveProfile(name);
  let profile;
  api.watchSession((p) => (profile = p));
  await new Promise((r) => setTimeout(r, 50));
  return { api, code: () => profile.friendCode };
};

test('friends, check-in, answer, restore and block without a server', async () => {
  const robin = await account('Robin');
  const anna = await account('Anna');
  const eve = await account('Eve');

  await anna.api.requestFriend(`durstradar://add/${robin.code()}`);
  const [request] = await robin.api.friends();
  assert.deepEqual([request.name, request.state], ['Anna', 'incoming']);
  await robin.api.acceptFriend(request.id);
  assert.equal((await anna.api.friends())[0].state, 'friend');

  await robin.api.checkIn({ drink: 'Bier', place: 'Zum Anker', position: { lat: 53.5, lng: 10 } });
  const [seen] = await anna.api.activeCheckins();
  assert.equal(seen.userName, 'Robin');
  assert.equal((await eve.api.activeCheckins()).length, 0);
  await anna.api.respond(seen.id, 'coming');
  assert.deepEqual((await robin.api.activeCheckins())[0].responses.map((r) => r.name), ['Anna']);

  const [annaContact] = await robin.api.friends();
  await robin.api.setNickname(annaContact.id, 'Dulli');
  assert.deepEqual([(await robin.api.friends())[0].name, (await robin.api.friends())[0].ownName], ['Dulli', 'Anna']);
  assert.equal((await robin.api.activeCheckins())[0].responses[0].name, 'Dulli');
  assert.equal((await anna.api.friends())[0].name, 'Robin');
  assert.ok(!JSON.stringify(relay.events).includes('Dulli'));

  const [entry] = await robin.api.history();
  assert.deepEqual([entry.mine, entry.with.length], [true, 1]);
  assert.equal(ranking(await robin.api.history(), await robin.api.friends())[0].together, 1);
  assert.equal((await anna.api.history()).length, 1);
  assert.equal(badges(await anna.api.history())[0].have, 1);

  await robin.api.setPhone(annaContact.id, '0170 123 45 67');
  assert.equal((await robin.api.friends())[0].phone, '491701234567');
  await assert.rejects(robin.api.setPhone(annaContact.id, 'anna'), /Handynummer/);
  assert.equal(whatsappNumber('+43 (0) 660-1234567'), '436601234567');

  await robin.api.addEntry({ drink: 'Wein', at: 1000, place: 'Damals', position: { lat: 50, lng: 8 }, with: [] });
  const old = (await robin.api.history()).find((e) => e.drink === 'Wein');
  assert.equal(old.position.lat, 50);
  await robin.api.deleteEntry(old.key);
  assert.equal((await robin.api.history()).length, 1);
  const today = new Date(2026, 0, 2, 12, 0);
  assert.equal(parseWhen('31.12.', '20:30', today), new Date(2025, 11, 31, 20, 30).getTime());
  assert.equal(parseWhen('31.2.2025', '20:30', today), null);
  assert.equal(parseWhen('3.1.2026', '20:30', today), null);

  const robinSeenBy = async () => (await anna.api.friends())[0].id;
  await robin.api.addEntry({ drink: 'Radler', at: 2000, place: 'Am See', position: { lat: 50, lng: 8 }, with: [] });
  const shared = await anna.api.friendHistory(await robinSeenBy());
  assert.ok(shared.some((e) => e.place === 'Am See' && e.with.length === 0));
  await robin.api.setShareHistory(false);
  assert.deepEqual(await anna.api.friendHistory(await robinSeenBy()), []);
  await robin.api.setAvatar('aGFsbG8=');
  assert.equal((await anna.api.friends())[0].avatar, 'aGFsbG8=');

  await robin.api.setBadges(['🤝', '<script>', '🤝']);
  assert.deepEqual((await anna.api.friends())[0].badges, ['🤝']);
  await robin.api.checkIn({ drink: 'Bier', hours: 1 });
  const short = (await anna.api.activeCheckins()).find((c) => Date.parse(c.expiresAt) - Date.parse(c.createdAt) === 3_600_000);
  assert.ok(short);
  assert.equal(duration(0, 8_100_000), '2 h 15 min');

  const wire = JSON.stringify(relay.events);
  for (const secret of ['Robin', 'Anna', 'Zum Anker', '53.5']) assert.ok(!wire.includes(secret), `${secret} readable on relay`);

  const again = phone();
  await again.restoreAccount(await robin.api.backupKey());
  assert.deepEqual((await again.friends()).map((f) => [f.name, f.state]), [['Dulli', 'friend']]);

  await robin.api.blockUser((await robin.api.friends())[0].id);
  assert.equal((await anna.api.friends()).length, 0);
  assert.equal((await anna.api.activeCheckins()).length, 0);
});

test('demo accounts only connect to demo accounts', async () => {
  const real = await account('Robin');
  const [a, b] = [await account('Gast A', true), await account('Gast B', true)];
  await assert.rejects(real.api.requestFriend(a.code()), /Demo-Code/);
  await assert.rejects(a.api.requestFriend(real.code()), /echter Code/);
  await b.api.requestFriend(a.code());
  assert.equal((await a.api.friends())[0].name, 'Gast B');
});

test('an old code stops working after renewing it', async () => {
  const robin = await account('Robin');
  const spammer = await account('Spam');
  const old = robin.code();
  await robin.api.renewCode();
  await spammer.api.requestFriend(old);
  assert.equal((await robin.api.friends()).length, 0);
});
