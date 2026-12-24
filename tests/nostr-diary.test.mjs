// SPDX-License-Identifier: GPL-3.0-or-later
// A diary that goes on for years: how it is kept, what your other devices get of it, and the badges it gave you.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { decode } from 'nostr-tools/nip19';
import { getPublicKey } from 'nostr-tools/pure';
import { pack, unpack } from '../src/data/core/pack.ts';
import { takeKept } from '../src/data/core/state.ts';
import { wrap } from '../src/data/core/wire.ts';
import { createNostrApi } from '../src/data/nostr.ts';
import { badges } from '../src/lib/badges.ts';
import { setLang } from '../src/lib/i18n.ts';
import { startRelay } from '../tools/test-relay.mjs';

await setLang('de');
const relay = startRelay(7780);
beforeEach(() => void (relay.events.length = 0));
after(() => setTimeout(() => process.exit(), 100));

const memory = () => {
  let v = '';
  return { get: async () => v, set: async (n) => void (v = n) };
};
const OWN_BEER = 'Augustiner';
const phone = (data = memory()) =>
  createNostrApi({ keyStore: memory(), data, defaultRelays: ['ws://localhost:7780'], badgeFacts: async () => ({ home: null, strong: [OWN_BEER] }) });
/** Ten drinks on each of these days. */
const tenADay = (days, drink = 'Bier') =>
  days.flatMap((day) => Array.from({ length: 10 }, (_, i) => {
    const at = new Date(2020, 0, 1 + day, 12 + i, 5).getTime();
    return { key: `manual:${day}-${i}`, mine: true, drink, place: 'Zum Anker', position: { lat: 53.5511, lng: 9.9937 }, at, until: at + 3_600_000, with: [] };
  }));
const daysFrom = (first, count, step = 1) => Array.from({ length: count }, (_, i) => first + i * step);
/** Somebody with this diary, whose monthly copy for their other devices is due. */
async function drinker(log) {
  const data = memory();
  const api = phone(data);
  await api.createAccount();
  await api.saveProfile('Robin');
  /** Rewrites what is stored, as another version or time would have. */
  const change = async (what) => {
    const s = JSON.parse(await data.get());
    await data.set(JSON.stringify({ ...s, ...(typeof what === 'function' ? what(s) : what) }));
  };
  await change({ log, snapshotAt: 0 });
  return { api, change };
}
const restored = async (api) => {
  const other = phone();
  await other.restoreAccount(await api.backupKey());
  return other;
};
const badgesOf = async (api) => badges(await api.history(), null, { picture: false, body: false, home: false, spots: 0, friends: 0, strong: [OWN_BEER], kept: Object.keys((await api.keptBadges()).dates) });
const have = async (api, icon) => (await badgesOf(api)).find((b) => b.icon === icon).have;
const reached = (list) => list.filter((b) => b.have >= b.need).map((b) => b.icon);
const keys = (log) => log.map((e) => e.key);

test('half a year in a row counts, also with ten entries a day and on a new phone', async () => {
  const log = tenADay(daysFrom(0, 180));
  const last = log.pop();
  const { api } = await drinker(log);
  await api.addEntry({ drink: last.drink, at: last.at, with: [] });
  assert.equal((await api.history()).length, 1800);
  assert.equal(await have(api, '🍶'), 180);

  const other = await restored(api);
  assert.deepEqual(await other.history(), await api.history());
  assert.equal(await have(other, '🍶'), 180);
  // Relays refuse what is larger.
  for (const event of relay.events) assert.ok(JSON.stringify(event).length < 64 * 1024);
});

