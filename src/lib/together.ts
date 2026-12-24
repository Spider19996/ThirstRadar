// SPDX-License-Identifier: GPL-3.0-or-later
// Who drank at the same spot at the same time drank together, whether or not anybody tapped a button.
import { meters } from './geo.ts';
import type { LogEntry, Position } from '../data/types';

export const TOGETHER_METERS = 100;
const span = (e: { at: number; until?: number }) => [e.at, e.until ?? e.at + 2 * 3_600_000];

/** Notes friends in your own entries, from the histories they share. Running it again changes nothing. */
export function linkTogether(log: LogEntry[], histories: Record<string, { entries: LogEntry[] }>) {
  const shared = Object.entries(histories).map(([friend, { entries }]) => {
    const placed = entries.filter((e) => e.position);
    return { friend, placed, since: Math.min(...placed.map((e) => e.at)) };
  });
  for (const mine of log) {
    if (!mine.position) continue;
    const [from, to] = span(mine);
    for (const { friend, placed, since } of shared) {
      // Most of a long log is older than anything a friend shares.
      if (to <= since || mine.with.includes(friend)) continue;
      const there = placed.some((o) => span(o)[0] < to && from < span(o)[1] && meters(mine.position!, o.position!) <= TOGETHER_METERS);
      if (there) mine.with.push(friend);
    }
  }
}

/**
 * A check-in's answers, plus whoever said they were coming to an earlier one of the same person at this
 * spot: adding the next drink must not send the company away.
 */
export function withCompany<T extends { userId: string; position?: Position; responses: { userId: string; kind: string }[] }>(c: T, all: T[]): T['responses'] {
  const near = (o: T) => !o.position || !c.position || meters(o.position, c.position) <= TOGETHER_METERS;
  const list = [...c.responses];
  for (const o of all)
    if (o !== c && o.userId === c.userId && near(o))
      for (const r of o.responses) if (r.kind === 'coming' && !list.some((l) => l.userId === r.userId)) list.push(r);
  return list;
}

/**
 * Drops whoever was coming and has since logged a drink of their own at this spot: the grouping shows
 * them now. "Since" counts from this check-in too, as the yes may only arrive after they did.
 */
export function stillComing<R extends { userId: string; kind: string; at?: number }>(
  responses: R[],
  c: { position?: Position; createdAt: string },
  all: { userId: string; position?: Position; createdAt: string }[],
): R[] {
  const started = Date.parse(c.createdAt);
  const arrived = (r: R) =>
    all.some((o) => o.userId === r.userId && o.position && c.position && meters(o.position, c.position) <= TOGETHER_METERS && Date.parse(o.createdAt) > Math.min(r.at ?? started, started));
  return responses.filter((r) => r.kind !== 'coming' || !arrived(r));
}

type Drink = { position?: Position; createdAt: string };
/**
 * Whether a running drink shows that its owner is at this round: it was logged at the spot or, where a place is
 * missing, since the round began. One still running somewhere else says nothing.
 */
export const isHere = (drink: Drink, round: Drink) =>
  drink.position && round.position ? meters(drink.position, round.position) <= TOGETHER_METERS : Date.parse(drink.createdAt) >= Date.parse(round.createdAt);

/** Puts check-ins at one spot next to each other; one without a spot stays alone. */
export function atOneSpot<T extends { position?: Position }>(list: T[]): T[][] {
  const groups: T[][] = [];
  for (const item of list) {
    const near = item.position && groups.find((g) => g[0].position && meters(g[0].position, item.position!) <= TOGETHER_METERS);
    if (near) near.push(item);
    else groups.push([item]);
  }
  return groups;
}
