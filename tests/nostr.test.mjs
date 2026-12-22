// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { isRude } from '../src/lib/badwords.ts';
import { whatsappNumber } from '../src/lib/whatsapp.ts';
import { icsFor } from '../src/lib/calendar.ts';
import { badges, BADGE_ICONS, wornLabel } from '../src/lib/badges.ts';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { WebSocketServer } from 'ws';
import { en } from '../src/lib/en.ts';
import { setLang } from '../src/lib/i18n.ts';
import { enterSpots, groupMarkers, latestPerPerson, whereabouts } from '../src/lib/geo.ts';
import { BASE_DRINKS, sizesFor } from '../src/lib/drinks.ts';
import { promille } from '../src/lib/promille.ts';
import { beerRanking, beersThisMonth, duration, parseWhen, ranking } from '../src/lib/stats.ts';
import { atOneSpot, linkTogether, withCompany } from '../src/lib/together.ts';
import { createLink, createNostrApi, findShortCode } from '../src/data/nostr.ts';
import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure';
import { startRelay } from '../tools/test-relay.mjs';

await setLang('de');
const relay = startRelay(7799);
after(() => setTimeout(() => process.exit(), 100));

// For a test that would mostly sit out time limits: waits of a second or more run ten times as fast.
const hurry = (t) => {
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (run, ms, ...args) => real(run, ms >= 1000 ? ms / 10 : ms, ...args);
  t.after(() => void (globalThis.setTimeout = real));
};

const memory = () => {
  let v = '';
  return { get: async () => v, set: async (n) => void (v = n) };
};
const phone = () => createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'] });
const account = async (name) => {
  const api = phone();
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
  await anna.api.respond(seen.id, 'cheers', '🥂');
  assert.equal((await robin.api.activeCheckins())[0].responses[0].emoji, '🥂');
  assert.equal((await anna.api.activeCheckins())[0].responses[0].emoji, '🥂');
  await anna.api.respond(seen.id, 'ask');
  const [waiting] = (await robin.api.activeCheckins())[0].responses;
  assert.equal(waiting.kind, 'ask');
  await robin.api.decide((await robin.api.activeCheckins())[0].id, waiting.userId, true);
  assert.equal((await anna.api.activeCheckins())[0].responses[0].kind, 'coming');
  assert.deepEqual((await robin.api.activeCheckins())[0].responses.map((r) => r.name), ['Anna']);

  const [annaContact] = await robin.api.friends();
  await robin.api.setNickname(annaContact.id, 'Dulli');
  assert.deepEqual([(await robin.api.friends())[0].name, (await robin.api.friends())[0].ownName], ['Dulli', 'Anna']);
  assert.equal((await robin.api.activeCheckins())[0].responses[0].name, 'Dulli');
  assert.equal((await anna.api.friends())[0].name, 'Robin');
  assert.ok(!JSON.stringify(relay.events).includes('Dulli'));

  // Being let in is only interest; it counts once Anna logs a drink herself.
  assert.equal((await robin.api.history())[0].with.length, 0);
  assert.equal((await anna.api.history()).length, 0);
  await anna.api.checkIn({ drink: 'Radler' });
  const entry = (await robin.api.history()).find((e) => e.drink === 'Bier');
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
  // The second one names where the effect comes from, which may be the worn badge itself.
  assert.deepEqual((await anna.api.friends())[0].badges, ['🤝', '🤝']);
  // An effect by age or points travels along.
  await robin.api.setBadges(['🤝', '#5a']);
  assert.deepEqual((await anna.api.friends())[0].badges, ['🤝', '#5a']);
  await robin.api.setBadges(['🤝', '🤝']);
  assert.equal(wornLabel(['🤝']), '🤝 Anstoßer');
  await robin.api.checkIn({ drink: 'Bier', hours: 1 });
  const short = (await anna.api.activeCheckins()).find((c) => Date.parse(c.expiresAt) - Date.parse(c.createdAt) === 3_600_000);
  assert.ok(short);
  assert.equal(duration(0, 8_100_000), '2 h 15 min');

  const wire = JSON.stringify(relay.events);
  // As a word: four letters in a row also turn up by chance inside sealed text.
  for (const secret of ['Robin', 'Anna', 'Zum Anker', '53.5']) assert.ok(!new RegExp(`(?<![A-Za-z0-9+/])${secret.replace('.', '\\.')}(?![A-Za-z0-9+/])`).test(wire), `${secret} readable on relay`);

  const again = phone();
  await again.restoreAccount(await robin.api.backupKey());
  assert.deepEqual((await again.friends()).map((f) => [f.name, f.state]), [['Dulli', 'friend']]);

  const diary = (await robin.api.history()).length;
  await robin.api.checkIn({ drink: 'Kaffee' });
  const mistake = (await anna.api.activeCheckins()).find((c) => c.drink === 'Kaffee');
  await anna.api.respond(mistake.id, 'coming');
  await robin.api.retractCheckin((await robin.api.activeCheckins()).find((c) => c.drink === 'Kaffee').id);
  assert.ok(!(await anna.api.activeCheckins()).some((c) => c.drink === 'Kaffee'));
  assert.ok(!(await anna.api.history()).some((e) => e.drink === 'Kaffee'));
  assert.equal((await robin.api.history()).length, diary);

  await robin.api.removeFriend((await robin.api.friends())[0].id);
  assert.equal((await anna.api.friends()).length, 0);
  // Only Anna's own round is left.
  assert.deepEqual((await anna.api.activeCheckins()).map((c) => c.drink), ['Radler']);
});

test('an old code stops working after renewing it', async () => {
  const robin = await account('Robin');
  const spammer = await account('Spam');
  const old = robin.code();
  await robin.api.renewCode();
  await spammer.api.requestFriend(old);
  assert.equal((await robin.api.friends()).length, 0);
});

test('an invite code is renewed after use unless it is kept', async () => {
  const robin = await account('Robin');
  const [anna, ben, cem] = [await account('Anna'), await account('Ben'), await account('Cem')];
  const first = robin.code();
  await anna.api.requestFriend(first);
  await ben.api.requestFriend(first);
  assert.deepEqual((await robin.api.friends()).map((f) => f.name), ['Anna']);
  assert.notEqual(robin.code(), first);

  await robin.api.setKeepCode(true);
  const kept = robin.code();
  await ben.api.requestFriend(kept);
  await cem.api.requestFriend(kept);
  assert.equal((await robin.api.friends()).length, 3);
  assert.equal(robin.code(), kept);
});