test('a badge stays when the entries it was given for make way for newer ones', async () => {
  // Two weeks in a row, and from then on every other day until the diary is full.
  const log = [...tenADay(daysFrom(0, 14), OWN_BEER), ...tenADay(daysFrom(15, 386, 2))];
  assert.equal(log.length, 4000);
  const { api, change } = await drinker(log);
  const before = reached(await badgesOf(api));
  assert.ok(before.includes('🦾'));
  await api.history();
  const other = await restored(api);
  assert.deepEqual(await other.history(), log);

  relay.events.length = 0;
  await api.addEntry({ drink: 'Bier', at: log.at(-1).at + 60_000, with: [] });
  // The new entry and the badges, but nothing about the old entries.
  assert.equal(relay.events.length, 2);
  const left = await api.history();
  assert.equal(left.length, 3800);
  assert.deepEqual(keys(left).slice(0, -1), keys(log).slice(-3799));
  assert.ok(!reached(badges(left)).includes('🦾'));
  const lost = async (a) => {
    const still = reached(await badgesOf(a));
    return before.filter((icon) => !still.includes(icon));
  };
  assert.deepEqual(await lost(api), []);
  // The other device cuts its own diary and comes to the same.
  assert.deepEqual(await other.history(), left);
  assert.deepEqual(await lost(other), []);

  // One that never saw the old entries is told about the badges, at once and with each copy.
  assert.deepEqual(await (await restored(api)).keptBadges(), await api.keptBadges());
  relay.events.length = 0;
  await change({ snapshotAt: 0 });
  await api.history();
  const late = await restored(api);
  assert.deepEqual(await late.history(), left);
  assert.deepEqual(await lost(late), []);
});

/** Two weeks in a row, one drink a day. */
const fortnight = () => tenADay(daysFrom(0, 14)).filter((e) => e.key.endsWith('-0'));
const STREAK = '🦾';
const keepAll = async (api) => api.keepBadges(Object.fromEntries(reached(await badgesOf(api)).map((icon) => [icon, 1000])));

test('a badge stays yours when what it was given for is gone, on all devices and on a new one', async () => {
  const { api, change } = await drinker(fortnight());
  // Friends, places, scolds: not in the log, and not on every device.
  await api.keepBadges({ '🧭': 2000 });
  await keepAll(api);
  const { dates } = await api.keptBadges();
  assert.equal(dates['🧭'], 2000);
  assert.equal(dates[STREAK], 1000);
  const other = await restored(api);
  assert.deepEqual((await other.keptBadges()).dates, dates);

  // Lost without you deleting anything.
  await change({ log: [] });
  assert.ok(reached(await badgesOf(api)).includes(STREAK));
  // Later days do not replace the first one, and asking again sends nothing.
  const sent = relay.events.length;
  await api.keepBadges({ [STREAK]: 5000 });
  assert.equal((await api.keptBadges()).dates[STREAK], 1000);
  assert.equal(relay.events.length, sent);

  // With the monthly copy alone, once the single messages have expired.
  relay.events.length = 0;
  await change({ snapshotAt: 0 });
  await api.history();
  assert.deepEqual((await (await restored(api)).keptBadges()).dates, dates);
});

test('only deleting an entry a badge needs takes it away, everywhere, until it is reached again', async () => {
  const log = fortnight();
  const { api } = await drinker(log);
  await api.keepBadges({ '🧭': 2000 });
  await keepAll(api);
  const other = await restored(api);
  assert.ok((await other.keptBadges()).dates[STREAK]);

  // Changing one costs nothing.
  await api.editEntry(log[5].key, { drink: 'Wasser', at: log[4].at + 60_000, with: [] });
  assert.ok((await api.keptBadges()).dates[STREAK]);
  await api.editEntry(log[5].key, { drink: 'Bier', at: log[5].at, with: [] });

  await api.deleteEntry(log[5].key);
  for (const device of [api, other, await restored(api)]) {
    const { dates, lost } = await device.keptBadges();
    assert.ok(lost.includes(STREAK));
    assert.ok(!dates[STREAK]);
    // What has nothing to do with the entry stays.
    assert.equal(dates['🧭'], 2000);
    assert.ok(!reached(await badgesOf(device)).includes(STREAK));
  }
  // A device that looked before the deletion cannot bring it back.
  await other.keepBadges({ [STREAK]: 1000 });
  assert.ok(!(await api.keptBadges()).dates[STREAK]);

  await api.addEntry({ drink: 'Bier', at: log[5].at, with: [] });
  await api.keepBadges({ [STREAK]: 3000 });
  assert.equal((await other.keptBadges()).dates[STREAK], 3000);
});

