// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { badges, finest, wornIcons, wornLabel, wornStory } from '../src/lib/badges.ts';
import { agedAt, cost, dress, lastLevel, mergeRefined, points, refinable, refine, ways } from '../src/lib/refine.ts';

const none = badges([]);
const size = (b) => none.filter((x) => x.series === b.series).length;
const have = (...icons) => none.map((b) => ({ ...b, have: icons.includes(b.icon) ? b.need : 0 }));
const single = (rarity) => none.find((b) => b.rarity === rarity && size(b) === 1);
const reach = (all, b, earned = {}, refined = {}, now) => ways(all, b, earned, refined, now).map((x) => x.way?.[0] ?? '-').join('');
const red = none.find((b) => b.rarity === 4 && size(b) > 1 && lastLevel(none, b) === b);
const series = none.filter((b) => b.series === red.series).map((b) => b.icon);
const bonus = (n) => ({ test: { to: 0, paid: -n } });

test('the last level of every series is also its rarest', () => {
  for (const b of none) assert.ok(b.rarity <= lastLevel(none, b).rarity, b.title);
});

test('plainer colours than the reached one can always be worn', () => {
  const green = single(2);
  const all = have(green.icon);
  assert.equal(reach(all, green), 'lll----');
  assert.deepEqual(dress(all, green, {}, {}), [green.icon]);
  const yellow = dress(all, green, {}, {}, 1);
  assert.deepEqual(yellow, wornIcons(yellow));
  assert.equal(finest(yellow).rarity, 1);
  assert.equal(finest(dress(all, green, {}, {}, 0)).rarity, 0);
});

test('points buy colours, are spent for good, and refining gives none', () => {
  const white = single(0);
  const all = have(white.icon);
  assert.equal(points(all, {}), 1);
  assert.equal(cost(all, white, {}, {}, 6), 225);
  assert.equal(refine(all, white, {}, {}, 3), undefined);
  const blue = refine(all, white, {}, bonus(99), 3);
  assert.equal(points(all, blue), 85);
  assert.equal(reach(all, white, {}, blue), 'lppp---');
  assert.equal(refine(all, white, {}, blue, 3), undefined, 'not twice');
  const two = refine(all, white, {}, blue, 4);
  assert.equal(points(all, two), 55);
  assert.deepEqual(two[white.icon], { to: 4, paid: 45 });
  assert.equal(points(have(), two), 54, 'what was paid stays paid without the badge');
});

test('age gives colours by itself and counts more than points', () => {
  const white = single(0);
  const all = have(white.icon);
  const since = new Date(2020, 7, 31).getTime();
  assert.equal(new Date(agedAt(since, 3)).toDateString(), new Date(2021, 1, 28).toDateString());
  const earned = { [white.icon]: since };
  const at = (rarity) => agedAt(since, rarity);
  assert.equal(reach(all, white, earned, {}, at(3) - 1), 'l------');
  assert.equal(reach(all, white, earned, {}, at(3)), 'laaa---');
  assert.equal(reach(all, white, earned, {}, at(6)), 'laaaaaa');
  assert.equal(reach(all, white, earned, { [white.icon]: { to: 4, paid: 45 } }, at(3)), 'laaap--');
  assert.equal(cost(all, white, earned, {}, 4, at(3)), 30, 'what age gave need not be bought');
});

test('a series can only be refined after its last level', () => {
  const part = have(...series.filter((i) => i !== red.icon));
  assert.equal(refinable(lastLevel(part, red)), false);
  assert.equal(refine(part, part.find((b) => b.icon === series[0]), {}, bonus(999), 5), undefined);
  const all = have(...series);
  const first = all.find((b) => b.series === red.series && b.icon !== red.icon);
  const next = refine(all, first, {}, bonus(999), 5);
  assert.deepEqual(next[red.icon], { to: 5, paid: 60 });
  assert.equal(finest(dress(all, first, {}, next)).rarity, 5, 'also with the name of an earlier level');
  const orange = none.find((b) => b.rarity === 6);
  assert.equal(refinable({ ...orange, have: orange.need }), false);
});

test('friends see how an effect was reached, and nonsense is ignored', () => {
  const { icon } = single(0);
  assert.match(wornLabel([icon, '#5a']), /⏳$/);
  assert.match(wornLabel([icon, '#5p*']), /💎$/);
  assert.match(wornStory([icon, '#5a']).text, /⏳.*2 (Jahre|years)/);
  assert.match(wornStory([icon, '#5p']).text, /💎/);
  assert.deepEqual(wornIcons([icon, '<b>', '#9a', '#5x', 7]), [icon]);
  assert.deepEqual(wornIcons(['#5a']), []);
  assert.equal(finest([icon, '#5l']).rarity, 0, 'no level gives what the series does not have');
  assert.equal(finest([red.icon, '#3p']).rarity, 4, 'nothing to refine below its own colour');
});

test('devices keep what either of them paid for', () => {
  assert.deepEqual(mergeRefined({ a: { to: 5, paid: 105 }, b: { to: 3, paid: 15 } }, { a: { to: 3, paid: 15 }, c: { to: 4, paid: 45 } }),
    { a: { to: 5, paid: 105 }, b: { to: 3, paid: 15 }, c: { to: 4, paid: 45 } });
});
