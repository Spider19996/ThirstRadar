// SPDX-License-Identifier: GPL-3.0-or-later
// Badges reward company and variety, never how much somebody drinks. Only the monthly beer
// ranking counts drinks.
import type { Friend, LogEntry } from '../data/types';
import { familyOf } from './drinks.ts';

export type Rank = { id: string; name: string; together: number; places: number; last: number; minutes: number; weekends: number; nights: number; mornings: number };
export type RankSort = 'Treffen' | 'Zuletzt' | 'Verschiedene Orte' | 'Name' | 'Gemeinsame Zeit' | 'Wochenenden' | 'Nachtschwärmer' | 'Frühschoppen';

/** Days on which at least one entry fits the test. */
const daysWhere = (log: LogEntry[], test: (d: Date) => boolean) => new Set(log.filter((e) => test(new Date(e.at))).map((e) => new Date(e.at).toDateString())).size;

/** How often you met each friend, sorted by meetings, most recent meeting, number of different places, or name. */
export function ranking(log: LogEntry[], friends: Friend[], sort: RankSort = 'Treffen'): Rank[] {
  const by: Record<RankSort, (a: Rank, b: Rank) => number> = {
    Treffen: (a, b) => b.together - a.together,
    Zuletzt: (a, b) => b.last - a.last,
    'Verschiedene Orte': (a, b) => b.places - a.places || b.together - a.together,
    Name: () => 0,
    'Gemeinsame Zeit': (a, b) => b.minutes - a.minutes,
    Wochenenden: (a, b) => b.weekends - a.weekends,
    Nachtschwärmer: (a, b) => b.nights - a.nights,
    Frühschoppen: (a, b) => b.mornings - a.mornings,
  };
  return friends
    .filter((f) => f.state === 'friend')
    .map((f) => {
      const met = log.filter((e) => e.with.includes(f.id));
      const places = new Set(met.flatMap((e) => (e.place ? [e.place.trim().toLowerCase()] : [])));
      return { id: f.id, name: f.name, together: new Set(met.map((e) => new Date(e.at).toDateString())).size, places: places.size, last: Math.max(0, ...met.map((e) => e.at)),
        minutes: met.reduce((sum, e) => sum + (e.until ? Math.max(0, Math.round((Math.min(e.until, Date.now()) - e.at) / 60_000)) : 0), 0),
        weekends: daysWhere(met, (d) => [0, 5, 6].includes(d.getDay())),
        nights: daysWhere(met, (d) => d.getHours() >= 22 || d.getHours() < 5),
        mornings: daysWhere(met, (d) => d.getHours() >= 9 && d.getHours() < 14),
      };
    })
    .sort((a, b) => by[sort](a, b) || a.name.localeCompare(b.name));
}

/** "12.12." or "12.12.2025" plus "20:30" as a point in the past, otherwise null. */
export function parseWhen(date: string, time: string, now = new Date()): number | null {
  const d = /^\s*(\d{1,2})\.(\d{1,2})\.?(\d{4})?\s*$/.exec(date);
  const t = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(time);
  if (!d || !t) return null;
  const [day, month, hour, minute] = [+d[1], +d[2] - 1, +t[1], +t[2]];
  const build = (year: number) => new Date(year, month, day, hour, minute);
  let at = build(d[3] ? +d[3] : now.getFullYear());
  // Without a year, "31.12." typed in January means the one just gone.
  if (!d[3] && at > now) at = build(now.getFullYear() - 1);
  const real = at.getDate() === day && at.getMonth() === month && at.getHours() === hour && at.getMinutes() === minute;
  return real && at <= now ? at.getTime() : null;
}

/** "2 h 15 min", or nothing for an entry without a sensible end. */
export function duration(from: number, until?: number) {
  const minutes = until ? Math.round((until - from) / 60_000) : 0;
  if (minutes < 1) return '';
  return [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

/** How long an occasion has lasted; a running one counts up to now. */
export const lasted = (at: number, until?: number) => duration(at, Math.min(until ?? 0, Date.now()));

export const monthOf = (at: number) => `${new Date(at).getFullYear()}-${new Date(at).getMonth() + 1}`;

/** Every beer of this month in a diary, each kind counted. */
export const beersThisMonth = (log: { drink: string; at: number; test?: boolean }[], now = Date.now()) =>
  log.filter((e) => !e.test && familyOf(e.drink) === 'Bier' && monthOf(e.at) === monthOf(now)).length;

/** You and your friends, most beers first; those who do not share come last. */
export function beerRanking(mine: number, friends: Friend[], you: string): { id: string; name: string; beers?: number }[] {
  return [{ id: 'me', name: you, beers: mine as number | undefined }, ...friends.filter((f) => f.state === 'friend').map((f) => ({ id: f.id, name: f.name, beers: f.beers }))]
    .sort((a, b) => (b.beers ?? -1) - (a.beers ?? -1) || a.name.localeCompare(b.name));
}