/** A long, busy history that still fits into the 500 entries the app keeps. */
function history(home) {
  const log = [];
  const drinks = ['Bier', 'Radler', 'Wein', 'Cocktail', 'Alkoholfrei', 'Kaffee', ...Array.from({ length: 10 }, (_, i) => `Own ${i}`)];
  const add = (at, more = {}) =>
    log.push({ key: `${log.length}`, mine: log.length % 2 === 0, drink: drinks[log.length % drinks.length], at: at.getTime(), with: ['a'], ...more });
  // Every day of one year that a badge asks for, and every month and weekday.
  for (let m = 0; m < 12; m++) for (let d = 1; d <= 7; d++) add(new Date(2026, m, d, 12));
  for (const [m, d] of [[2, 14], [5, 14], [4, 23], [4, 30], [10, 1], [10, 3], [10, 31], [11, 11], [12, 6], [12, 24], [12, 31], [11, 13]])
    add(new Date(2026, m - 1, d, 18));
  add(new Date(2027, 5, 1, 18));
  add(new Date(2028, 5, 1, 9), { drink: 'Kaffee' });
  // Water beside something else, and meetings without alcohol.
  for (let d = 1; d <= 10; d++) for (const drink of ['Wasser', 'Alkoholfrei']) add(new Date(2028, 6, d, 18), { drink });
  // Many friends, big rounds, places and journeys, and a lot of company at home.
  for (let i = 0; i < 120; i++)
    add(new Date(2027, 0, 1 + i, 18), {
      drink: i % 2 ? 'Alkoholfrei' : 'Kaffee',
      place: `Place ${i < 100 ? i : 0}`,
      position: { lat: 50 + (i % 12), lng: 8 },
      with: i < 60 ? ['a', 'b', 'c', 'd', 'e', `f${i % 30}`, 'g', 'h', 'i', 'j'] : ['a'],
    });
  for (let i = 0; i < 60; i++) add(new Date(2027, 6, 1 + i, 18), { mine: i < 55, place: `Place ${i % 12}`, position: home, with: [`f${i % 12}`, 'a'] });
  for (let i = 0; i < 60; i++) add(new Date(2027, 7, 1 + i, 18), { place: 'Place 0' });
  return log;
}

/** Fifty evenings of every basic drink with alcohol, and each of its kinds on five of them. */
function drinking() {
  const alcoholic = BASE_DRINKS.filter((d) => d.abv > 0);
  const log = [];
  const add = (at, drink) => log.push({ key: `${log.length}`, mine: true, drink, at: at.getTime(), with: ['a'] });
  for (const { name, family } of alcoholic) for (let i = 0; i < (family ? 5 : 1); i++) add(new Date(2027, 2, 1 + i, 18), name);
  for (const base of ['Bier', 'Wein']) for (let i = 0; i < 50; i++) add(new Date(2027, 0, 2 + i, 18), base);
  for (const base of ['Sekt', 'Cocktail', 'Longdrink', 'Likör', 'Schnaps', 'Whisky']) for (let i = 0; i < 25; i++) add(new Date(2027, 0, 2 + i, 18), base);
  for (const [m, d, drink] of [[12, 5, 'Glühwein'], [12, 31, 'Sekt'], [4, 23, 'Bier'], [7, 2, 'Aperol Spritz'], [9, 20, 'Bier'], [10, 8, 'Bier']])
    add(new Date(2027, m - 1, d, 18), drink);
  return log;
}

/** Histories for the badges about hours, mixtures, places, company and dates; each fits the app's 500 entries. */
function outings(home) {
  const away = { lat: home.lat + 2, lng: home.lng };
  const list = () => {
    const log = [];
    const add = (at, drink = 'Bier', more = {}) => log.push({ key: `${log.length}`, mine: true, drink, at: at.getTime(), with: ['a'], ...more });
    return [log, add];
  };
  const drinks = BASE_DRINKS.map((d) => d.name);
  const basics = ['Bier', 'Wein', 'Sekt', 'Cocktail', 'Longdrink', 'Likör', 'Schnaps', 'Whisky'];

  // Every hour, the odd minutes, every fixed date and everything around Easter and Advent.
  const [clock, at] = list();
  for (let h = 0; h < 24; h++) for (let i = 0; i < 2; i++) at(new Date(2027, 0, 4 + i, h, 1));
  for (let i = 0; i < 5; i++) at(new Date(2027, 0, 10 + i, 3));
  for (const [h, m] of [[11, 55], [11, 11], [0, 0], [22, 22], [12, 34], [13, 37], [4, 20], [18, 0], [20, 15], [2, 22]]) at(new Date(2027, 0, 20, h, m));
  at(new Date(2027, 0, 3, 9));
  at(new Date(2027, 0, 4, 23));
  for (const [m, d] of [[1, 6], [2, 2], [3, 8], [3, 14], [3, 17], [3, 20], [4, 1], [5, 1], [5, 4], [6, 9], [6, 21], [6, 24], [7, 7], [8, 8], [8, 16], [9, 9], [9, 19], [9, 22], [11, 1], [11, 9], [11, 10], [12, 21], [12, 25], [12, 26], [3, 3], [2, 22], [12, 12], [5, 5], [10, 10], [8, 15], [7, 31], [9, 27]])
    at(new Date(2027, m - 1, d, 18));
  // Easter 2027 is on 28 March.
  for (const off of [-48, -47, -46, -2, 0, 1, 49, 50, 60]) at(new Date(2027, 2, 28 + off, 18));
  for (const [m, d] of [[5, 9], [11, 28], [12, 5], [12, 12], [12, 19]]) at(new Date(2027, m - 1, d, 17));
  at(new Date(2028, 1, 29, 18));
  at(new Date(2028, 9, 13, 18), 'Sekt');

  // The same drink ten days running, every mixture, and each drink in summer and winter.
  const [bar, pour] = list();
  for (let i = 0; i < 10; i++) for (const d of basics) pour(new Date(2027, 2, 1 + i, 18), d);
  for (let i = 0; i < 2; i++) for (const d of drinks) pour(new Date(2027, 2, 20 + i, 18 + i), d);
  for (const d of basics) for (const m of [6, 0]) pour(new Date(2027, m, 15, 18), d);
  pour(new Date(2027, 6, 2, 18), 'Glühwein');
  pour(new Date(2027, 7, 1, 23), 'Bier');
  pour(new Date(2027, 7, 2, 9), 'Bier');
  for (const [day, order] of [[3, ['Bier', 'Wasser', 'Bier']], [4, ['Wein', 'Saft', 'Wein']]])
    order.forEach((d, i) => pour(new Date(2027, 7, day, 19 + i), d));

  // Every drink at ten places, at home and far away.
  const [map, go] = list();
  for (const d of basics) {
    for (let i = 0; i < 10; i++) go(new Date(2027, 3, 1 + i, 18), d, { place: `Bar ${i}`, position: away });
    go(new Date(2027, 4, 1, 18), d, { place: 'Zuhause', position: home });
  }

  // A full month with many friends, joining late, both days of ten weekends, and old friends again.
  const [circle, meet] = list();
  for (let i = 0; i < 100; i++) meet(new Date(2027, 0, 1 + i, 18), 'Bier', { with: ['a', `f${i % 30}`] });
  for (let i = 0; i < 30; i++) meet(new Date(2027, 5, 1 + i, 19), 'Bier', { mine: false, with: ['a', 'b'] });
  meet(new Date(2029, 0, 1, 18));

  return [clock, bar, map, circle];
}

