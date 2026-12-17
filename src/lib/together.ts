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
