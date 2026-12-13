// SPDX-License-Identifier: GPL-3.0-or-later
// Rankings and badges reward company and variety, never how much somebody drinks.
import type { Friend, LogEntry } from '../data/types';

export type Rank = { id: string; name: string; together: number };
export type Badge = { icon: string; title: string; goal: string; have: number; need: number };

/** How often you actually met each friend, most often first. */
export function ranking(log: LogEntry[], friends: Friend[]): Rank[] {
  return friends
    .filter((f) => f.state === 'friend')
    .map((f) => ({ id: f.id, name: f.name, together: log.filter((e) => e.with.includes(f.id)).length }))
    .sort((a, b) => b.together - a.together || a.name.localeCompare(b.name));
}

const distinct = (values: (string | undefined)[]) => new Set(values.filter(Boolean).map((v) => v!.trim().toLowerCase())).size;

export function badges(log: LogEntry[]): Badge[] {
  const met = log.filter((e) => e.with.length);
  const badge = (icon: string, title: string, goal: string, have: number, need: number): Badge =>
    ({ icon, title, goal, have: Math.min(have, need), need });
  return [
    badge('🤝', 'Angestoßen', 'Einmal gemeinsam getrunken', met.length, 1),
    badge('🎉', 'Gesellig', 'Zehnmal gemeinsam getrunken', met.length, 10),
    badge('👥', 'Große Runde', 'Mit fünf verschiedenen Freunden', new Set(met.flatMap((e) => e.with)).size, 5),
    badge('🗺️', 'Entdecker', 'Fünf verschiedene Orte', distinct(log.map((e) => e.place)), 5),
    badge('🍹', 'Probierfreudig', 'Vier verschiedene Getränke', distinct(log.map((e) => e.drink)), 4),
    badge('💧', 'Klarer Kopf', 'Einmal alkoholfrei', log.filter((e) => e.drink === 'Alkoholfrei').length, 1),
  ];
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