test('at least 500 different badges, all of them reachable', () => {
  const home = { lat: 50, lng: 8 };
  const log = history(home);
  assert.ok(log.length <= 500);
  const all = badges(log, home, { picture: true, body: true, home: true, spots: 10, friends: 20, scoldsGiven: 50, scoldsGot: 50, hosted: 50, zimmermann: 50 });
  const drunk = drinking();
  assert.ok(drunk.length <= 500, `${drunk.length}`);
  // Half a year in a row, for the longest streak.
  const daily = Array.from({ length: 180 }, (_, i) => ({ key: `${i}`, mine: true, drink: 'Bier', at: new Date(2027, 0, 1 + i, 18).getTime(), with: [] }));
  const reached = new Set([...all, ...badges(drunk), ...badges(daily)].filter((b) => b.have >= b.need).map((b) => b.title));
  assert.ok(all.length >= 500, `${all.length}`);
  for (const list of outings(home)) {
    assert.ok(list.length <= 500, `${list.length}`);
    for (const b of badges(list, home)) if (b.have >= b.need) reached.add(b.title);
  }
  for (const field of ['title', 'goal']) assert.equal(new Set(all.map((b) => b[field])).size, all.length, `${field} is used twice`);
  assert.deepEqual(all.filter((b) => !reached.has(b.title)).map((b) => b.title), []);
  assert.equal(BADGE_ICONS.size, all.length, 'icons must be unique');
  assert.deepEqual(badges([], home).filter((b) => b.have > 0), []);
});

test('markers at one spot become one', () => {
  const groups = groupMarkers([{ lat: 50, lng: 8, label: 'A' }, { lat: 50.0001, lng: 8, label: 'B' }, { lat: 51, lng: 8, label: 'C' }]);
  assert.deepEqual(groups.map((g) => g.labels), [['A', 'B'], ['C']]);
});

test('the blood alcohol estimate stays in a plausible range', () => {
  const body = { sex: 'm', weight: 80, height: 180, age: 30 };
  const beer = { at: 0, ml: 500, abv: 5 };
  assert.ok(Math.abs(promille([beer], body, 0) - 0.29) < 0.02);
  assert.ok(promille([beer], { ...body, sex: 'f', weight: 60, height: 165 }, 0) > 0.4);
  assert.equal(promille([beer], body, 5 * 3_600_000), 0);
});

test('every translated text has an English version', async () => {
  const missing = [];
  for (const file of readdirSync('src', { recursive: true }).filter((f) => /\.tsx?$/.test(f)))
    for (const [, text] of readFileSync(`src/${file}`, 'utf8').matchAll(/(?<![\w.])t\('((?:[^'\\]|\\.)*)'/g))
      if (!en[text.replace(/\\(.)/g, '$1')]) missing.push(text);
  assert.deepEqual(missing, []);
  await setLang('en');
  assert.deepEqual(badges([]).filter((b) => /[äöüß]/i.test(b.title + b.goal + b.category)), []);
  await setLang('de');
});

test('no German text reaches the screen untranslated', () => {
  const raw = [];
  for (const file of readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.tsx'))) {
    const source = ts.createSourceFile(file, readFileSync(`src/${file}`, 'utf8'), ts.ScriptTarget.Latest, true);
    const walk = (node) => {
      if (ts.isJsxText(node) && /[a-zäöü]{3}/.test(node.text)) raw.push(`${file}: ${node.text.trim()}`);
      // These show what they are given; the caller has to translate.
      if (ts.isCallExpression(node) && ['confirm', 'field'].includes(node.expression.getText()))
        for (const arg of node.arguments.slice(1)) if (ts.isStringLiteral(arg)) raw.push(`${file}: ${arg.text}`);
      ts.forEachChild(node, walk);
    };
    walk(source);
  }
  assert.deepEqual(raw, []);
});

test('a second device signs in by code and both stay in step', async () => {
  const robin = await account('Robin');
  const anna = await account('Anna');
  await anna.api.requestFriend(robin.code());
  await robin.api.acceptFriend((await robin.api.friends())[0].id);
  await robin.api.addEntry({ drink: 'Wein', at: Date.now() - 3_600_000, with: [] });

  const pc = phone();
  const link = createLink(['ws://localhost:7799']);
  await robin.api.linkDevice(link.code, '123456');
  const offer = await link.offer;
  assert.equal(offer.pin, '123456');
  await pc.restoreAccount(offer.key);
  assert.equal((await pc.friends())[0].name, 'Anna');
  assert.deepEqual((await pc.history()).map((e) => e.drink), ['Wein']);

  await pc.checkIn({ drink: 'Bier' });
  assert.equal((await robin.api.activeCheckins())[0].mine, true);
  assert.equal((await robin.api.history()).length, 2);

  await robin.api.deleteEntry((await robin.api.history())[0].key);
  assert.equal((await pc.history()).length, 1);

  await robin.api.endCheckin((await robin.api.activeCheckins())[0].id);
  assert.equal((await pc.activeCheckins()).length, 0);

  // Signing out the others from the phone: the PC is out, a device that signs in afterwards stays.
  await robin.api.signOutOthers();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await pc.friends().catch(() => {});
  assert.equal(await pc.backupKey(), null);
  assert.ok(await robin.api.backupKey());
  const later = phone();
  await later.restoreAccount(await robin.api.backupKey());
  await later.friends();
  assert.ok(await later.backupKey());
});

test('a place announces each visit once, and the map shows one pin per person', () => {
  const spots = [{ name: 'Pub', lat: 50, lng: 8 }];
  const arrived = enterSpots(spots, [], { lat: 50.0005, lng: 8 });
  assert.deepEqual(arrived.entered.map((s) => s.name), ['Pub']);
  // 120 m: not close enough to arrive, not far enough to have left.
  const nearby = { lat: 50.00108, lng: 8 };
  assert.deepEqual(enterSpots(spots, [], nearby).entered, []);
  assert.deepEqual(enterSpots(spots, arrived.inside, nearby), { inside: arrived.inside, entered: [] });
  assert.deepEqual(enterSpots(spots, arrived.inside, { lat: 51, lng: 8 }).inside, []);
  assert.deepEqual(latestPerPerson([{ userId: 'a', n: 1 }, { userId: 'b', n: 2 }, { userId: 'a', n: 3 }]).map((c) => c.n), [1, 2]);
});

test('whoever is coming shows up on the map at that spot', () => {
  const at = (lat) => ({ lat, lng: 8 });
  const found = whereabouts([
    { userId: 'anna', userName: 'Anna', drink: 'Bier', position: at(50), createdAt: '2', responses: [{ userId: 'me', name: 'Robin', kind: 'coming' }, { userId: 'ben', name: 'Ben', kind: 'cheers' }] },
    { userId: 'me', userName: 'Robin', drink: 'Wein', position: at(51), createdAt: '1', responses: [] },
  ]);
  assert.deepEqual(found.map((p) => [p.name, p.position.lat, p.joined]), [['Anna', 50, false], ['Robin', 50, true]]);
});

