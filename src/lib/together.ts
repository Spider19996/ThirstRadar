// SPDX-License-Identifier: GPL-3.0-or-later
// Who drank at the same spot at the same time drank together, whether or not anybody tapped a button.
import { meters } from './geo.ts';
import type { LogEntry, Position } from '../data/types';

export const TOGETHER_METERS = 100;
const span = (e: { at: number; until?: number }) => [e.at, e.until ?? e.at + 2 * 3_600_000];

/** Notes friends in your own entries, from the histories they share. Running it again changes nothing. */
export function linkTogether(log: LogEntry[], histories: Record<string, { entries: LogEntry[] }>) {
  for (const mine of log) {
    if (!mine.position) continue;
    const [from, to] = span(mine);
    for (const [friend, shared] of Object.entries(histories)) {
      if (mine.with.includes(friend)) continue;
      const there = shared.entries.some((o) => o.position && meters(mine.position!, o.position) <= TOGETHER_METERS && span(o)[0] < to && from < span(o)[1]);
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
