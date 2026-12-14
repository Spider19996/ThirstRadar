// SPDX-License-Identifier: GPL-3.0-or-later
// Badges reward company and variety. None of them counts how much or how long somebody drinks.
import { t } from './i18n.ts';
import type { LogEntry, Position } from '../data/types';
import { meters } from './geo.ts';

export type Level = 'Leicht' | 'Mittel' | 'Schwer';
export type Badge = { icon: string; title: string; goal: string; have: number; need: number; level: string; category: string };

const key = (v: string) => v.trim().toLowerCase();
const distinct = (values: (string | number | undefined)[]) => new Set(values.filter((v) => v !== undefined && v !== '').map((v) => key(String(v)))).size;
const most = (values: (string | undefined)[]) => {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(key(v), (counts.get(key(v)) ?? 0) + 1);
  return Math.max(0, ...counts.values());
};

/** `level`, icon, title, goal, how far you are, how far to go. */
type Row = [Level, string, string, string, number, number];

export function badges(log: LogEntry[], home?: Position | null): Badge[] {
  const met = log.filter((e) => e.with.length);
  const friends = met.flatMap((e) => e.with);
  const people = distinct(friends);
  const host = met.filter((e) => e.mine).length;
  const guest = met.filter((e) => !e.mine).length;
  const places = distinct(log.map((e) => e.place));
  const regular = most(log.map((e) => e.place));
  const kinds = distinct(log.map((e) => e.drink));
  const free = log.filter((e) => e.drink === 'Alkoholfrei').length;
  const coffee = log.filter((e) => e.drink === 'Kaffee').length;
  const atHome = home ? log.filter((e) => e.position && meters(home, e.position) < 200) : [];
  const visitors = atHome.filter((e) => e.with.length);
  const biggest = Math.max(0, ...met.map((e) => e.with.length));
  const dates = met.map((e) => new Date(e.at));
  const weekdays = distinct(dates.map((d) => d.getDay()));
  const months = distinct(dates.map((d) => d.getMonth()));
  const on = (test: (d: Date) => boolean) => dates.filter(test).length;

  const categories: Record<string, Row[]> = {
    'Erste Schritte': [
      ['Leicht', '👣', 'Erster Schritt', 'Der erste Eintrag im Verlauf', log.length, 1],
      ['Leicht', '🤝', 'Angestoßen', 'Einmal gemeinsam getrunken', met.length, 1],
      ['Leicht', '🚪', 'Gern gesehen', 'Einmal bist du dazugekommen', guest, 1],
      ['Leicht', '🛎️', 'Aufgemacht', 'Einmal kam jemand zu dir', host, 1],
      ['Leicht', '📍', 'Hier bin ich', 'Ein Ort mit Namen', places, 1],
    ],
    'Gemeinsam': [
      ['Mittel', '🎉', 'Gesellig', 'Zehnmal gemeinsam', met.length, 10],
      ['Mittel', '🎊', 'Feierfreund', '25-mal gemeinsam', met.length, 25],
      ['Schwer', '🏛️', 'Urgestein', '50-mal gemeinsam', met.length, 50],
      ['Schwer', '🗿', 'Legende', '100-mal gemeinsam', met.length, 100],
      ['Leicht', '🎲', 'Zu dritt', 'Mit zwei Freunden gleichzeitig', biggest, 2],
      ['Mittel', '🎪', 'Volles Haus', 'Mit fünf Freunden gleichzeitig', biggest, 5],
    ],
    'Freunde': [
      ['Leicht', '👯', 'Zwei Gesichter', 'Mit zwei verschiedenen Freunden', people, 2],
      ['Mittel', '👥', 'Große Runde', 'Mit fünf verschiedenen Freunden', people, 5],
      ['Mittel', '🧲', 'Magnet', 'Mit zehn verschiedenen Freunden', people, 10],
      ['Schwer', '🌐', 'Netzwerker', 'Mit 15 verschiedenen Freunden', people, 15],
      ['Mittel', '🍻', 'Stammtisch', 'Fünfmal mit derselben Person', most(friends), 5],
      ['Schwer', '💞', 'Unzertrennlich', '25-mal mit derselben Person', most(friends), 25],
    ],
    'Gastgeber und Gast': [
      ['Mittel', '📣', 'Gastgeber', 'Fünfmal kam jemand zu dir', host, 5],
      ['Schwer', '👑', 'Stadtbekannt', '25-mal kam jemand zu dir', host, 25],
      ['Mittel', '🏃', 'Mitkommer', 'Fünfmal bist du dazugekommen', guest, 5],
      ['Schwer', '🚀', 'Immer dabei', '25-mal bist du dazugekommen', guest, 25],
    ],
    'Orte': [
      ['Leicht', '🧭', 'Neugierig', 'Drei verschiedene Orte', places, 3],
      ['Mittel', '🗺️', 'Entdecker', 'Fünf verschiedene Orte', places, 5],
      ['Mittel', '🎒', 'Herumgekommen', 'Zehn verschiedene Orte', places, 10],
      ['Schwer', '✈️', 'Weltenbummler', '25 verschiedene Orte', places, 25],
      ['Mittel', '🪑', 'Stammgast', 'Fünfmal am selben Ort', regular, 5],
      ['Schwer', '🛋️', 'Inventar', '20-mal am selben Ort', regular, 20],
    ],
    'Zuhause': [
      ['Leicht', '🏠', 'Heimspiel', 'Ein Eintrag bei dir zu Hause', atHome.length, 1],
      ['Leicht', '🫂', 'Besuch', 'Jemand war bei dir zu Hause', visitors.length, 1],
      ['Mittel', '🏡', 'Offene Tür', 'Fünfmal Besuch zu Hause', visitors.length, 5],
    ],
    'Vielfalt': [
      ['Leicht', '🥤', 'Abwechslung', 'Zwei verschiedene Getränke', kinds, 2],
      ['Mittel', '🍹', 'Probierfreudig', 'Vier verschiedene Getränke', kinds, 4],
      ['Schwer', '🌈', 'Alleskenner', 'Sechs verschiedene Getränke', kinds, 6],
      ['Schwer', '🧪', 'Mixmeister', 'Zehn verschiedene Getränke (eigene zählen)', kinds, 10],
    ],
    'Alkoholfrei und Kaffee': [
      ['Leicht', '💧', 'Klarer Kopf', 'Einmal alkoholfrei', free, 1],
      ['Mittel', '🚰', 'Quellfrisch', 'Fünfmal alkoholfrei', free, 5],
      ['Schwer', '🌊', 'Nüchtern betrachtet', '25-mal alkoholfrei', free, 25],
      ['Leicht', '🫖', 'Erste Tasse', 'Einmal Kaffee', coffee, 1],
      ['Mittel', '☕', 'Kaffeekränzchen', 'Fünfmal Kaffee', coffee, 5],
    ],
    'Kalender': [
      ['Leicht', '🛌', 'Sonntagsrunde', 'Ein Treffen an einem Sonntag', on((d) => d.getDay() === 0), 1],
      ['Mittel', '📅', 'Ganze Woche', 'Treffen an allen sieben Wochentagen', weekdays, 7],
      ['Leicht', '🌸', 'Frühlingserwachen', 'Ein Treffen im Frühling', on((d) => d.getMonth() >= 2 && d.getMonth() <= 4), 1],
      ['Leicht', '☀️', 'Sommerabend', 'Ein Treffen im Sommer', on((d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍂', 'Herbstlaub', 'Ein Treffen im Herbst', on((d) => d.getMonth() >= 8 && d.getMonth() <= 10), 1],
      ['Leicht', '❄️', 'Wintertreffen', 'Ein Treffen im Winter', on((d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Schwer', '🗓️', 'Rund ums Jahr', 'Treffen in allen zwölf Monaten', months, 12],
      ['Schwer', '🎆', 'Guten Rutsch', 'Ein Treffen an Silvester', on((d) => d.getMonth() === 11 && d.getDate() === 31), 1],
    ],
  };

  return Object.entries(categories).flatMap(([category, rows]) =>
    rows.map(([level, icon, title, goal, have, need]) => ({ icon, title: t(title), goal: t(goal), have: Math.min(have, need), need, level: t(level), category: t(category) })));
}

const known = badges([]);
/** Only these may appear next to a name, whatever a friend's app sends. */
export const BADGE_ICONS = new Set(known.map((b) => b.icon));
export const MAX_WORN = 1;
/** The worn badge with its name, e.g. "🤝 Angestoßen". */
export const wornLabel = (icons?: string[]) => {
  const badge = icons?.[0] ? badges([]).find((b) => b.icon === icons[0]) : undefined;
  return badge ? `${badge.icon} ${badge.title}` : '';
};