test('a short code is enough to send a friend request', async () => {
  const robin = await account('Robin');
  const anna = await account('Anna');
  const short = await robin.api.shareCode();
  assert.match(short, /^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  await anna.api.requestFriend(`Be my friend!\nIn the app: code ${short}\nhttps://example.org/ThirstRadar`);
  assert.deepEqual((await robin.api.friends()).map((f) => f.name), ['Anna']);
  assert.notEqual(await robin.api.shareCode(), short);
  await assert.rejects(anna.api.requestFriend('AAAA-BBBB'), /abgelaufen/);
  assert.equal(findShortCode(' abcd efgh '), 'ABCDEFGH');
  assert.equal(findShortCode('hello'), undefined);
});

test('glass sizes fit the drink and keep the own one', () => {
  assert.ok(sizesFor({ name: 'Bier', ml: 500, abv: 5 }).includes(300));
  assert.deepEqual(sizesFor({ name: 'Shot', ml: 30, abv: 40 }), [20, 30, 40]);
});

test('everybody at a spot shows up for mutual friends, and leaves it by reporting elsewhere', async () => {
  const [micha, robin, cem] = [await account('Micha'), await account('Robin'), await account('Cem')];
  for (const [a, b] of [[micha, robin], [micha, cem], [robin, cem]]) {
    await b.api.requestFriend(a.code());
    const request = (await a.api.friends()).find((f) => f.state === 'incoming');
    await a.api.acceptFriend(request.id);
    await b.api.friends();
  }
  await micha.api.checkIn({ drink: 'Bier', position: { lat: 50, lng: 8 } });
  const theirs = (await robin.api.activeCheckins()).find((c) => c.userName === 'Micha');
  await robin.api.respond(theirs.id, 'coming');
  const where = async () => Object.fromEntries(whereabouts(await cem.api.activeCheckins()).map((p) => [p.name, p.position?.lat]));
  assert.deepEqual(await where(), { Micha: 50, Robin: 50 });
  await robin.api.checkIn({ drink: 'Bier', position: { lat: 51, lng: 8 } });
  assert.deepEqual(await where(), { Micha: 50, Robin: 51 });
});

test('company stays when the next drink is added', () => {
  const position = { lat: 50, lng: 8 };
  const old = { userId: 'me', position, responses: [{ userId: 'anna', kind: 'coming' }, { userId: 'ben', kind: 'cheers' }] };
  const next = { userId: 'me', position, responses: [] };
  assert.deepEqual(withCompany(next, [next, old]).map((r) => r.userId), ['anna']);
  const elsewhere = { userId: 'me', position: { lat: 51, lng: 8 }, responses: [] };
  assert.deepEqual(withCompany(elsewhere, [elsewhere, old]), []);
});

test('one line for each drink at a spot', () => {
  const at = { lat: 50, lng: 8 };
  const [spot] = groupMarkers([['Micha', 'Bier'], ['Anna', 'Wein'], ['Robin', 'Bier']].map(([name, drink]) => ({ ...at, name, drink })));
  assert.deepEqual([spot.count, spot.labels], [3, ['Micha, Robin trinken Bier', 'Anna trinkt Wein']]);
});

test('drinking at one spot at one time counts as together', () => {
  const at = { lat: 50, lng: 8 };
  const log = [{ key: 'a', mine: true, drink: 'Bier', at: 1000, until: 9000, position: at, with: [] }];
  const histories = { anna: { entries: [{ at: 5000, position: at }] }, ben: { entries: [{ at: 20_000_000, position: at }] } };
  linkTogether(log, histories);
  linkTogether(log, histories);
  assert.deepEqual(log[0].with, ['anna']);
  assert.deepEqual(atOneSpot([{ position: at }, {}, { position: at }]).map((g) => g.length), [2, 1]);
});

test('a mood reaches friends and goes away', async () => {
  const [a, b] = [await account('Alma'), await account('Bert')];
  await a.api.requestFriend(b.code());
  await b.api.acceptFriend((await b.api.friends())[0].id);
  await a.api.friends();
  await a.api.setMood('😎', 8);
  assert.deepEqual((await b.api.moods()).map((m) => m.emoji), ['😎']);
  await a.api.setMood(null, 8);
  assert.deepEqual(await b.api.moods(), []);
  await b.api.setNotifyWishes({ noFree: true, everyMinutes: 30, oncePerPlace: false });
  await a.api.friends();
  assert.equal((await b.api.notifyWishes()).everyMinutes, 30);
});

test('two friends: badges, drinking together and held-back notifications', async () => {
  const rings = [];
  const withPush = () => createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], push: async (tokens, note) => void (tokens.length && rings.push(note)) });
  const join = async (api, name) => {
    await api.createAccount();
    await api.saveProfile(name);
    let profile;
    api.watchSession((p) => (profile = p));
    await new Promise((r) => setTimeout(r, 50));
    return () => profile.friendCode;
  };
  const [a, b] = [withPush(), withPush()];
  await join(a, 'Ada');
  const code = await join(b, 'Bo');
  await a.requestFriend(code());
  await b.acceptFriend((await b.friends())[0].id);
  await a.friends();
  await b.registerPushToken('https://fcm.googleapis.com/fcm/send/bo');
  await a.friends();

  // Ada's unlocked badges can be looked at by Bo.
  const [icon] = badges([{ key: 'x', mine: true, drink: 'Bier', at: Date.now(), with: [] }]).filter((x) => x.have >= x.need).map((x) => x.icon);
  await a.setUnlocked([icon]);
  assert.deepEqual((await b.friends())[0].unlocked, [icon]);

  // Both at the same spot without tapping anything: it counts as together.
  const position = { lat: 50, lng: 8 };
  await a.checkIn({ drink: 'Bier', position });
  await b.checkIn({ drink: 'Wein', position });
  await a.history();
  await b.history();
  assert.ok((await a.history()).some((e) => e.mine && e.with.length === 1), 'Ada counts Bo');
  assert.ok((await b.history()).some((e) => e.mine && e.with.length === 1), 'Bo counts Ada');

  // Bo wants no alcohol-free news.
  await b.setNotifyWishes({ noFree: true, everyMinutes: 0, oncePerPlace: false });
  await a.friends();
  rings.length = 0;
  await a.checkIn({ drink: 'Kaffee', position });
  assert.deepEqual(rings.filter((n) => n.kind === 'checkin'), []);
  await a.checkIn({ drink: 'Bier', position });
  assert.equal(rings.filter((n) => n.kind === 'checkin').length, 1);

  // Telling off rings too, whatever Bo wants to hear about check-ins.
  rings.length = 0;
  await a.setMood('🥳', 4);
  assert.deepEqual(rings.map((n) => [n.kind, n.drink]), [['mood', '🥳']]);
  rings.length = 0;
  await a.setMood(null, 4);
  await a.scold((await a.friends())[0].id);
  assert.deepEqual(rings.map((n) => n.kind), ['scold']);

  // Bo switches off scolding and mood from Ada alone.
  await b.setFriendOff((await b.friends())[0].id, ['scold', 'mood', 'nonsense']);
  assert.deepEqual(Object.values(await b.friendOff()), [['scold', 'mood']]);
  await a.friends();
  rings.length = 0;
  await a.setMood('🥳', 4);
  await a.scold((await a.friends())[0].id);
  assert.deepEqual(rings, []);
  await a.checkIn({ drink: 'Bier', position });
  assert.equal(rings.filter((n) => n.kind === 'checkin').length, 1);
});