test('when you wore which badge is the same story on all devices, and on a new one', async () => {
  const { api, change } = await drinker(fortnight());
  await api.setBadges([STREAK]);
  const other = await restored(api);
  // Another effect is no other badge.
  await api.setBadges([STREAK, '#0l']);
  await other.setBadges(['🧭']);
  await api.wearing();
  await api.setBadges([]);
  const story = await api.wearing();
  assert.deepEqual(story.map(([, icon]) => icon), [STREAK, '🧭', '']);
  assert.deepEqual(await other.wearing(), story);
  // Asking adds nothing and sends nothing.
  const sent = relay.events.length;
  await api.wearing();
  assert.equal(relay.events.length, sent);
  relay.events.length = 0;
  await change({ snapshotAt: 0, backupAt: 0 });
  await api.history();
  assert.deepEqual(await (await restored(api)).wearing(), story);
});

test('a badge put on with an earlier version counts from the update on', async () => {
  const { api, change } = await drinker(fortnight());
  await change({ badges: [STREAK], wearing: undefined });
  const before = Date.now();
  const [[at, icon], ...more] = await api.wearing();
  assert.equal(icon, STREAK);
  assert.ok(at >= before);
  assert.deepEqual(more, []);
  // The news of another device may come before the badge itself does.
  await change({ badges: [], wearing: [[Date.now() - 1000, STREAK]] });
  assert.equal((await api.wearing()).length, 1);
});

test('notes about badges settle in any order on whether you have them', () => {
  const notes = [['🦾', 10, 500], ['🦾', 20, 0], ['🦾', 30, 700]];
  const after = (order) => {
    const s = {};
    for (const i of order) takeKept(s, [notes[i]]);
    return s.kept['🦾'];
  };
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const [noted, since] = after(order);
    assert.ok(noted === 30 && since > 0, String(order));
  }
  for (const order of [[0, 1], [1, 0]]) assert.deepEqual(after(order), [20, 0]);
  const s = {};
  takeKept(s, [['nonsense', 1, 1], ['🦾', 'x', 1], '🦾']);
  assert.deepEqual(s.kept, {});
});

test('a device that still keeps 500 entries does not delete the older ones on the others', async () => {
  const log = tenADay(daysFrom(0, 100));
  const { api } = await drinker(log);
  await api.history();
  const sk = decode(await api.backupKey()).data;
  const says = (body) => relay.events.push(wrap({ ...body, at: Date.now() }, sk, getPublicKey(sk), 1000));
  says({ t: 'sync', removed: [...keys(log.slice(0, 500)), log[990].key] });
  // The last one can only have been deleted by hand.
  assert.deepEqual(keys(await api.history()), keys(log).filter((key) => key !== log[990].key));
});

test('what you delete is gone everywhere, also where an older copy of the diary is read later', async () => {
  const log = tenADay(daysFrom(0, 100));
  const { api } = await drinker(log);
  const other = await restored(api);
  assert.equal((await other.history()).length, 0);
  // Sends the copy.
  await api.history();
  assert.equal((await other.history()).length, 1000);
  const expires = (e) => Number(e.tags.find(([name]) => name === 'expiration')[1]);
  const copies = Math.max(...relay.events.map(expires));
  for (const i of [3, 990]) await api.deleteEntry(log[i].key);
  const sent = relay.events.length;
  const left = keys(log).filter((_, i) => i !== 3 && i !== 990);
  for (const device of [api, other]) assert.deepEqual(keys(await device.history()), left);
  assert.equal(relay.events.length, sent);
  assert.deepEqual(keys(await (await restored(api)).history()), left);
  assert.ok(expires(relay.events[sent - 1]) >= copies);
});

