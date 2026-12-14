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
/** How many different values occur `n` times or more. */
const atLeast = (values: (string | undefined)[], n: number) => {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(key(v), (counts.get(key(v)) ?? 0) + 1);
  return [...counts.values()].filter((c) => c >= n).length;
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
  const date = (month: number, day: number) => on((d) => d.getMonth() === month - 1 && d.getDate() === day);
  const years = distinct(dates.map((d) => d.getFullYear()));
  const having = (drink: string) => met.filter((e) => e.drink === drink).length;
  const guests = distinct(visitors.flatMap((e) => e.with));
  const farthest = home ? Math.floor(Math.max(0, ...log.map((e) => (e.position ? meters(home, e.position) : 0))) / 1000) : 0;
  // Cells of about ten kilometres.
  const areas = distinct(log.map((e) => e.position && `${Math.round(e.position.lat * 10)},${Math.round(e.position.lng * 10)}`));

  const categories: Record<string, Row[]> = {
    'Erste Schritte': [
      ['Leicht', '👣', 'Erster Schritt', 'Dein erster Eintrag im Verlauf, auch allein', log.length, 1],
      ['Leicht', '🤝', 'Angestoßen', 'Ein Treffen mit mindestens einem Freund', met.length, 1],
      ['Leicht', '🚪', 'Gern gesehen', 'Du bist einmal zum Check-in eines Freundes dazugekommen', guest, 1],
      ['Leicht', '🛎️', 'Aufgemacht', 'Ein Freund ist einmal zu deinem Check-in dazugekommen', host, 1],
      ['Leicht', '📍', 'Hier bin ich', 'Ein Eintrag, bei dem ein Ortsname steht', places, 1],
    ],
    'Gemeinsam': [
      ['Mittel', '🎉', 'Gesellig', 'Insgesamt 10 Treffen mit Freunden, egal wann', met.length, 10],
      ['Mittel', '🎊', 'Feierfreund', 'Insgesamt 25 Treffen mit Freunden, egal wann', met.length, 25],
      ['Schwer', '🏛️', 'Urgestein', 'Insgesamt 50 Treffen mit Freunden, egal wann', met.length, 50],
      ['Schwer', '🗿', 'Legende', 'Insgesamt 100 Treffen mit Freunden, egal wann', met.length, 100],
      ['Leicht', '🎲', 'Zu dritt', 'Ein Treffen, bei dem zwei Freunde gleichzeitig dabei sind', biggest, 2],
      ['Mittel', '🎪', 'Volles Haus', 'Ein Treffen, bei dem fünf Freunde gleichzeitig dabei sind', biggest, 5],
      ['Leicht', '🖐️', 'Warmgelaufen', 'Insgesamt 5 Treffen mit Freunden, egal wann', met.length, 5],
      ['Schwer', '🪐', 'Unsterblich', 'Insgesamt 200 Treffen mit Freunden, egal wann', met.length, 200],
      ['Leicht', '🍀', 'Zu viert', 'Ein Treffen, bei dem drei Freunde gleichzeitig dabei sind', biggest, 3],
      ['Schwer', '🎡', 'Großveranstaltung', 'Ein Treffen, bei dem acht Freunde gleichzeitig dabei sind', biggest, 8],
      ['Schwer', '🏟️', 'Ausverkauft', 'Ein Treffen, bei dem zehn Freunde gleichzeitig dabei sind', biggest, 10],
    ],
    'Freunde': [
      ['Leicht', '👯', 'Zwei Gesichter', 'Nach und nach 2 verschiedene Freunde getroffen', people, 2],
      ['Mittel', '👥', 'Große Runde', 'Nach und nach 5 verschiedene Freunde getroffen', people, 5],
      ['Mittel', '🧲', 'Magnet', 'Nach und nach 10 verschiedene Freunde getroffen', people, 10],
      ['Schwer', '🌐', 'Netzwerker', 'Nach und nach 15 verschiedene Freunde getroffen', people, 15],
      ['Mittel', '🍻', 'Stammtisch', 'Insgesamt 5 Treffen mit demselben Freund', most(friends), 5],
      ['Schwer', '💞', 'Unzertrennlich', 'Insgesamt 25 Treffen mit demselben Freund', most(friends), 25],
      ['Leicht', '🌱', 'Dreiergespann', 'Nach und nach 3 verschiedene Freunde getroffen', people, 3],
      ['Schwer', '🕸️', 'Gut vernetzt', 'Nach und nach 20 verschiedene Freunde getroffen', people, 20],
      ['Schwer', '🌍', 'Die halbe Stadt', 'Nach und nach 30 verschiedene Freunde getroffen', people, 30],
      ['Mittel', '🤜', 'Beste Kumpel', 'Insgesamt 10 Treffen mit demselben Freund', most(friends), 10],
      ['Schwer', '💍', 'Wie verheiratet', 'Insgesamt 50 Treffen mit demselben Freund', most(friends), 50],
      ['Mittel', '🔱', 'Kleeblatt', 'Drei Freunde, jeden davon mindestens fünfmal getroffen', atLeast(friends, 5), 3],
      ['Schwer', '🖖', 'Feste Clique', 'Fünf Freunde, jeden davon mindestens zehnmal getroffen', atLeast(friends, 10), 5],
    ],
    'Gastgeber und Gast': [
      ['Mittel', '📣', 'Gastgeber', '5-mal ist ein Freund zu deinem Check-in dazugekommen', host, 5],
      ['Schwer', '👑', 'Stadtbekannt', '25-mal ist ein Freund zu deinem Check-in dazugekommen', host, 25],
      ['Mittel', '🏃', 'Mitkommer', '5-mal bist du zum Check-in eines Freundes dazugekommen', guest, 5],
      ['Schwer', '🚀', 'Immer dabei', '25-mal bist du zum Check-in eines Freundes dazugekommen', guest, 25],
      ['Mittel', '📯', 'Einladend', '10-mal ist ein Freund zu deinem Check-in dazugekommen', host, 10],
      ['Schwer', '🏰', 'Institution', '50-mal ist ein Freund zu deinem Check-in dazugekommen', host, 50],
      ['Mittel', '👟', 'Spontan', '10-mal bist du zum Check-in eines Freundes dazugekommen', guest, 10],
      ['Schwer', '🛸', 'Überall dabei', '50-mal bist du zum Check-in eines Freundes dazugekommen', guest, 50],
      ['Mittel', '⚖️', 'Ausgeglichen', '5-mal selbst Besuch bekommen und 5-mal selbst dazugekommen', Math.min(host, guest), 5],
      ['Schwer', '☯️', 'Geben und Nehmen', '20-mal selbst Besuch bekommen und 20-mal selbst dazugekommen', Math.min(host, guest), 20],
    ],
    'Orte': [
      ['Leicht', '🧭', 'Neugierig', 'Einträge an 3 Orten mit verschiedenen Namen', places, 3],
      ['Mittel', '🗺️', 'Entdecker', 'Einträge an 5 Orten mit verschiedenen Namen', places, 5],
      ['Mittel', '🎒', 'Herumgekommen', 'Einträge an 10 Orten mit verschiedenen Namen', places, 10],
      ['Schwer', '✈️', 'Weltenbummler', 'Einträge an 25 Orten mit verschiedenen Namen', places, 25],
      ['Mittel', '🪑', 'Stammgast', 'Insgesamt 5 Einträge am selben Ort, egal wann', regular, 5],
      ['Schwer', '🛋️', 'Inventar', 'Insgesamt 20 Einträge am selben Ort, egal wann', regular, 20],
      ['Mittel', '🔭', 'Kundschafter', 'Einträge an 15 Orten mit verschiedenen Namen', places, 15],
      ['Schwer', '🧗', 'Pionier', 'Einträge an 50 Orten mit verschiedenen Namen', places, 50],
      ['Schwer', '🛰️', 'Kartograf', 'Einträge an 100 Orten mit verschiedenen Namen', places, 100],
      ['Mittel', '🔑', 'Zweitschlüssel', 'Insgesamt 10 Einträge am selben Ort, egal wann', regular, 10],
      ['Schwer', '🗝️', 'Eigener Stuhl', 'Insgesamt 50 Einträge am selben Ort, egal wann', regular, 50],
      ['Mittel', '💒', 'Lieblingsorte', 'Drei Orte, an jedem davon mindestens drei Einträge', atLeast(log.map((e) => e.place), 3), 3],
      ['Schwer', '🏘️', 'Ortskenntnis', 'Zehn Orte, an jedem davon mindestens drei Einträge', atLeast(log.map((e) => e.place), 3), 10],
    ],
    'Zuhause': [
      ['Leicht', '🏠', 'Heimspiel', 'Ein Eintrag mit Standort höchstens 200 m von deinem Zuhause', atHome.length, 1],
      ['Leicht', '🫂', 'Besuch', 'Ein Treffen bei dir zu Hause', visitors.length, 1],
      ['Mittel', '🏡', 'Offene Tür', 'Insgesamt 5 Treffen bei dir zu Hause', visitors.length, 5],
      ['Mittel', '🛏️', 'Herbergseltern', 'Insgesamt 10 Treffen bei dir zu Hause', visitors.length, 10],
      ['Schwer', '🏨', 'Hotel Mama', 'Insgesamt 25 Treffen bei dir zu Hause', visitors.length, 25],
      ['Mittel', '🛗', 'Wohnzimmerrunde', 'Nach und nach drei verschiedene Freunde bei dir zu Hause', guests, 3],
      ['Schwer', '🎠', 'Partykeller', 'Nach und nach zehn verschiedene Freunde bei dir zu Hause', guests, 10],
    ],
    'Vielfalt': [
      ['Leicht', '🥤', 'Abwechslung', 'Nach und nach zwei verschiedene Getränke eingetragen', kinds, 2],
      ['Mittel', '🍹', 'Probierfreudig', 'Nach und nach vier verschiedene Getränke eingetragen', kinds, 4],
      ['Schwer', '🌈', 'Alleskenner', 'Nach und nach sechs verschiedene Getränke eingetragen', kinds, 6],
      ['Schwer', '🧪', 'Mixmeister', 'Nach und nach zehn verschiedene Getränke eingetragen, eigene zählen mit', kinds, 10],
      ['Leicht', '🧃', 'Drei Sorten', 'Nach und nach drei verschiedene Getränke eingetragen', kinds, 3],
      ['Mittel', '🍸', 'Kennerblick', 'Nach und nach fünf verschiedene Getränke eingetragen', kinds, 5],
      ['Schwer', '🧉', 'Weltoffen', 'Nach und nach acht verschiedene Getränke eingetragen, eigene zählen mit', kinds, 8],
      ['Leicht', '🍺', 'Prost', 'Ein Treffen, bei dem du Bier eingetragen hast', having('Bier'), 1],
      ['Leicht', '🍋', 'Halb und halb', 'Ein Treffen, bei dem du Radler eingetragen hast', having('Radler'), 1],
      ['Leicht', '🍷', 'Guter Jahrgang', 'Ein Treffen, bei dem du Wein eingetragen hast', having('Wein'), 1],
      ['Leicht', '🍒', 'Schirmchen', 'Ein Treffen, bei dem du Cocktail eingetragen hast', having('Cocktail'), 1],
      ['Mittel', '🥂', 'Bunte Tafel', 'Bei Treffen nach und nach fünf verschiedene Getränke gehabt', distinct(met.map((e) => e.drink)), 5],
    ],
    'Alkoholfrei und Kaffee': [
      ['Leicht', '💧', 'Klarer Kopf', 'Insgesamt 1-mal „Alkoholfrei“ eingetragen', free, 1],
      ['Mittel', '🚰', 'Quellfrisch', 'Insgesamt 5-mal „Alkoholfrei“ eingetragen', free, 5],
      ['Schwer', '🌊', 'Nüchtern betrachtet', 'Insgesamt 25-mal „Alkoholfrei“ eingetragen', free, 25],
      ['Leicht', '🫖', 'Erste Tasse', 'Insgesamt 1-mal „Kaffee“ eingetragen', coffee, 1],
      ['Mittel', '☕', 'Kaffeekränzchen', 'Insgesamt 5-mal „Kaffee“ eingetragen', coffee, 5],
      ['Mittel', '🐟', 'Wie ein Fisch', 'Insgesamt 10-mal „Alkoholfrei“ eingetragen', free, 10],
      ['Schwer', '🏔️', 'Bergquelle', 'Insgesamt 50-mal „Alkoholfrei“ eingetragen', free, 50],
      ['Mittel', '🫘', 'Bohnenfreund', 'Insgesamt 10-mal „Kaffee“ eingetragen', coffee, 10],
      ['Schwer', '🤎', 'Barista', 'Insgesamt 25-mal „Kaffee“ eingetragen', coffee, 25],
      ['Leicht', '🧊', 'Cool geblieben', 'Ein Treffen, bei dem du „Alkoholfrei“ eingetragen hast', having('Alkoholfrei'), 1],
      ['Mittel', '🕊️', 'Friedensrunde', 'Insgesamt 10 Treffen, bei denen du „Alkoholfrei“ eingetragen hast', having('Alkoholfrei'), 10],
    ],
    'Kalender': [
      ['Leicht', '🛌', 'Sonntagsrunde', 'Ein Treffen an irgendeinem Sonntag', on((d) => d.getDay() === 0), 1],
      ['Mittel', '📅', 'Ganze Woche', 'Jeden Wochentag mindestens ein Treffen, egal in welcher Woche, Pausen sind erlaubt', weekdays, 7],
      ['Leicht', '🌸', 'Frühlingserwachen', 'Ein Treffen im März, April oder Mai', on((d) => d.getMonth() >= 2 && d.getMonth() <= 4), 1],
      ['Leicht', '☀️', 'Sommerabend', 'Ein Treffen im Juni, Juli oder August', on((d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍂', 'Herbstlaub', 'Ein Treffen im September, Oktober oder November', on((d) => d.getMonth() >= 8 && d.getMonth() <= 10), 1],
      ['Leicht', '❄️', 'Wintertreffen', 'Ein Treffen im Dezember, Januar oder Februar', on((d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Schwer', '🗓️', 'Rund ums Jahr', 'In jedem der zwölf Monate ein Treffen, egal in welchem Jahr', months, 12],
      ['Schwer', '🎆', 'Guten Rutsch', 'Ein Treffen am 31. Dezember', on((d) => d.getMonth() === 11 && d.getDate() === 31), 1],
      ['Leicht', '🌙', 'Blauer Montag', 'Ein Treffen an irgendeinem Montag', on((d) => d.getDay() === 1), 1],
      ['Leicht', '🔥', 'Dienstagslaune', 'Ein Treffen an irgendeinem Dienstag', on((d) => d.getDay() === 2), 1],
      ['Leicht', '🐪', 'Bergfest', 'Ein Treffen an irgendeinem Mittwoch', on((d) => d.getDay() === 3), 1],
      ['Leicht', '⚡', 'Kleiner Freitag', 'Ein Treffen an irgendeinem Donnerstag', on((d) => d.getDay() === 4), 1],
      ['Leicht', '🕺', 'Endlich Freitag', 'Ein Treffen an irgendeinem Freitag', on((d) => d.getDay() === 5), 1],
      ['Leicht', '💃', 'Samstagsfieber', 'Ein Treffen an irgendeinem Samstag', on((d) => d.getDay() === 6), 1],
      ['Mittel', '⏳', 'Zweites Jahr', 'Treffen in zwei verschiedenen Kalenderjahren', years, 2],
      ['Schwer', '⌛', 'Alte Zeiten', 'Treffen in drei verschiedenen Kalenderjahren', years, 3],
    ],
    'Unterwegs': [
      ['Leicht', '🚲', 'Ausflug', 'Ein Eintrag mit Standort mindestens 5 km Luftlinie von zu Hause', farthest, 5],
      ['Mittel', '🚆', 'Tagesreise', 'Ein Eintrag mit Standort mindestens 50 km Luftlinie von zu Hause', farthest, 50],
      ['Mittel', '🚗', 'Roadtrip', 'Ein Eintrag mit Standort mindestens 200 km Luftlinie von zu Hause', farthest, 200],
      ['Schwer', '🏝️', 'Fernweh', 'Ein Eintrag mit Standort mindestens 1000 km Luftlinie von zu Hause', farthest, 1000],
      ['Leicht', '🚏', 'Tapetenwechsel', 'Einträge in zwei Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 2],
      ['Mittel', '⛺', 'Wanderlust', 'Einträge in fünf Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 5],
      ['Schwer', '🧳', 'Auf Tour', 'Einträge in zehn Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 10],
    ],
    'Monate': [
      ['Leicht', '⛄', 'Januarloch', 'Ein Treffen im Januar', on((d) => d.getMonth() === 0), 1],
      ['Leicht', '🎭', 'Faschingszeit', 'Ein Treffen im Februar', on((d) => d.getMonth() === 1), 1],
      ['Leicht', '🌷', 'Märzgefühle', 'Ein Treffen im März', on((d) => d.getMonth() === 2), 1],
      ['Leicht', '🐣', 'Aprilwetter', 'Ein Treffen im April', on((d) => d.getMonth() === 3), 1],
      ['Leicht', '🐝', 'Maibock', 'Ein Treffen im Mai', on((d) => d.getMonth() === 4), 1],
      ['Leicht', '🍓', 'Erdbeerzeit', 'Ein Treffen im Juni', on((d) => d.getMonth() === 5), 1],
      ['Leicht', '🏖️', 'Julihitze', 'Ein Treffen im Juli', on((d) => d.getMonth() === 6), 1],
      ['Leicht', '🌻', 'Hundstage', 'Ein Treffen im August', on((d) => d.getMonth() === 7), 1],
      ['Leicht', '🌾', 'Erntezeit', 'Ein Treffen im September', on((d) => d.getMonth() === 8), 1],
      ['Leicht', '🥨', 'Oktoberfest', 'Ein Treffen im Oktober', on((d) => d.getMonth() === 9), 1],
      ['Leicht', '🌫️', 'Novemberblues', 'Ein Treffen im November', on((d) => d.getMonth() === 10), 1],
      ['Leicht', '🎄', 'Adventszeit', 'Ein Treffen im Dezember', on((d) => d.getMonth() === 11), 1],
    ],
    'Feiertage': [
      ['Mittel', '🥳', 'Neujahrsempfang', 'Ein Treffen am 1. Januar', date(1, 1), 1],
      ['Mittel', '💘', 'Herzensangelegenheit', 'Ein Treffen am 14. Februar (Valentinstag)', date(2, 14), 1],
      ['Mittel', '☘️', 'Grüne Insel', 'Ein Treffen am 17. März (St. Patrick\'s Day)', date(3, 17), 1],
      ['Mittel', '📜', 'Reinheitsgebot', 'Ein Treffen am Tag des Bieres (23. April)', date(4, 23), 1],
      ['Mittel', '🧹', 'Tanz in den Mai', 'Ein Treffen am 30. April', date(4, 30), 1],
      ['Mittel', '🥐', 'Kaffeetag', 'Ein Treffen am Tag des Kaffees (1. Oktober)', date(10, 1), 1],
      ['Mittel', '🇪🇺', 'Einheitsrunde', 'Ein Treffen am 3. Oktober', date(10, 3), 1],
      ['Mittel', '🎃', 'Süßes oder Saures', 'Ein Treffen am 31. Oktober (Halloween)', date(10, 31), 1],
      ['Mittel', '🤡', 'Elfter Elfter', 'Ein Treffen am 11.11.', date(11, 11), 1],
      ['Mittel', '🎅', 'Nikolaustrunk', 'Ein Treffen am 6. Dezember (Nikolaus)', date(12, 6), 1],
      ['Mittel', '🎁', 'Bescherung', 'Ein Treffen am 24. Dezember (Heiligabend)', date(12, 24), 1],
      ['Mittel', '🐈‍⬛', 'Glückspilz', 'Ein Treffen an einem Freitag, dem 13.', on((d) => d.getDay() === 5 && d.getDate() === 13), 1],
    ],
    'Tageszeit': [
      ['Leicht', '🥪', 'Mittagspause', 'Ein Treffen zwischen 11 und 14 Uhr', on((d) => d.getHours() >= 11 && d.getHours() < 14), 1],
      ['Leicht', '🌆', 'Feierabend', 'Ein Treffen zwischen 17 und 19 Uhr an einem Werktag', on((d) => d.getDay() % 6 !== 0 && d.getHours() >= 17 && d.getHours() < 19), 1],
      ['Leicht', '🌅', 'Morgenkaffee', 'Einmal „Kaffee“ zwischen 5 und 10 Uhr eingetragen', log.filter((e) => e.drink === 'Kaffee' && new Date(e.at).getHours() >= 5 && new Date(e.at).getHours() < 10).length, 1],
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