test('swear words do not travel in a notification', async () => {
  const rings = [];
  const make = async (name, push) => {
    const api = createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], push });
    await api.createAccount();
    await api.saveProfile(name);
    let profile;
    api.watchSession((p) => (profile = p));
    await new Promise((r) => setTimeout(r, 50));
    return { api, code: () => profile.friendCode };
  };
  const ada = await make('Ada', async (_, note) => void rings.push(note));
  const bo = await make('Bo');
  await bo.api.requestFriend(ada.code());
  await ada.api.acceptFriend((await ada.api.friends())[0].id);
  await bo.api.registerPushToken('https://fcm.googleapis.com/x');
  await ada.api.friends();
  await ada.api.checkIn({ drink: 'Bier', place: 'Arschloch' });
  assert.equal(rings.at(-1).place, '');
  assert.equal(rings.at(-1).drink, 'Bier');
});

test('a friend can award leaving without a word', async () => {
  const [ada, bo] = [await account('Ada'), await account('Bo')];
  await bo.api.requestFriend(ada.code());
  await ada.api.acceptFriend((await ada.api.friends())[0].id);
  await bo.api.friends();
  await ada.api.zimmermann((await ada.api.friends())[0].id);
  await ada.api.zimmermann((await ada.api.friends())[0].id);
  assert.equal((await bo.api.scolds()).zimmermann, 1);
  assert.equal((await bo.api.gone())[0].name, 'Bo');
  assert.equal((await ada.api.gone())[0].name, 'Bo');
  // Somebody who only knows Ada hears of it, without getting the badge.
  const cy = await account('Cy');
  await cy.api.requestFriend(ada.code());
  await ada.api.acceptFriend((await ada.api.friends()).find((f) => f.state === 'incoming').id);
  await cy.api.friends();
  await ada.api.zimmermann((await ada.api.friends()).find((f) => f.name === 'Bo').id);
  assert.deepEqual((await cy.api.gone()).map((g) => g.name), ['Bo']);
  assert.equal((await cy.api.scolds()).zimmermann, 0);
  // Ada takes it back: it is gone for everybody and no longer counts for Bo.
  assert.equal((await ada.api.gone())[0].mine, true);
  assert.equal((await bo.api.gone())[0].mine, false);
  await ada.api.ungone();
  assert.deepEqual(await ada.api.gone(), []);
  assert.deepEqual(await bo.api.gone(), []);
  assert.equal((await bo.api.scolds()).zimmermann, 0);
  assert.deepEqual(await cy.api.gone(), []);
  await ada.api.zimmermann((await ada.api.friends()).find((f) => f.name === 'Bo').id);
  assert.equal((await bo.api.scolds()).zimmermann, 1);
  await cy.api.dismissGone();
  assert.deepEqual(await cy.api.gone(), []);
});

test('scolding counts once a day however often it is done, and test mode keeps friends out', async () => {
  let testing = false;
  const a = createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], quiet: async () => testing });
  await a.createAccount();
  await a.saveProfile('Ari');
  const b = await account('Bea');
  await a.requestFriend(b.code());
  await b.api.acceptFriend((await b.api.friends())[0].id);
  const [bea] = await a.friends();
  await a.scold(bea.id);
  await a.scold(bea.id);
  assert.equal((await a.scolds()).given, 1);
  assert.deepEqual((await b.api.scolds()).today, ['Ari']);
  // Taken note of, it goes away until it happens again.
  await b.api.dismissScolds();
  assert.deepEqual((await b.api.scolds()).today, []);
  await a.scold(bea.id);
  assert.deepEqual((await b.api.scolds()).today, ['Ari']);

  testing = true;
  await a.checkIn({ drink: 'Bier' });
  assert.equal((await a.activeCheckins()).length, 1);
  assert.deepEqual(await b.api.activeCheckins(), []);
  assert.deepEqual(await b.api.friendHistory((await b.api.friends())[0].id), []);
});

test('the beer ranking counts this month and puts those without a number last', () => {
  const now = new Date(2026, 11, 17).getTime();
  const at = (month) => new Date(2026, month, 3).getTime();
  const log = [{ drink: 'Pils', at: at(11) }, { drink: 'Bier', at: at(11) }, { drink: 'Wein', at: at(11) }, { drink: 'Bier', at: at(10) }, { drink: 'Bier', at: at(11), test: true }];
  assert.equal(beersThisMonth(log, now), 2);
  const friend = (id, beers) => ({ id, name: id, state: 'friend', beers });
  assert.deepEqual(beerRanking(2, [friend('a'), friend('b', 5)], 'Du').map((r) => r.id), ['b', 'me', 'a']);
});

test('news reaches an open screen without waiting for the next look', async () => {
  const a = createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], reuseMs: 60_000 });
  await a.createAccount();
  await a.saveProfile('Ada');
  let profile;
  a.watchSession((p) => (profile = p));
  await new Promise((r) => setTimeout(r, 50));
  const b = await account('Bo');
  const news = new Promise((done) => a.onSynced(done));
  await new Promise((r) => setTimeout(r, 200));
  await b.api.requestFriend(profile.friendCode);
  await news;
  await new Promise((r) => setTimeout(r, 400));
  assert.equal((await a.friends()).length, 1);
});

test('the app does not wait for a mailbox and delivers later', async () => {
  const [key, data] = [memory(), memory()];
  const open = (relay) => createNostrApi({ keyStore: key, data, defaultRelays: [relay], reuseMs: 60_000 });
  // Nothing listens there: whatever you do works all the same, and is kept.
  const offline = open('ws://localhost:1');
  await offline.createAccount();
  await offline.saveProfile('Uli');
  await offline.setMood('😎', 1);
  assert.equal((await offline.moods())[0].emoji, '😎');
  assert.ok(JSON.parse(await data.get()).outbox.length > 0);
  // Back online it goes out by itself.
  const online = open('ws://localhost:7799');
  await online.setMood('🥳', 1);
  for (let i = 0; i < 100 && JSON.parse(await data.get()).outbox?.length; i++) await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(JSON.parse(await data.get()).outbox, []);
});

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ok) => {
  for (let i = 0; i < 80 && !(await ok()); i++) await pause(50);
  assert.ok(await ok());
};
const inApp = (key, data, relays) => createNostrApi({ keyStore: key, data, defaultRelays: relays, reuseMs: 60_000 });