test('a copy settles what differs, but one that was left unread for a while only brings what is missing', async () => {
  const log = tenADay(daysFrom(0, 100));
  const { api, change } = await drinker(log);
  await api.history();
  const other = await restored(api);
  await change((s) => ({ log: s.log.map((e) => (e.key === log[995].key ? { ...e, drink: 'Wasser' } : e)), snapshotAt: 0 }));
  relay.events.length = 0;
  await api.history();
  assert.equal((await other.history())[995].drink, 'Wasser');
  const copies = relay.events.map((e) => e.id);
  await api.editEntry(log[995].key, { ...log[995], drink: 'Wein' });
  // As after an update: this device has only the newest ones, and could not read the copy when it came.
  await change((s) => ({ log: s.log.slice(-450), older: undefined, seen: s.seen.filter((id) => !copies.includes(id)), mailAt: Math.floor(Date.now() / 1000) + 1 }));
  const sent = relay.events.length;
  const now = await api.history();
  assert.deepEqual(keys(now), keys(log));
  assert.equal(now[995].drink, 'Wein');
  assert.equal(relay.events.length, sent);
});

test('a diary of the version before opens, is not sent again, and one still open in another tab loses nothing', async () => {
  const log = tenADay(daysFrom(0, 50));
  const { api, change } = await drinker(log);
  await change({ snapshotAt: Date.now(), synced: Object.fromEntries(log.map((e) => [e.key, JSON.stringify(e)])) });
  const sent = relay.events.length;
  assert.deepEqual(await api.history(), log);
  assert.equal(relay.events.length, sent);

  await api.addEntry({ drink: 'Wein', at: log.at(-1).at + 1000, with: [] });
  assert.equal(relay.events.length, sent + 1);
  // The other tab knows the newest 500. It deletes one, adds two, and lets go of the oldest.
  const all = keys(await api.history());
  let deleted;
  await change((s) => {
    assert.equal(s.log.length, 500);
    [deleted] = s.log.splice(50, 1);
    return { log: [...s.log, ...[2000, 3000].map((ms) => ({ key: `manual:tab${ms}`, mine: true, drink: 'Bier', at: log.at(-1).at + ms, with: [] }))].slice(-500) };
  });
  assert.deepEqual(keys(await api.history()), [...all.filter((key) => key !== deleted.key), 'manual:tab2000', 'manual:tab3000']);

  // What only the version before needs takes no room for longer than a month.
  await change({ snapshotAt: 0 });
  await api.history();
  await change((s) => assert.equal(s.synced, undefined));
});

test('many people on every entry still fit into the messages', async () => {
  const friends = Array.from({ length: 40 }, (_, i) => `${i}`.padStart(64, 'a'));
  const log = tenADay(daysFrom(0, 30)).map((e) => ({ ...e, with: friends }));
  const { api, change } = await drinker(log);
  // Once in the copy, once as something new.
  const other = await restored(api);
  await api.history();
  assert.deepEqual(await other.history(), log);
  await change({ log: [] });
  assert.equal((await api.history()).length, 0);
  for (const event of relay.events) assert.ok(JSON.stringify(event).length < 64 * 1024);
});

test('packing loses nothing', () => {
  const [plain] = tenADay([0]);
  const { place, position, until, ...bare } = plain;
  const log = [
    plain, bare, { ...bare, place: '' }, { ...bare, place, until }, { ...bare, position, test: true }, { ...plain, mine: false, with: ['a', 'b', 'a'] },
    { ...plain, position: { lat: 0, lng: -0.1 } }, { ...plain, position: { lat: 1e-7, lng: 12.345678901234567 } }, { ...plain, until: plain.at - 5 },
    // Nothing the app writes today; kept as it is.
    { ...plain, key: 'odd' }, { ...plain, key: 'a:b:c' }, { ...plain, at: plain.at + 0.5 }, { ...plain, position: null }, { ...plain, rating: 5 }, { ...plain, position: { lat: 1, lng: 2, accuracy: 3 } },
  ];
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(log)))), log);
});
