// SPDX-License-Identifier: GPL-3.0-or-later
// Lifting the effect of a badge above its own colour: by age, or with points. See PLAN.md.
import { effectToken, type Badge } from './badges.ts';

/** What an earned badge gives, by its own colour. Refining never gives any. */
export const POINTS = [1, 2, 3, 6, 10, 16, 25];
/** What the step to each colour costs; below blue there is nothing to buy. */
export const PRICE = [0, 0, 0, 15, 30, 60, 120];
/** After how many months a badge gets each colour by itself. */
export const MONTHS = [0, 0, 0, 6, 12, 24, 36];
const LOWEST = 3;
const HIGHEST = 6;

/** What was bought, by the icon of the badge (of a series: its last level). `paid` stays spent. */
export type Refined = Record<string, { to: number; paid: number }>;
type Dates = Record<string, number>;
export type Way = 'level' | 'age' | 'points';

const reached = (b: Badge) => b.have >= b.need;
const levelsOf = (all: Badge[], b: Badge) => all.filter((x) => x.series === b.series).sort((x, y) => x.need - y.need || x.rarity - y.rarity);
/** The badge a refinement belongs to: itself, or the last level of its series. */
export const lastLevel = (all: Badge[], b: Badge) => levelsOf(all, b).at(-1)!;
/** A series can only be refined once it is finished, and an orange end needs nothing. */
export const refinable = (last: Badge) => reached(last) && last.rarity < HIGHEST;

export const points = (all: Badge[], refined: Refined) =>
  Math.max(0, all.filter(reached).reduce((sum, b) => sum + POINTS[b.rarity], 0) - Object.values(refined).reduce((sum, r) => sum + r.paid, 0));

/** When age gives this colour. */
export function agedAt(since: number, rarity: number) {
  const d = new Date(since);
  const day = d.getDate();
  d.setMonth(d.getMonth() + MONTHS[rarity]);
  // 31 August plus six months is the end of February, not March.
  if (d.getDate() !== day) d.setDate(0);
  return d.getTime();
}

/** How each colour was reached for this badge, if it was. Age counts more than points. */
export function ways(all: Badge[], b: Badge, earned: Dates, refined: Refined, now = Date.now()): { way?: Way; badge?: Badge }[] {
  const levels = levelsOf(all, b);
  const last = levels.at(-1)!;
  const open = refinable(last);
  const list: { way?: Way; badge?: Badge }[] = POINTS.map((_, rarity) => {
    const badge = levels.find((x) => x.rarity === rarity && reached(x));
    if (badge) return { way: 'level', badge };
    if (!open || rarity < LOWEST || rarity <= last.rarity) return {};
    const since = earned[last.icon];
    if (since && agedAt(since, rarity) <= now) return { way: 'age' };
    return (refined[last.icon]?.to ?? 0) >= rarity ? { way: 'points' } : {};
  });
  // Whoever has a finer colour may also wear every plainer one.
  for (let rarity = best(list) - 1; rarity >= 0; rarity--) list[rarity].way ??= rarity <= last.rarity ? 'level' : list[rarity + 1].way;
  return list;
}

const best = (list: { way?: Way }[]) => list.reduce((top, x, rarity) => (x.way ? rarity : top), 0);

/** The price from the best colour reached so far up to this one. */
export function cost(all: Badge[], b: Badge, earned: Dates, refined: Refined, rarity: number, now?: number) {
  const from = best(ways(all, b, earned, refined, now));
  return PRICE.slice(from + 1, rarity + 1).reduce((sum, p) => sum + p, 0);
}

/** Buys a colour; undefined if it is not to be had or there are not enough points. */
export function refine(all: Badge[], b: Badge, earned: Dates, refined: Refined, rarity: number, now?: number): Refined | undefined {
  const last = lastLevel(all, b);
  const price = cost(all, b, earned, refined, rarity, now);
  if (!refinable(last) || rarity <= last.rarity || rarity < LOWEST || rarity > HIGHEST || !price || price > points(all, refined)) return undefined;
  return { ...refined, [last.icon]: { to: rarity, paid: (refined[last.icon]?.paid ?? 0) + price } };
}

/** Two devices may each have bought something: nothing paid for gets lost. */
export function mergeRefined(a: Refined, b: Refined): Refined {
  const all = { ...a };
  for (const [icon, r] of Object.entries(b)) all[icon] = { to: Math.max(r.to, a[icon]?.to ?? 0), paid: Math.max(r.paid, a[icon]?.paid ?? 0) };
  return all;
}

/** What to wear: this name with the chosen colour, or without a choice with the finest one. */
export function dress(all: Badge[], b: Badge, earned: Dates, refined: Refined, choice?: number, now?: number): string[] {
  const list = ways(all, b, earned, refined, now);
  const auto = choice === undefined || !list[choice]?.way;
  const rarity = auto ? best(list) : choice;
  const { way, badge } = list[rarity];
  if (badge) return auto ? [b.icon] : [b.icon, badge.icon];
  return way ? [b.icon, effectToken(rarity, way, auto)] : [b.icon];
}