test('starting shows what is stored although a mailbox keeps silent and something is being saved', async (t) => {
  hurry(t);
  const silent = new WebSocketServer({ port: 7798, host: '127.0.0.1' });
  const [key, data] = [memory(), memory()];
  const before = inApp(key, data, ['ws://localhost:7799']);
  await before.createAccount();
  await before.saveProfile('Ida');
  await before.setMood('😎', 1);
  const app = inApp(key, data, ['ws://localhost:7798']);
  const saving = app.setMood('🥳', 1);
  const start = Date.now();
  assert.equal((await app.moods())[0].emoji, '😎');
  assert.ok(Date.now() - start < 1000);
  // Not asked yet, so "nobody" would be a guess.
  assert.equal(app.looked(), false);
  await saving;
  assert.equal(app.looked(), true);
  // Said only once it missed more than one look.
  assert.equal(app.relays()[0].downFor, 0);
  await app.resume();
  await app.resume();
  assert.equal(app.relays()[0].downFor, 0);
  silent.close();
});

test('only news is fetched, what was sent late is still found, and coming back looks at once', async () => {
  const [key, data] = [memory(), memory()];
  const sender = await account('Liv');
  const app = inApp(key, data, ['ws://localhost:7799']);
  await app.createAccount();
  await app.saveProfile('Kim');
  let profile;
  app.watchSession((p) => (profile = p));
  await pause(50);
  await sender.api.requestFriend(profile.friendCode);
  const [asked] = relay.events.slice(-1);
  // As if it had been written yesterday without a network and reached the mailbox just now.
  const stored = JSON.parse(await data.get());
  await data.set(JSON.stringify({ ...stored, mailAt: asked.created_at + 24 * 3600 }));
  const later = inApp(key, data, ['ws://localhost:7799']);
  await later.friends();
  await until(async () => (await later.friends()).length === 1);
  assert.ok(JSON.parse(await data.get()).mailAt > 0);

  await later.acceptFriend((await later.friends())[0].id);
  await until(async () => (await sender.api.friends())[0].state === 'friend');
  await sender.api.checkIn({ drink: 'Bier' });
  assert.equal((await later.activeCheckins()).length, 0);
  await later.resume();
  assert.equal((await later.activeCheckins()).length, 1);
});

test('a retired mailbox is still read, but nothing is left to it alone', async () => {
  const old = startRelay(7797);
  const [key, data] = [memory(), memory()];
  const before = inApp(key, data, ['ws://localhost:7797']);
  await before.createAccount();
  await before.saveProfile('Pia');
  await until(async () => JSON.parse(await data.get()).outbox?.length === 0);
  const stored = old.events.length;
  assert.ok(stored > 0);
  const secret = await before.backupKey();
  // The backup is only in the retired one; the new one has never heard of the account.
  const real = Date.now;
  Date.now = () => real() + 3_600_000; // what is newer than the look is left alone
  const fresh = createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], oldRelays: ['ws://localhost:7797'], reuseMs: 60_000 });
  await fresh.restoreAccount(secret);
  let profile;
  fresh.watchSession((p) => (profile = p));
  await pause(50);
  assert.equal(profile.name, 'Pia');
  const count = relay.events.length;
  await fresh.setMood('🍺', 1);
  await until(async () => relay.events.length > count);
  assert.equal(old.events.length, stored);
  // What only the retired one had is copied, as it is, to the one in use.
  await fresh.resume();
  const has = (id) => relay.events.some((e) => e.id === id);
  await until(async () => old.events.every((e) => has(e.id)));
  Date.now = real;
  assert.ok(old.events.every((e) => has(e.id)));
  old.server.close();
});

test('a message waits for a second relay, and one that lost its messages gets them back', async () => {
  const [one, two] = [startRelay(7795), startRelay(7796)];
  const urls = ['ws://localhost:7795', 'ws://localhost:7796'];
  const [key, data] = [memory(), memory()];
  const waiting = async () => JSON.parse(await data.get()).outbox?.length ?? 0;
  const app = inApp(key, data, urls);
  await app.createAccount();
  await app.saveProfile('Pia');
  await until(async () => two.events.length > 0 && (await waiting()) === 0);
  assert.deepEqual(one.events.map((e) => e.id).sort(), two.events.map((e) => e.id).sort());
  assert.ok(two.events.length);
  // A relay that says it took them and then has nothing, older than the list by a while.
  const lost = two.events.splice(0);
  const real = Date.now;
  Date.now = () => real() + 3_600_000;
  try {
    await inApp(key, data, urls).friends();
    await until(async () => lost.every((e) => two.events.some((x) => x.id === e.id)));
  } finally {
    Date.now = real;
  }
  assert.ok(lost.every((e) => two.events.some((x) => x.id === e.id)));
  await app.checkRelays();
  const report = await app.relayReport();
  assert.equal(report.single, 0);
  assert.deepEqual(report.relays.map((r) => r.held), [report.messages, report.messages]);
  // With one relay gone the message is out, but is kept until a second one has it.
  for (const socket of two.server.clients) socket.terminate();
  two.server.close();
  const before = one.events.length;
  await app.setMood('🍺', 1);
  await until(async () => one.events.length > before);
  assert.ok(one.events.length > before);
  await pause(300);
  assert.ok((await waiting()) > 0);
  one.server.close();
});

