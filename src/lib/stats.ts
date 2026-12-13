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
