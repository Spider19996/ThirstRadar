// SPDX-License-Identifier: GPL-3.0-or-later
// Rankings and badges reward company and variety, never how much somebody drinks.
import type { Friend, LogEntry } from '../data/types';

export type Rank = { id: string; name: string; together: number };

/** How often you actually met each friend, most often first. */
export function ranking(log: LogEntry[], friends: Friend[]): Rank[] {
  return friends
    .filter((f) => f.state === 'friend')
    .map((f) => ({ id: f.id, name: f.name, together: log.filter((e) => e.with.includes(f.id)).length }))
    .sort((a, b) => b.together - a.together || a.name.localeCompare(b.name));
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