test('copying goes on when a relay hangs up or refuses old messages, and a relay no longer in use drops out', async (t) => {
  hurry(t);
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

test('swear words are refused as names, and stored ones disappear', async () => {
  for (const bad of ['Arschloch', 'A r s c h', 'H.u.r.3', 'fuuuuck', 'W1chser', 'Du Depp', 'Scheißkerl', 'xXhurensohnXx', 'MegaPussy', 'Superpusssy', 'Dorfhure', 'Riesenarschgeige', 'Obernazi', 'Vollidiotin', 'Bieridiot']) assert.ok(isRude(bad), bad);
  for (const fine of ['Robin', 'Nazim', 'Scunthorpe', 'Schwarzenegger', 'Dickmann', 'Marc Unterberg', 'Arschad', 'Saurer', 'Hitzkopf', 'Max Muster', 'Bo', 'Thure', 'Marschall', 'Warschau', 'Dessau', 'Hancock']) assert.ok(!isRude(fine), fine);
  const [key, data] = [memory(), memory()];
  const api = createNostrApi({ keyStore: key, data, defaultRelays: ['ws://localhost:7799'] });
  await api.createAccount();
  await assert.rejects(api.saveProfile('Arschloch'), /Schimpfwort/);
  await api.saveProfile('Ada');
  await data.set(JSON.stringify({ ...JSON.parse(await data.get()), name: 'Wichser', friends: { a: { name: 'Hurensohn', nickname: 'Depp', state: 'friend' } } }));
  let profile;
  api.watchSession((p) => (profile = p));
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(profile.name, '');
  const [friend] = await api.friends();
  assert.equal(friend.name, 'Neuer Kontakt');
});

test('a new name reaches friends', async () => {
  const a = createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'] });
  await a.createAccount();
  await a.saveProfile('Ada');
  let profile;
  a.watchSession((p) => (profile = p));
  await new Promise((r) => setTimeout(r, 50));
  const b = await account('Bo');
  await b.api.requestFriend(profile.friendCode);
  await a.acceptFriend((await a.friends())[0].id);
  assert.equal((await b.api.friends())[0].name, 'Ada');
  await a.saveProfile('Ada Lovelace');
  assert.equal((await b.api.friends())[0].name, 'Ada Lovelace');
});

test('a plan with a time reaches friends, answers come back, the host can call it off', async () => {
  const [a, b] = [await account('Alma'), await account('Bert')];
  await a.api.requestFriend(b.code());
  await b.api.acceptFriend((await b.api.friends())[0].id);
  await a.api.friends();
  const startsAt = Date.now() + 3 * 3_600_000;
  await assert.rejects(a.api.createMeetup({ title: '  ', startsAt }));
  await a.api.createMeetup({ title: 'Grillen', place: 'Park', startsAt });
  const [mine] = await a.api.meetups();
  assert.deepEqual([mine.title, mine.mine, mine.hostName], ['Grillen', true, 'Alma']);
  const [seen] = await b.api.meetups();
  assert.deepEqual([seen.title, seen.place, seen.mine, seen.hostName], ['Grillen', 'Park', false, 'Alma']);

  await b.api.rsvp(seen.key, 'yes');
  assert.deepEqual((await a.api.meetups())[0].rsvps.map((r) => [r.name, r.kind]), [['Bert', 'yes']]);
  await b.api.rsvp(seen.key, null);
  assert.deepEqual((await a.api.meetups())[0].rsvps, []);

  // The host can change it; the answers stay.
  await b.api.rsvp(seen.key, 'yes');
  await assert.rejects(b.api.editMeetup(seen.key, { title: 'Hack', startsAt: startsAt + 1000 }));
  await a.api.editMeetup(mine.key, { title: 'Grillen am See', place: 'See', startsAt: startsAt + 3_600_000 });
  const [changed] = await b.api.meetups();
  assert.deepEqual([changed.title, changed.place, changed.startsAt, changed.rsvps.map((r) => r.kind)], ['Grillen am See', 'See', startsAt + 3_600_000, ['yes']]);
  assert.equal((await a.api.meetups()).length, 1);
  await b.api.rsvp(seen.key, null);

  await assert.rejects(b.api.cancelMeetup(seen.key));
  await a.api.cancelMeetup(mine.key);
  assert.deepEqual(await b.api.meetups(), []);
});

test('the limit of one notification per interval counts every kind on its own', async () => {
  const rings = [];
  const withPush = () => createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], push: async (tokens, note) => void (tokens.length && rings.push(note)) });
  const join = async (api, name) => {
    await api.createAccount();
    await api.saveProfile(name);
    let profile;
    api.watchSession((p) => (profile = p));
    await new Promise((r) => setTimeout(r, 50));
    return () => profile.friendCode;
  };
  const [a, b] = [withPush(), withPush()];
  await join(a, 'Ada');
  const code = await join(b, 'Bo');
  await a.requestFriend(code());
  await b.acceptFriend((await b.friends())[0].id);
  await a.friends();
  await b.registerPushToken('https://fcm.googleapis.com/fcm/send/bo');
  await b.setNotifyWishes({ noFree: false, everyMinutes: 15, oncePerPlace: false });
  await a.friends();
  rings.length = 0;
  const bo = (await a.friends())[0].id;
  await a.checkIn({ drink: 'Bier' });
  await a.checkIn({ drink: 'Wein' });
  await a.scold(bo);
  await a.scold(bo);
  assert.deepEqual(rings.map((n) => n.kind), ['checkin', 'scold']);
});

test('answering yes to a plan asks for a reminder an hour before, no withdraws it', async () => {
  const notes = [];
  const [a, b] = [await account('Alma'), await account('Bert')];
  const me = createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], push: async (tokens, note) => void notes.push([tokens.length, note]) });
  await me.createAccount();
  await me.saveProfile('Cleo');
  let profile;
  me.watchSession((p) => (profile = p));
  await new Promise((r) => setTimeout(r, 50));
  await a.api.requestFriend(profile.friendCode);
  await me.acceptFriend((await me.friends())[0].id);
  await me.registerPushToken('https://fcm.googleapis.com/fcm/send/cleo');
  await a.api.friends();
  await a.api.createMeetup({ title: 'Grillen', startsAt: Date.now() + 5 * 3_600_000 });
  const [plan] = await me.meetups();
  // Already the invitation, answered or not, is reminded of.
  assert.ok(notes.some(([, n]) => n.kind === 'reminder' && n.key === plan.key && !n.cancel));
  notes.length = 0;
  await me.rsvp(plan.key, 'yes');
  const reminder = notes.find(([, n]) => n.kind === 'reminder')[1];
  assert.equal(reminder.deliverAt, plan.startsAt - 3_600_000);
  assert.equal(reminder.key, plan.key);
  notes.length = 0;
  await me.rsvp(plan.key, 'no');
  assert.equal(notes.find(([, n]) => n.kind === 'reminder')[1].cancel, true);
  void b;
});

test('a plan becomes a calendar file with its time, place and an alarm an hour before', () => {
  const ics = icsFor({ key: 'ab:cd', title: 'Grillen, mit; Salat', place: 'Park', startsAt: Date.UTC(2027, 5, 1, 17, 30), hostName: 'Alma' }, 'bald', Date.UTC(2027, 4, 1));
  assert.match(ics, /DTSTART:20270601T173000Z\r\n/);
  assert.match(ics, /DTEND:20270601T193000Z\r\n/);
  assert.match(ics, /SUMMARY:Grillen\\, mit\\; Salat\r\n/);
  assert.match(ics, /LOCATION:Park/);
  assert.match(ics, /TRIGGER:-PT1H/);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR') && ics.trimEnd().endsWith('END:VCALENDAR'));
});

// A Blossom server in the test, as the public ones behave: it takes a file by PUT /upload and hands it out by its hash.
async function blossomServer(port) {
  const { createServer } = await import('node:http');
  const { createHash } = await import('node:crypto');
  const files = new Map();
  const server = createServer((req, res) => {
    if (req.method === 'PUT' && req.url === '/upload') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const x = createHash('sha256').update(body).digest('hex');
        const permit = JSON.parse(Buffer.from(String(req.headers.authorization).replace(/^Nostr /, ''), 'base64').toString());
        if (permit.kind !== 24242 || !permit.tags.some((t) => t[0] === 'x' && t[1] === x)) return res.writeHead(401).end();
        files.set(x, body);
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ url: `http://localhost:${port}/${x}.jpg`, sha256: x, size: body.length }));
      });
      return;
    }
    const body = files.get(String(req.url).slice(1).replace(/\.jpg$/, ''));
    if (body) res.writeHead(200).end(body);
    else res.writeHead(404).end();
  });
  await new Promise((done) => server.listen(port, done));
  return { files, close: () => server.close() };
}

