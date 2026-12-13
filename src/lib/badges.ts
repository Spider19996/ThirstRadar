// SPDX-License-Identifier: GPL-3.0-or-later
// Badges reward company and variety. None of them counts how much or how long somebody drinks.
import type { LogEntry } from '../data/types';

export type Level = 'Leicht' | 'Mittel' | 'Schwer';
export type Badge = { icon: string; title: string; goal: string; have: number; need: number; level: Level };

const distinct = (values: (string | undefined)[]) => new Set(values.filter(Boolean).map((v) => v!.trim().toLowerCase())).size;
const most = (values: (string | undefined)[]) => {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v.trim().toLowerCase(), (counts.get(v.trim().toLowerCase()) ?? 0) + 1);
  return Math.max(0, ...counts.values());
};

export function badges(log: LogEntry[]): Badge[] {
  const met = log.filter((e) => e.with.length);
  const friends = met.flatMap((e) => e.with);
  const places = distinct(log.map((e) => e.place));
  const free = log.filter((e) => e.drink === 'Alkoholfrei').length;
  const badge = (level: Level) => (icon: string, title: string, goal: string, have: number, need: number): Badge =>
    ({ icon, title, goal, have: Math.min(have, need), need, level });
  const easy = badge('Leicht');
  const medium = badge('Mittel');
  const hard = badge('Schwer');
  const people = new Set(friends).size;
  const host = met.filter((e) => e.mine).length;
  const guest = met.filter((e) => !e.mine).length;
  const kinds = distinct(log.map((e) => e.drink));
  return [
    easy('👣', 'Erster Schritt', 'Der erste Eintrag im Verlauf', log.length, 1),
    easy('🤝', 'Angestoßen', 'Einmal gemeinsam getrunken', met.length, 1),
    easy('🚪', 'Gern gesehen', 'Einmal bist du dazugekommen', guest, 1),
    easy('📍', 'Hier bin ich', 'Ein Ort mit Namen', places, 1),
    easy('💧', 'Klarer Kopf', 'Einmal alkoholfrei', free, 1),
    medium('🎉', 'Gesellig', 'Zehnmal gemeinsam getrunken', met.length, 10),
    medium('👥', 'Große Runde', 'Mit fünf verschiedenen Freunden', people, 5),
    medium('🍻', 'Stammtisch', 'Fünfmal mit derselben Person', most(friends), 5),
    medium('📣', 'Gastgeber', 'Fünfmal kam jemand zu dir', host, 5),
    medium('🏃', 'Mitkommer', 'Fünfmal bist du dazugekommen', guest, 5),
    medium('🗺️', 'Entdecker', 'Fünf verschiedene Orte', places, 5),
    medium('🏠', 'Stammgast', 'Fünfmal am selben Ort', most(log.map((e) => e.place)), 5),
    medium('🍹', 'Probierfreudig', 'Vier verschiedene Getränke', kinds, 4),
    medium('☕', 'Kaffeekränzchen', 'Fünfmal Kaffee', log.filter((e) => e.drink === 'Kaffee').length, 5),
    hard('🏛️', 'Urgestein', '50-mal gemeinsam getrunken', met.length, 50),
    hard('🌐', 'Netzwerker', 'Mit 15 verschiedenen Freunden', people, 15),
    hard('👑', 'Stadtbekannt', '25-mal kam jemand zu dir', host, 25),
    hard('✈️', 'Weltenbummler', '25 verschiedene Orte', places, 25),
    hard('🌈', 'Alleskenner', 'Sechs verschiedene Getränke', kinds, 6),
    hard('🌊', 'Nüchtern betrachtet', '25-mal alkoholfrei', free, 25),
  ];
}

/** Only these may appear next to a name, whatever a friend's app sends. */
export const BADGE_ICONS = new Set(badges([]).map((b) => b.icon));
export const MAX_WORN = 3;