test('a posted picture reaches friends, can be downloaded there unchanged, and can be taken back', async () => {
  const blossom = await blossomServer(7798);
  const { upload, download, trustServers, setServers, BUILT_IN_SERVERS } = await import('../src/lib/blossom.ts');
  // A test never talks to the real ones.
  setServers({ use: ['localhost:7779'], next: [] });
  trustServers(['https://localhost:7798']);
  const robin = await account('Robin');
  const anna = await account('Anna');
  const eve = await account('Eve');
  await anna.api.requestFriend(`durstradar://add/${robin.code()}`);
  await robin.api.acceptFriend((await robin.api.friends())[0].id);

  // A picture of 1.5 MB, with a server that is down: one that works is enough.
  const bytes = new Uint8Array(1_500_000).map((_, i) => (i * 7919) % 251);
  const picture = await upload(bytes, { w: 2048, h: 1536 }, ['http://localhost:7797', 'http://localhost:7798']);
  assert.equal(picture.urls.length, 1);
  assert.equal(blossom.files.size, 1);
  // Real posts only ever point at https servers.
  await assert.rejects(robin.api.post(picture, 'Prost!'));
  const https = { ...picture, urls: picture.urls.map((u) => u.replace('http://', 'https://')) };
  await robin.api.post(https, 'Prost!');

  const [seen] = await anna.api.feed();
  assert.equal(seen.name, 'Robin');
  assert.equal(seen.caption, 'Prost!');
  assert.equal(seen.mine, false);
  assert.deepEqual([seen.picture.w, seen.picture.h, seen.picture.x], [2048, 1536, picture.x]);
  assert.equal((await robin.api.feed())[0].mine, true);
  assert.equal((await eve.api.feed()).length, 0);
  // Anna gets exactly the bytes Robin uploaded.
  const got = await download({ ...seen.picture, urls: seen.picture.urls.map((u) => u.replace('https://', 'http://')) });
  assert.deepEqual(got, bytes);
  // A server that hands out something else is not believed.
  blossom.files.set(picture.x, Buffer.from('changed'));
  await assert.rejects(download(picture));

  // The large profile picture travels the same way.
  await robin.api.setAvatar('aGFsbG8=', https);
  assert.equal((await anna.api.friends())[0].avatarBig.x, picture.x);

  await assert.rejects(anna.api.deletePost(seen.key));
  await robin.api.deletePost((await robin.api.feed())[0].key);
  assert.equal((await anna.api.feed()).length, 0);
  assert.equal((await robin.api.feed()).length, 0);
  setServers(BUILT_IN_SERVERS);
  blossom.close();
});

test('pictures are copied to the servers that lack them, and the next in line takes one when too few do', async () => {
  const [a, b] = [await blossomServer(7788), await blossomServer(7789)];
  const { upload, download, spreadPictures, setServers, BUILT_IN_SERVERS } = await import('../src/lib/blossom.ts');
  const size = { w: 10, h: 10 };
  const bytes = new Uint8Array(5000).fill(7);
  setServers({ use: ['localhost:7788', 'localhost:7779'], next: ['localhost:7789'] });
  const first = await upload(bytes, size);
  assert.deepEqual(first.urls.map((u) => new URL(u).port), ['7788', '7789']);
  // Swapped: what is only on the old one is brought to the new one, and found there though its address does not say so.
  b.files.clear();
  setServers({ use: ['localhost:7789', 'localhost:7779'], next: [] });
  const only = { ...first, urls: first.urls.slice(0, 1) };
  const report = await spreadPictures([only, only]);
  assert.deepEqual([report.total, report.single, report.gone], [1, 1, 0]);
  assert.deepEqual(report.servers, { 'localhost:7789': { held: 1, refused: 0, down: false }, 'localhost:7779': { held: 0, refused: 0, down: true } });
  a.files.clear();
  assert.deepEqual(await download(only), bytes);
  b.files.clear();
  assert.equal((await spreadPictures([only])).gone, 1);
  setServers(BUILT_IN_SERVERS);
  a.close();
  b.close();
});

test('a picture server is tried out before it can be added', async () => {
  const server = await blossomServer(7788);
  const { keepsPicture, probeServer } = await import('../src/lib/blossom.ts');
  const bytes = new Uint8Array(500).fill(3);
  assert.ok((await probeServer('localhost:7788')) >= 0);
  assert.equal(await keepsPicture('localhost:7788', bytes), true);
  // One that takes it but does not keep it.
  server.files.set = () => server.files;
  assert.equal(await keepsPicture('localhost:7788', new Uint8Array(500).fill(4)), false);
  server.close();
  assert.equal(await probeServer('localhost:7788'), undefined);
  assert.equal(await keepsPicture('localhost:7788', bytes), false);
});

test('a picture an older version marked read without showing it is read again once', async () => {
  const robin = await account('Robin');
  const store = memory();
  const anna = createNostrApi({ keyStore: memory(), data: store, defaultRelays: ['ws://localhost:7799'] });
  await anna.createAccount();
  await anna.saveProfile('Anna');
  let profile;
  anna.watchSession((p) => (profile = p));
  await new Promise((r) => setTimeout(r, 50));
  await robin.api.requestFriend(`durstradar://add/${profile.friendCode}`);
  await anna.acceptFriend((await anna.friends())[0].id);
  const picture = { x: 'b'.repeat(64), urls: [`https://blossom.primal.net/${'b'.repeat(64)}`], w: 10, h: 10 };
  await robin.api.post(picture, 'verpasst');
  assert.equal((await anna.feed()).length, 1);
  // What an older version left behind: the message marked read, the picture nowhere.
  const state = JSON.parse(await store.get());
  delete state.posts;
  delete state.postsRead;
  await store.set(JSON.stringify(state));
  const [again] = await anna.feed();
  assert.equal(again?.caption, 'verpasst');
});

test('a new friend also gets what happened before: pictures, plans and who is out, but nothing from test mode', async () => {
  let testing = false;
  const a = createNostrApi({ keyStore: memory(), data: memory(), defaultRelays: ['ws://localhost:7799'], quiet: async () => testing });
  await a.createAccount();
  await a.saveProfile('Robin');
  let profile;
  a.watchSession((p) => (profile = p));
  await new Promise((r) => setTimeout(r, 50));
  const picture = (x) => ({ x: x.repeat(64), urls: [`https://blossom.primal.net/${x}`], w: 10, h: 10 });
  await a.post(picture('a'), 'vorher');
  await a.createMeetup({ title: 'Stammtisch', startsAt: Date.now() + 86_400_000 });
  await a.checkIn({ drink: 'Bier', place: 'Zum Anker' });
  testing = true;
  await a.post(picture('b'), 'nur ein Test');
  await a.createMeetup({ title: 'Probe', startsAt: Date.now() + 86_400_000 });
  testing = false;

  const late = await account('Anna');
  await late.api.requestFriend(`durstradar://add/${profile.friendCode}`);
  await a.acceptFriend((await a.friends())[0].id);
  await late.api.friends();
  assert.deepEqual((await late.api.feed()).map((p) => p.caption), ['vorher']);
  assert.deepEqual((await late.api.meetups()).map((m) => m.title), ['Stammtisch']);
  assert.deepEqual((await late.api.activeCheckins()).map((c) => c.place), ['Zum Anker']);
  assert.equal((await late.api.friendHistory((await late.api.friends())[0].id)).length, 1);
});
