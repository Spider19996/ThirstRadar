// SPDX-License-Identifier: GPL-3.0-or-later
// Badges reward company and variety. None of them counts how much somebody drinks: a day counts once. The streaks are the one exception
// to not rewarding how often.
import { t } from './i18n.ts';
import type { LogEntry, Position } from '../data/types';
import { meters } from './geo.ts';
import { BASE_DRINKS, familyOf } from './drinks.ts';

export type Level = 'Leicht' | 'Mittel' | 'Schwer';
export type Badge = { icon: string; title: string; goal: string; have: number; need: number; level: string; category: string; series: string; rarity: number; color: string };

/** Like in games: white is easy, orange is very hard. */
export const COLORS = ['#d9d9d9', '#eab308', '#3fb950', '#3b82f6', '#ef4444', '#a855f7', '#f97316'];
const BASE: Record<string, number> = { Leicht: 0, Mittel: 2, Schwer: 4 };
const TOP: Record<string, number> = { Leicht: 1, Mittel: 3, Schwer: 6 };

const WORDS = /\b(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)(mal)?\b/gi;
/** Goals that differ only in the number are levels of one series. */
/** Small groups are shown together, so that no menu looks empty. */
const MERGED: Record<string, string> = {
  'Gemeinsam': 'Freunde', 'Tadel': 'Freunde',
  'Gastgeber und Gast': 'Gastgeber und Zuhause', 'Zuhause': 'Gastgeber und Zuhause',
  'Orte': 'Orte und Unterwegs', 'Unterwegs': 'Orte und Unterwegs',
  'Pausen': 'Zeiten und Pausen', 'Tageszeit': 'Zeiten und Pausen', 'Serien': 'Zeiten und Pausen',
};

const seriesOf = (category: string, goal: string) =>
  `${category}|${goal.replace(/, eigene zählen mit/, '').replace(/\d+(-mal)?/g, '#').replace(WORDS, '#').replace(/fünfmal|zehnmal/g, '#mal')}`;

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

/** Christi Himmelfahrt, the German Father's Day: 39 days after Easter Sunday (Gauss' algorithm). */
function isAscensionDay(d: Date) {
  const y = d.getFullYear();
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const j = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * (b % 4) + 2 * j - h - k) % 7;
  const mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = new Date(y, Math.floor((h + l - 7 * mm + 114) / 31) - 1, ((h + l - 7 * mm + 114) % 31) + 1);
  const ascension = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + 39);
  return d.getMonth() === ascension.getMonth() && d.getDate() === ascension.getDate();
}

/** `level`, icon, title, goal, how far you are, how far to go. */
type Row = [Level, string, string, string, number, number];

/** What is filled in; badges for it only count when this is given. */
export type Facts = { picture: boolean; body: boolean; home: boolean; spots: number; friends: number; scoldsGiven?: number; scoldsGot?: number; hosted?: number };

export function badges(log: LogEntry[], home?: Position | null, facts?: Facts, now = Date.now()): Badge[] {
  const filled = facts ? [facts.picture, facts.body, facts.home, facts.spots > 0, facts.friends > 0].map(Number) : [0, 0, 0, 0, 0];
  // Nothing is counted per drink: a meeting counts once a day, whoever and however much.
  const day = (e: LogEntry) => new Date(e.at).toDateString();
  const atPlace = (e: LogEntry) => key(e.place ?? '');
  const once = (list: LogEntry[], by: (e: LogEntry) => string) => [...new Map(list.map((e) => [by(e), e])).values()];
  const days = new Map<string, LogEntry & { drinks: string[] }>();
  for (const e of [...log].sort((a, b) => a.at - b.at).filter((e) => e.with.length)) {
    const d = days.get(day(e));
    if (!d) days.set(day(e), { ...e, with: [...e.with], drinks: [e.drink] });
    else {
      d.with = [...new Set([...d.with, ...e.with])];
      d.drinks.push(e.drink);
    }
  }
  const met = [...days.values()];
  const friends = met.flatMap((e) => e.with);
  const people = distinct(friends);
  // Being the host means at your own home.
  const host = home ? new Set(log.filter((e) => e.mine && e.with.length && e.position && meters(home, e.position) < 200).map(day)).size : 0;
  const guest = distinct(log.filter((e) => !e.mine && e.with.length).map(day));
  const places = distinct(log.map((e) => e.place));
  const visits = once(log, (e) => `${day(e)}|${atPlace(e)}`);
  const regular = most(visits.map((e) => e.place));
  const kinds = distinct(log.map((e) => e.drink));
  const free = distinct(log.filter((e) => familyOf(e.drink) === 'Alkoholfrei' && e.drink !== 'Kaffee').map(day));
  const coffee = distinct(log.filter((e) => e.drink === 'Kaffee').map(day));
  const atHome = home ? log.filter((e) => e.position && meters(home, e.position) < 200) : [];
  const visitors = once(atHome.filter((e) => e.with.length), day);
  // At the same time: from one entry, not from everybody met over the whole day.
  const biggest = Math.max(0, ...log.map((e) => e.with.length));
  const dates = met.map((e) => new Date(e.at));
  const weekdays = distinct(dates.map((d) => d.getDay()));
  const months = distinct(dates.map((d) => d.getMonth()));
  const on = (test: (d: Date) => boolean) => dates.filter(test).length;
  const date = (month: number, day: number) => on((d) => d.getMonth() === month - 1 && d.getDate() === day);
  const years = distinct(dates.map((d) => d.getFullYear()));
  const having = (drink: string) => met.filter((e) => e.drinks.some((d) => d === drink || (drink !== 'Radler' && d !== 'Kaffee' && familyOf(d) === drink))).length;
  const during = (drinks: string[], test: (d: Date) => boolean) => met.filter((e) => e.drinks.some((d) => drinks.includes(familyOf(d)) || drinks.includes(d)) && test(new Date(e.at))).length;
  const alcoholic = met.flatMap((e) => e.drinks).filter((name) => BASE_DRINKS.some((d) => d.name === name && d.abv > 0));
  const spirits = distinct(alcoholic);
  const families = distinct(alcoholic.map(familyOf));
  // The most days in a row with alcohol. A day lasts until six in the morning, so that one long night is one day.
  const boozed = [...new Set(log.filter((e) => BASE_DRINKS.some((d) => d.name === e.drink && d.abv > 0)).map((e) => {
    const d = new Date(e.at - 6 * 3_600_000);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  }))].sort((a, b) => a - b);
  let streak = 0;
  for (let i = 0, run = 0; i < boozed.length; i++) streak = Math.max(streak, (run = i && boozed[i] === boozed[i - 1] + 1 ? run + 1 : 1));
  const guests = distinct(atHome.flatMap((e) => e.with));
  const farthest = home ? Math.floor(Math.max(0, ...log.map((e) => (e.position ? meters(home, e.position) : 0))) / 1000) : 0;
  // Cells of about ten kilometres.
  const areas = distinct(log.map((e) => e.position && `${Math.round(e.position.lat * 10)},${Math.round(e.position.lng * 10)}`));

  // Days with water next to something else, meetings you stayed sober at, and how long you are here.
  const watered = distinct(log.filter((e) => e.drink === 'Wasser' && log.some((o) => o.drink !== 'Wasser' && day(o) === day(e))).map(day));
  const sober = met.filter((e) => e.drinks.every((d) => familyOf(d) === 'Alkoholfrei' && d !== 'Kaffee')).length;
  // Cells of about fifty kilometres.
  const regions = distinct(log.map((e) => e.position && `${Math.round(e.position.lat * 2)},${Math.round(e.position.lng * 2)}`));
  const age = log.length ? Math.floor((Math.max(now, ...log.map((e) => e.at)) - Math.min(...log.map((e) => e.at))) / 86_400_000) : 0;
  // The most weeks in a row with the same friend.
  const week = (at: number) => Math.floor((at / 86_400_000 + 3) / 7);
  const round = Math.max(0, ...[...new Set(friends)].map((id) => {
    const weeks = [...new Set(met.filter((e) => e.with.includes(id)).map((e) => week(e.at)))].sort((a, b) => a - b);
    let best = 0, run = 0;
    weeks.forEach((w, i) => (best = Math.max(best, (run = i && w === weeks[i - 1] + 1 ? run + 1 : 1))));
    return best;
  }));

  // The longest stretch without an entry, including the one that is running now.
  const stamps = log.map((e) => e.at).sort((a, b) => a - b);
  const pause = Math.floor(Math.max(0, ...stamps.slice(1).map((s, i) => s - stamps[i]), stamps.length ? now - stamps[stamps.length - 1] : 0) / 86_400_000);

  const categories: Record<string, Row[]> = {
    'Erste Schritte': [
      ['Leicht', '👣', 'Anfänger', 'Dein erster Eintrag im Verlauf, auch allein', log.length, 1],
      ['Leicht', '🤝', 'Anstoßer', 'Ein Treffen mit mindestens einem Freund', met.length, 1],
      ['Leicht', '🚪', 'Gern gesehener Gast', 'Du bist einmal zum Check-in eines Freundes dazugekommen', guest, 1],
      ['Leicht', '🛎️', 'Türöffner', 'Ein Freund ist einmal bei dir zu Hause dazugekommen', host, 1],
      ['Leicht', '📍', 'Ortsmelder', 'Ein Eintrag, bei dem ein Ortsname steht', places, 1],
    ],
    'Gemeinsam': [
      ['Mittel', '🎉', 'Geselliger', 'An 10 Tagen Freunde getroffen', met.length, 10],
      ['Mittel', '🎊', 'Feierfreund', 'An 25 Tagen Freunde getroffen', met.length, 25],
      ['Schwer', '🏛️', 'Urgestein', 'An 50 Tagen Freunde getroffen', met.length, 50],
      ['Schwer', '🗿', 'Legende', 'An 100 Tagen Freunde getroffen', met.length, 100],
      ['Leicht', '🎲', 'Trio-Spieler', 'Ein Treffen, bei dem zwei Freunde gleichzeitig dabei sind', biggest, 2],
      ['Mittel', '🎪', 'Hausfüller', 'Ein Treffen, bei dem fünf Freunde gleichzeitig dabei sind', biggest, 5],
      ['Leicht', '🖐️', 'Warmläufer', 'An 5 Tagen Freunde getroffen', met.length, 5],
      ['Schwer', '🪐', 'Unsterblicher', 'An 200 Tagen Freunde getroffen', met.length, 200],
      ['Leicht', '🍀', 'Vierte-Rad-Holer', 'Ein Treffen, bei dem drei Freunde gleichzeitig dabei sind', biggest, 3],
      ['Schwer', '🎡', 'Veranstalter', 'Ein Treffen, bei dem acht Freunde gleichzeitig dabei sind', biggest, 8],
      ['Schwer', '🏟️', 'Stadionfüller', 'Ein Treffen, bei dem zehn Freunde gleichzeitig dabei sind', biggest, 10],
      ['Mittel', '🎈', 'Ballonfahrer', 'An 15 Tagen Freunde getroffen', met.length, 15],
      ['Mittel', '🎺', 'Fanfare', 'An 35 Tagen Freunde getroffen', met.length, 35],
      ['Schwer', '🎖️', 'Ehrengast', 'An 75 Tagen Freunde getroffen', met.length, 75],
      ['Schwer', '🏺', 'Antiquität', 'An 150 Tagen Freunde getroffen', met.length, 150],
      ['Mittel', '🀄', 'Skatrunde', 'Ein Treffen, bei dem vier Freunde gleichzeitig dabei sind', biggest, 4],
      ['Mittel', '🎳', 'Kegelclub', 'Ein Treffen, bei dem sechs Freunde gleichzeitig dabei sind', biggest, 6],
      ['Schwer', '🧙', 'Sieben Zwerge', 'Ein Treffen, bei dem sieben Freunde gleichzeitig dabei sind', biggest, 7],
      ['Schwer', '🥁', 'Spielmannszug', 'Ein Treffen, bei dem neun Freunde gleichzeitig dabei sind', biggest, 9],
    ],
    'Freunde': [
      ['Leicht', '👯', 'Kennenlerner', 'Nach und nach 2 verschiedene Freunde getroffen', people, 2],
      ['Mittel', '👥', 'Rundenschmeißer', 'Nach und nach 5 verschiedene Freunde getroffen', people, 5],
      ['Mittel', '🧲', 'Magnet', 'Nach und nach 10 verschiedene Freunde getroffen', people, 10],
      ['Schwer', '🌐', 'Netzwerker', 'Nach und nach 15 verschiedene Freunde getroffen', people, 15],
      ['Mittel', '🍻', 'Stammtischler', 'An 5 Tagen denselben Freund getroffen', most(friends), 5],
      ['Schwer', '💞', 'Unzertrennlicher', 'An 25 Tagen denselben Freund getroffen', most(friends), 25],
      ['Leicht', '🌱', 'Gespannführer', 'Nach und nach 3 verschiedene Freunde getroffen', people, 3],
      ['Schwer', '🕸️', 'Strippenzieher', 'Nach und nach 20 verschiedene Freunde getroffen', people, 20],
      ['Schwer', '🌍', 'Stadtbekanntschaft', 'Nach und nach 30 verschiedene Freunde getroffen', people, 30],
      ['Mittel', '🤜', 'Bester Kumpel', 'An 10 Tagen denselben Freund getroffen', most(friends), 10],
      ['Schwer', '💍', 'Ehepartner', 'An 50 Tagen denselben Freund getroffen', most(friends), 50],
      ['Mittel', '🔱', 'Kleeblattpfleger', 'Drei Freunde, jeden davon an mindestens fünf Tagen getroffen', atLeast(friends, 5), 3],
      ['Schwer', '🖖', 'Cliquenchef', 'Fünf Freunde, jeden davon an mindestens zehn Tagen getroffen', atLeast(friends, 10), 5],
      ['Mittel', '🐝‍⬛', 'Schwarmführer', 'Nach und nach 7 verschiedene Freunde getroffen', people, 7],
      ['Schwer', '📇', 'Adressbuch', 'Nach und nach 25 verschiedene Freunde getroffen', people, 25],
      ['Mittel', '🔗', 'Kettenglied', 'An 15 Tagen denselben Freund getroffen', most(friends), 15],
      ['Schwer', '🪢', 'Seemannsknoten', 'An 35 Tagen denselben Freund getroffen', most(friends), 35],
    ],
    'Gastgeber und Gast': [
      ['Mittel', '📣', 'Gastgeber', 'An 5 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 5],
      ['Schwer', '👑', 'Lokalprominenz', 'An 25 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 25],
      ['Mittel', '🏃', 'Mitkommer', 'An 5 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 5],
      ['Schwer', '🚀', 'Dauergast', 'An 25 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 25],
      ['Mittel', '📯', 'Einlader', 'An 10 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 10],
      ['Schwer', '🏰', 'Herbergsvater der Stadt', 'An 50 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 50],
      ['Mittel', '👟', 'Spontaner', 'An 10 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 10],
      ['Schwer', '🛸', 'Hansdampf', 'An 50 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 50],
      ['Mittel', '⚖️', 'Ausgleicher', 'An 5 Tagen Besuch bekommen und an 5 Tagen selbst dazugekommen', Math.min(host, guest), 5],
      ['Schwer', '☯️', 'Diplomat', 'An 20 Tagen Besuch bekommen und an 20 Tagen selbst dazugekommen', Math.min(host, guest), 20],
      ['Mittel', '🍽️', 'Gute Stube', 'An 15 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 15],
      ['Schwer', '🛖', 'Hüttenwirt', 'An 35 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 35],
      ['Mittel', '🧦', 'Sockengast', 'An 15 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 15],
      ['Schwer', '🪩', 'Partyschreck', 'An 35 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 35],
    ],
    'Orte': [
      ['Leicht', '🧭', 'Neugieriger', 'Einträge an 3 Orten mit verschiedenen Namen', places, 3],
      ['Mittel', '🗺️', 'Entdecker', 'Einträge an 5 Orten mit verschiedenen Namen', places, 5],
      ['Mittel', '🎒', 'Herumtreiber', 'Einträge an 10 Orten mit verschiedenen Namen', places, 10],
      ['Schwer', '✈️', 'Weltenbummler', 'Einträge an 25 Orten mit verschiedenen Namen', places, 25],
      ['Mittel', '🪑', 'Stammgast', 'An 5 verschiedenen Tagen am selben Ort eingetragen', regular, 5],
      ['Schwer', '🛋️', 'Inventarstück', 'An 20 verschiedenen Tagen am selben Ort eingetragen', regular, 20],
      ['Mittel', '🔭', 'Kundschafter', 'Einträge an 15 Orten mit verschiedenen Namen', places, 15],
      ['Schwer', '🧗', 'Pionier', 'Einträge an 50 Orten mit verschiedenen Namen', places, 50],
      ['Schwer', '🛰️', 'Kartograf', 'Einträge an 100 Orten mit verschiedenen Namen', places, 100],
      ['Mittel', '🔑', 'Zweitschlüsselbesitzer', 'An 10 verschiedenen Tagen am selben Ort eingetragen', regular, 10],
      ['Schwer', '🗝️', 'Stuhlbesitzer', 'An 50 verschiedenen Tagen am selben Ort eingetragen', regular, 50],
      ['Mittel', '💒', 'Ortsliebhaber', 'Drei Orte, jeden davon an mindestens drei Tagen besucht', atLeast(visits.map((e) => e.place), 3), 3],
      ['Schwer', '🏘️', 'Ortskundiger', 'Zehn Orte, jeden davon an mindestens drei Tagen besucht', atLeast(visits.map((e) => e.place), 3), 10],
      ['Leicht', '🐾', 'Spurensucher', 'Einträge an 7 Orten mit verschiedenen Namen', places, 7],
      ['Mittel', '🚵', 'Geländegänger', 'Einträge an 20 Orten mit verschiedenen Namen', places, 20],
      ['Schwer', '🦅', 'Adlerauge', 'Einträge an 35 Orten mit verschiedenen Namen', places, 35],
      ['Schwer', '📚', 'Atlas', 'Einträge an 75 Orten mit verschiedenen Namen', places, 75],
      ['Mittel', '🪵', 'Sitzfleisch', 'An 15 verschiedenen Tagen am selben Ort eingetragen', regular, 15],
      ['Schwer', '🌳', 'Wurzelschläger', 'An 35 verschiedenen Tagen am selben Ort eingetragen', regular, 35],
    ],
    'Zuhause': [
      ['Leicht', '🏠', 'Heimspieler', 'Ein Eintrag mit Standort höchstens 200 m von deinem Zuhause', atHome.length, 1],
      ['Leicht', '🫂', 'Besuchsempfänger', 'Ein Treffen bei dir zu Hause', visitors.length, 1],
      ['Mittel', '🏡', 'Türaufhalter', 'An 5 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 5],
      ['Mittel', '🛏️', 'Herbergswirt', 'An 10 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 10],
      ['Schwer', '🏨', 'Hotelier', 'An 25 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 25],
      ['Mittel', '🛗', 'Wohnzimmerwirt', 'Nach und nach drei verschiedene Freunde bei dir zu Hause', guests, 3],
      ['Schwer', '🎠', 'Partykellerchef', 'Nach und nach zehn verschiedene Freunde bei dir zu Hause', guests, 10],
      ['Leicht', '🔔', 'Haustürklingel', 'An 3 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 3],
      ['Schwer', '🏚️', 'Vereinsheim', 'An 15 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 15],
      ['Mittel', '🕯️', 'Sofarunde', 'Nach und nach 5 verschiedene Freunde bei dir zu Hause', guests, 5],
      ['Schwer', '🏯', 'Hofhalter', 'Nach und nach 15 verschiedene Freunde bei dir zu Hause', guests, 15],
    ],
    'Vielfalt': [
      ['Leicht', '🥤', 'Abwechsler', 'Nach und nach zwei verschiedene Getränke eingetragen, eigene zählen mit', kinds, 2],
      ['Mittel', '🍹', 'Probierer', 'Nach und nach vier verschiedene Getränke eingetragen, eigene zählen mit', kinds, 4],
      ['Schwer', '🌈', 'Alleskenner', 'Nach und nach sechs verschiedene Getränke eingetragen, eigene zählen mit', kinds, 6],
      ['Schwer', '🧪', 'Mixmeister', 'Nach und nach zehn verschiedene Getränke eingetragen, eigene zählen mit', kinds, 10],
      ['Leicht', '🧃', 'Sortensammler', 'Nach und nach drei verschiedene Getränke eingetragen, eigene zählen mit', kinds, 3],
      ['Mittel', '🍸', 'Kenner', 'Nach und nach fünf verschiedene Getränke eingetragen, eigene zählen mit', kinds, 5],
      ['Schwer', '🧉', 'Kosmopolit', 'Nach und nach acht verschiedene Getränke eingetragen, eigene zählen mit', kinds, 8],
      ['Leicht', '🍺', 'Biertrinker', 'Ein Treffen, bei dem du Bier eingetragen hast', having('Bier'), 1],
      ['Leicht', '🍋', 'Radlerfahrer', 'Ein Treffen, bei dem du Radler eingetragen hast', having('Radler'), 1],
      ['Leicht', '🍷', 'Winzerfreund', 'Ein Treffen, bei dem du Wein eingetragen hast', having('Wein'), 1],
      ['Leicht', '🍒', 'Schirmchensammler', 'Ein Treffen, bei dem du Cocktail eingetragen hast', having('Cocktail'), 1],
      ['Mittel', '🥂', 'Tafelmeister', 'Bei Treffen nach und nach fünf verschiedene Getränke gehabt', distinct(met.flatMap((e) => e.drinks)), 5],
      ['Mittel', '🎨', 'Farbenfroh', 'Nach und nach 7 verschiedene Getränke eingetragen, eigene zählen mit', kinds, 7],
      ['Schwer', '🗃️', 'Getränkekarte', 'Nach und nach 12 verschiedene Getränke eingetragen, eigene zählen mit', kinds, 12],
      ['Leicht', '🔀', 'Durchprobierer', 'Bei Treffen nach und nach 3 verschiedene alkoholische Sorten gehabt', spirits, 3],
      ['Mittel', '🎰', 'Sortenjäger', 'Bei Treffen nach und nach 6 verschiedene alkoholische Sorten gehabt', spirits, 6],
      ['Mittel', '🧫', 'Laborant', 'Bei Treffen nach und nach 10 verschiedene alkoholische Sorten gehabt', spirits, 10],
      ['Schwer', '🗄️', 'Barschrank', 'Bei Treffen nach und nach 15 verschiedene alkoholische Sorten gehabt', spirits, 15],
      ['Schwer', '🏪', 'Getränkemarkt', 'Bei Treffen nach und nach 20 verschiedene alkoholische Sorten gehabt', spirits, 20],
      ['Schwer', '🧠', 'Wandelndes Barbuch', 'Bei Treffen nach und nach 25 verschiedene alkoholische Sorten gehabt', spirits, 25],
      ['Leicht', '🍏', 'Dreikampf', 'Bei Treffen nach und nach 3 Getränkearten mit Alkohol gehabt (Bier, Wein, Schnaps …)', families, 3],
      ['Mittel', '🌶️', 'Fünfkampf', 'Bei Treffen nach und nach 5 Getränkearten mit Alkohol gehabt (Bier, Wein, Schnaps …)', families, 5],
      ['Schwer', '🎽', 'Zehnkämpfer', 'Bei Treffen nach und nach 8 Getränkearten mit Alkohol gehabt (Bier, Wein, Schnaps …)', families, 8],
    ],
    'Bier': [
      ['Leicht', '🌼', 'Hopfenschnupperer', 'Ein Treffen, bei dem du Pils eingetragen hast', having('Pils'), 1],
      ['Mittel', '🏅', 'Pilskenner', 'An 5 Tagen Pils bei einem Treffen eingetragen', having('Pils'), 5],
      ['Leicht', '🔆', 'Hellseher', 'Ein Treffen, bei dem du Helles eingetragen hast', having('Helles'), 1],
      ['Mittel', '🌞', 'Biergartenkind', 'An 5 Tagen Helles bei einem Treffen eingetragen', having('Helles'), 5],
      ['Leicht', '🥖', 'Weizenkeim', 'Ein Treffen, bei dem du Weizen eingetragen hast', having('Weizen'), 1],
      ['Mittel', '🚜', 'Weißbierbauer', 'An 5 Tagen Weizen bei einem Treffen eingetragen', having('Weizen'), 5],
      ['Leicht', '⛪', 'Domspatz', 'Ein Treffen, bei dem du Kölsch / Alt eingetragen hast', having('Kölsch / Alt'), 1],
      ['Mittel', '🚣', 'Rheinschiffer', 'An 5 Tagen Kölsch / Alt bei einem Treffen eingetragen', having('Kölsch / Alt'), 5],
      ['Mittel', '🚴', 'Tour de Radler', 'An 5 Tagen Radler bei einem Treffen eingetragen', having('Radler'), 5],
      ['Mittel', '🛢️', 'Fassanstich', 'An 10 Tagen Bier bei einem Treffen eingetragen', having('Bier'), 10],
      ['Schwer', '🫐', 'Braukessel', 'An 25 Tagen Bier bei einem Treffen eingetragen', having('Bier'), 25],
      ['Schwer', '🍈', 'Bierkönig', 'An 50 Tagen Bier bei einem Treffen eingetragen', having('Bier'), 50],
    ],
    'Wein und Sekt': [
      ['Leicht', '🤍', 'Weißweinfreund', 'Ein Treffen, bei dem du Weißwein eingetragen hast', having('Weißwein'), 1],
      ['Mittel', '🦢', 'Weißer Schwan', 'An 5 Tagen Weißwein bei einem Treffen eingetragen', having('Weißwein'), 5],
      ['Leicht', '🥥', 'Rotweinfreund', 'Ein Treffen, bei dem du Rotwein eingetragen hast', having('Rotwein'), 1],
      ['Mittel', '🌹', 'Rotweinromantiker', 'An 5 Tagen Rotwein bei einem Treffen eingetragen', having('Rotwein'), 5],
      ['Leicht', '🎀', 'Rosarote Brille', 'Ein Treffen, bei dem du Rosé eingetragen hast', having('Rosé'), 1],
      ['Mittel', '🦩', 'Flamingo', 'An 5 Tagen Rosé bei einem Treffen eingetragen', having('Rosé'), 5],
      ['Leicht', '🫧', 'Sprudelkopf', 'Ein Treffen, bei dem du Weinschorle eingetragen hast', having('Weinschorle'), 1],
      ['Mittel', '⛲', 'Schorlekönig', 'An 5 Tagen Weinschorle bei einem Treffen eingetragen', having('Weinschorle'), 5],
      ['Leicht', '🧣', 'Frostbeule', 'Ein Treffen, bei dem du Glühwein eingetragen hast', having('Glühwein'), 1],
      ['Mittel', '🧤', 'Budenzauber', 'An 5 Tagen Glühwein bei einem Treffen eingetragen', having('Glühwein'), 5],
      ['Leicht', '✨', 'Prickelnd', 'Ein Treffen, bei dem du Sekt eingetragen hast', having('Sekt'), 1],
      ['Leicht', '💅', 'Prosecco-Laune', 'Ein Treffen, bei dem du Prosecco eingetragen hast', having('Prosecco'), 1],
      ['Mittel', '👒', 'Damenrunde', 'An 5 Tagen Prosecco bei einem Treffen eingetragen', having('Prosecco'), 5],
      ['Leicht', '💎', 'Edelschlürfer', 'Ein Treffen, bei dem du Champagner eingetragen hast', having('Champagner'), 1],
      ['Mittel', '🤵', 'Oberschicht', 'An 5 Tagen Champagner bei einem Treffen eingetragen', having('Champagner'), 5],
      ['Mittel', '🍇', 'Weinlese', 'An 10 Tagen Wein bei einem Treffen eingetragen', having('Wein'), 10],
      ['Schwer', '🍍', 'Kellermeister', 'An 25 Tagen Wein bei einem Treffen eingetragen', having('Wein'), 25],
      ['Schwer', '⚜️', 'Weingott', 'An 50 Tagen Wein bei einem Treffen eingetragen', having('Wein'), 50],
      ['Mittel', '🎇', 'Korkenknaller', 'An 10 Tagen Sekt bei einem Treffen eingetragen', having('Sekt'), 10],
      ['Schwer', '🧨', 'Dauerperlen', 'An 25 Tagen Sekt bei einem Treffen eingetragen', having('Sekt'), 25],
    ],
    'Cocktails und Longdrinks': [
      ['Leicht', '🌴', 'Minzfrisch', 'Ein Treffen, bei dem du Mojito eingetragen hast', having('Mojito'), 1],
      ['Mittel', '🦜', 'Havanna-Nächte', 'An 5 Tagen Mojito bei einem Treffen eingetragen', having('Mojito'), 5],
      ['Leicht', '🥝', 'Limettenquetscher', 'Ein Treffen, bei dem du Caipirinha eingetragen hast', having('Caipirinha'), 1],
      ['Mittel', '🇧🇷', 'Copacabana', 'An 5 Tagen Caipirinha bei einem Treffen eingetragen', having('Caipirinha'), 5],
      ['Leicht', '🧡', 'Orangenschale', 'Ein Treffen, bei dem du Aperol Spritz eingetragen hast', having('Aperol Spritz'), 1],
      ['Mittel', '🌇', 'Dolce Vita', 'An 5 Tagen Aperol Spritz bei einem Treffen eingetragen', having('Aperol Spritz'), 5],
      ['Leicht', '📐', 'Langer Atem', 'Ein Treffen, bei dem du Longdrink eingetragen hast', having('Longdrink'), 1],
      ['Leicht', '🫒', 'Wacholderfreund', 'Ein Treffen, bei dem du Gin Tonic eingetragen hast', having('Gin Tonic'), 1],
      ['Mittel', '🎩', 'Gentleman-Runde', 'An 5 Tagen Gin Tonic bei einem Treffen eingetragen', having('Gin Tonic'), 5],
      ['Leicht', '🔋', 'Aufgeladen', 'Ein Treffen, bei dem du Wodka Energy eingetragen hast', having('Wodka Energy'), 1],
      ['Mittel', '🦇', 'Nachtaktiv', 'An 5 Tagen Wodka Energy bei einem Treffen eingetragen', having('Wodka Energy'), 5],
      ['Leicht', '🦑', 'Leichtmatrose', 'Ein Treffen, bei dem du Cola-Rum eingetragen hast', having('Cola-Rum'), 1],
      ['Mittel', '🏴‍☠️', 'Freibeuter', 'An 5 Tagen Cola-Rum bei einem Treffen eingetragen', having('Cola-Rum'), 5],
      ['Mittel', '🥄', 'Barhocker', 'An 10 Tagen Cocktail bei einem Treffen eingetragen', having('Cocktail'), 10],
      ['Schwer', '🦚', 'Paradiesvogel', 'An 25 Tagen Cocktail bei einem Treffen eingetragen', having('Cocktail'), 25],
      ['Mittel', '🧋', 'Strohhalmprofi', 'An 10 Tagen Longdrink bei einem Treffen eingetragen', having('Longdrink'), 10],
      ['Schwer', '🎷', 'Nachtschwärmer', 'An 25 Tagen Longdrink bei einem Treffen eingetragen', having('Longdrink'), 25],
    ],
    'Schnaps und Likör': [
      ['Leicht', '🍬', 'Süßschnabel', 'Ein Treffen, bei dem du Likör eingetragen hast', having('Likör'), 1],
      ['Leicht', '🥭', 'Kräuterhexe', 'Ein Treffen, bei dem du Kräuterlikör eingetragen hast', having('Kräuterlikör'), 1],
      ['Mittel', '🦌', 'Jägermeisterschaft', 'An 5 Tagen Kräuterlikör bei einem Treffen eingetragen', having('Kräuterlikör'), 5],
      ['Leicht', '👅', 'Kurzentschlossen', 'Ein Treffen, bei dem du Schnaps eingetragen hast', having('Schnaps'), 1],
      ['Leicht', '🐻', 'Russischer Bär', 'Ein Treffen, bei dem du Wodka eingetragen hast', having('Wodka'), 1],
      ['Mittel', '🪆', 'Matrjoschka', 'An 5 Tagen Wodka bei einem Treffen eingetragen', having('Wodka'), 5],
      ['Leicht', '🌽', 'Kornkreis', 'Ein Treffen, bei dem du Korn eingetragen hast', having('Korn'), 1],
      ['Mittel', '🐓', 'Dorfgockel', 'An 5 Tagen Korn bei einem Treffen eingetragen', having('Korn'), 5],
      ['Leicht', '🧂', 'Salz und Zitrone', 'Ein Treffen, bei dem du Tequila eingetragen hast', having('Tequila'), 1],
      ['Mittel', '🤠', 'Sombrero', 'An 5 Tagen Tequila bei einem Treffen eingetragen', having('Tequila'), 5],
      ['Leicht', '🍑', 'Obstkorb', 'Ein Treffen, bei dem du Obstler eingetragen hast', having('Obstler'), 1],
      ['Mittel', '🐐', 'Almhüttengast', 'An 5 Tagen Obstler bei einem Treffen eingetragen', having('Obstler'), 5],
      ['Leicht', '🪙', 'Fassprobe', 'Ein Treffen, bei dem du Whisky eingetragen hast', having('Whisky'), 1],
      ['Mittel', '🍯', 'Honigtopf', 'An 10 Tagen Likör bei einem Treffen eingetragen', having('Likör'), 10],
      ['Schwer', '🧁', 'Zuckerbäcker', 'An 25 Tagen Likör bei einem Treffen eingetragen', having('Likör'), 25],
      ['Mittel', '🧯', 'Feuerwehr', 'An 10 Tagen Schnaps bei einem Treffen eingetragen', having('Schnaps'), 10],
      ['Schwer', '🐉', 'Drachentöter', 'An 25 Tagen Schnaps bei einem Treffen eingetragen', having('Schnaps'), 25],
      ['Mittel', '🏴', 'Schotte', 'An 10 Tagen Whisky bei einem Treffen eingetragen', having('Whisky'), 10],
      ['Schwer', '🦉', 'Alter Jahrgang', 'An 25 Tagen Whisky bei einem Treffen eingetragen', having('Whisky'), 25],
    ],
    'Trinkanlässe': [
      ['Mittel', '🥒', 'Glühweinadvent', 'Ein Treffen mit Glühwein im Dezember', during(['Glühwein'], (d) => d.getMonth() === 11), 1],
      ['Mittel', '🧀', 'Anstoßen um zwölf', 'Ein Treffen mit Sekt oder Champagner an Silvester oder Neujahr', during(['Sekt', 'Champagner'], (d) => (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1)), 1],
      ['Mittel', '🥜', 'Reinheitsgebot', 'Ein Treffen mit Bier am Tag des Bieres (23. April)', during(['Bier'], (d) => d.getMonth() === 3 && d.getDate() === 23), 1],
      ['Mittel', '⛱️', 'Sommerspritz', 'Ein Treffen mit Aperol Spritz im Juni, Juli oder August', during(['Aperol Spritz'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Mittel', '🌰', 'Festzelt', 'Ein Treffen mit Bier im September oder Oktober', during(['Bier'], (d) => d.getMonth() === 8 || d.getMonth() === 9), 1],
      ['Leicht', '🌃', 'Wochenendbier', 'Ein Treffen mit Bier an einem Freitag oder Samstag', during(['Bier'], (d) => d.getDay() === 5 || d.getDay() === 6), 1],
    ],
    'Serien': [
      ['Leicht', '🐫', 'Nachschlag', 'An 2 Tagen am Stück etwas Alkoholisches eingetragen', streak, 2],
      ['Leicht', '🎬', 'Trilogie', 'An 3 Tagen am Stück etwas Alkoholisches eingetragen', streak, 3],
      ['Mittel', '🚂', 'Werkwoche', 'An 5 Tagen am Stück etwas Alkoholisches eingetragen', streak, 5],
      ['Mittel', '📆', 'Durchzecher', 'An 7 Tagen am Stück etwas Alkoholisches eingetragen', streak, 7],
      ['Schwer', '🦾', 'Dauerläufer', 'An 14 Tagen am Stück etwas Alkoholisches eingetragen', streak, 14],
      ['Schwer', '🚒', 'Eiserne Leber', 'An 30 Tagen am Stück etwas Alkoholisches eingetragen', streak, 30],
      ['Schwer', '🍶', 'Alkoholiker', 'An 180 Tagen am Stück etwas Alkoholisches eingetragen', streak, 180],
    ],
    'Alkoholfrei und Kaffee': [
      ['Leicht', '💧', 'Klardenker', 'An 1 Tag etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 1],
      ['Mittel', '🚰', 'Quellentaucher', 'An 5 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 5],
      ['Schwer', '🌊', 'Nüchterner Beobachter', 'An 25 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 25],
      ['Leicht', '🫖', 'Kaffeeneuling', 'An einem Tag „Kaffee“ eingetragen', coffee, 1],
      ['Mittel', '☕', 'Kaffeetante', 'An 5 Tagen „Kaffee“ eingetragen', coffee, 5],
      ['Mittel', '🐟', 'Wasserratte', 'An 10 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 10],
      ['Schwer', '🏔️', 'Quellenhüter', 'An 50 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 50],
      ['Mittel', '🫘', 'Bohnenfreund', 'An 10 Tagen „Kaffee“ eingetragen', coffee, 10],
      ['Schwer', '🤎', 'Barista', 'An 25 Tagen „Kaffee“ eingetragen', coffee, 25],
      ['Leicht', '🧊', 'Cooler Kopf', 'Ein Treffen, bei dem du etwas Alkoholfreies eingetragen hast (Kaffee zählt nicht)', having('Alkoholfrei'), 1],
      ['Mittel', '🕊️', 'Friedensstifter', 'An 10 Tagen etwas Alkoholfreies bei einem Treffen eingetragen (Kaffee zählt nicht)', having('Alkoholfrei'), 10],
      ['Mittel', '🐬', 'Delfin', 'An 15 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 15],
      ['Schwer', '🐳', 'Blauwal', 'An 35 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 35],
      ['Mittel', '🍪', 'Kaffeekränzchen', 'An 15 Tagen „Kaffee“ eingetragen', coffee, 15],
      ['Schwer', '🌋', 'Koffeinvulkan', 'An 35 Tagen „Kaffee“ eingetragen', coffee, 35],
    ],
    'Kalender': [
      ['Leicht', '🛌', 'Frühschopper', 'Ein Treffen an irgendeinem Sonntag', on((d) => d.getDay() === 0), 1],
      ['Mittel', '📅', 'Wochenarbeiter', 'Jeden Wochentag mindestens ein Treffen, egal in welcher Woche, Pausen sind erlaubt', weekdays, 7],
      ['Leicht', '🌸', 'Frühlingsbote', 'Ein Treffen im März, April oder Mai', on((d) => d.getMonth() >= 2 && d.getMonth() <= 4), 1],
      ['Leicht', '☀️', 'Sommerschwärmer', 'Ein Treffen im Juni, Juli oder August', on((d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍂', 'Laubfeger', 'Ein Treffen im September, Oktober oder November', on((d) => d.getMonth() >= 8 && d.getMonth() <= 10), 1],
      ['Leicht', '❄️', 'Winterharter', 'Ein Treffen im Dezember, Januar oder Februar', on((d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Schwer', '🗓️', 'Jahresrundläufer', 'In jedem der zwölf Monate ein Treffen, egal in welchem Jahr', months, 12],
      ['Schwer', '🎆', 'Silvesterrakete', 'Ein Treffen am 31. Dezember', on((d) => d.getMonth() === 11 && d.getDate() === 31), 1],
      ['Leicht', '🌙', 'Blaumacher', 'Ein Treffen an irgendeinem Montag', on((d) => d.getDay() === 1), 1],
      ['Leicht', '🔥', 'Dienstagsheld', 'Ein Treffen an irgendeinem Dienstag', on((d) => d.getDay() === 2), 1],
      ['Leicht', '🐪', 'Bergsteiger', 'Ein Treffen an irgendeinem Mittwoch', on((d) => d.getDay() === 3), 1],
      ['Leicht', '⚡', 'Frühstarter', 'Ein Treffen an irgendeinem Donnerstag', on((d) => d.getDay() === 4), 1],
      ['Leicht', '🕺', 'Freitagsfeierer', 'Ein Treffen an irgendeinem Freitag', on((d) => d.getDay() === 5), 1],
      ['Leicht', '💃', 'Samstagstänzer', 'Ein Treffen an irgendeinem Samstag', on((d) => d.getDay() === 6), 1],
      ['Mittel', '⏳', 'Wiederholungstäter', 'Treffen in zwei verschiedenen Kalenderjahren', years, 2],
      ['Schwer', '⌛', 'Veteran', 'Treffen in drei verschiedenen Kalenderjahren', years, 3],
      ['Leicht', '🌓', 'Quartalsfreund', 'Treffen in 3 verschiedenen Monaten', months, 3],
      ['Mittel', '🌗', 'Halbjahresheld', 'Treffen in 6 verschiedenen Monaten', months, 6],
      ['Schwer', '🌕', 'Dreivierteljahr', 'Treffen in 9 verschiedenen Monaten', months, 9],
      ['Leicht', '🔺', 'Dreitagewoche', 'Treffen an 3 verschiedenen Wochentagen', weekdays, 3],
      ['Mittel', '💼', 'Fünftagewoche', 'Treffen an 5 verschiedenen Wochentagen', weekdays, 5],
    ],
    'Unterwegs': [
      ['Leicht', '🚲', 'Ausflügler', 'Ein Eintrag mit Standort mindestens 5 km Luftlinie von zu Hause', farthest, 5],
      ['Mittel', '🚆', 'Tagesreisender', 'Ein Eintrag mit Standort mindestens 50 km Luftlinie von zu Hause', farthest, 50],
      ['Mittel', '🚗', 'Roadtripper', 'Ein Eintrag mit Standort mindestens 200 km Luftlinie von zu Hause', farthest, 200],
      ['Schwer', '🏝️', 'Fernreisender', 'Ein Eintrag mit Standort mindestens 1000 km Luftlinie von zu Hause', farthest, 1000],
      ['Leicht', '🚏', 'Tapetenwechsler', 'Einträge in zwei Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 2],
      ['Mittel', '⛺', 'Wandervogel', 'Einträge in fünf Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 5],
      ['Schwer', '🧳', 'Tourneestar', 'Einträge in zehn Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 10],
      ['Leicht', '🥾', 'Wanderschuh', 'Einträge in 3 Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 3],
      ['Mittel', '🛵', 'Rollerfahrer', 'Einträge in 7 Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 7],
      ['Leicht', '🛴', 'Vorortler', 'Ein Eintrag mit Standort mindestens 10 km Luftlinie von zu Hause', farthest, 10],
      ['Mittel', '🚌', 'Fernbusfahrer', 'Ein Eintrag mit Standort mindestens 100 km Luftlinie von zu Hause', farthest, 100],
      ['Schwer', '🛳️', 'Kapitän', 'Ein Eintrag mit Standort mindestens 500 km Luftlinie von zu Hause', farthest, 500],
    ],
    'Monate': [
      ['Leicht', '⛄', 'Januarheld', 'Ein Treffen im Januar', on((d) => d.getMonth() === 0), 1],
      ['Leicht', '🎭', 'Faschingsnarr', 'Ein Treffen im Februar', on((d) => d.getMonth() === 1), 1],
      ['Leicht', '🌷', 'Märzhase', 'Ein Treffen im März', on((d) => d.getMonth() === 2), 1],
      ['Leicht', '🐣', 'Aprilnarr', 'Ein Treffen im April', on((d) => d.getMonth() === 3), 1],
      ['Leicht', '🐝', 'Maibock', 'Ein Treffen im Mai', on((d) => d.getMonth() === 4), 1],
      ['Leicht', '🍓', 'Erdbeerpflücker', 'Ein Treffen im Juni', on((d) => d.getMonth() === 5), 1],
      ['Leicht', '🏖️', 'Hitzkopf', 'Ein Treffen im Juli', on((d) => d.getMonth() === 6), 1],
      ['Leicht', '🌻', 'Sonnenanbeter', 'Ein Treffen im August', on((d) => d.getMonth() === 7), 1],
      ['Leicht', '🌾', 'Erntehelfer', 'Ein Treffen im September', on((d) => d.getMonth() === 8), 1],
      ['Leicht', '🥨', 'Wiesngänger', 'Ein Treffen im Oktober', on((d) => d.getMonth() === 9), 1],
      ['Leicht', '🌫️', 'Nebelwanderer', 'Ein Treffen im November', on((d) => d.getMonth() === 10), 1],
      ['Leicht', '🎄', 'Wichtel', 'Ein Treffen im Dezember', on((d) => d.getMonth() === 11), 1],
    ],
    'Feiertage': [
      ['Mittel', '🥳', 'Neujahrsbegrüßer', 'Ein Treffen am 1. Januar', date(1, 1), 1],
      ['Mittel', '💘', 'Herzensbrecher', 'Ein Treffen am 14. Februar (Valentinstag)', date(2, 14), 1],
      ['Mittel', '🛒', 'Bollerwagenfahrer', 'Ein Treffen am Vatertag (Christi Himmelfahrt)', on((d) => isAscensionDay(d)), 1],
      ['Mittel', '📜', 'Braumeister', 'Ein Treffen am Tag des Bieres (23. April)', date(4, 23), 1],
      ['Mittel', '🧹', 'Maitänzer', 'Ein Treffen am 30. April', date(4, 30), 1],
      ['Mittel', '🥐', 'Kaffeefeierer', 'Ein Treffen am Tag des Kaffees (1. Oktober)', date(10, 1), 1],
      ['Mittel', '🇪🇺', 'Einheitsstifter', 'Ein Treffen am 3. Oktober', date(10, 3), 1],
      ['Mittel', '🎃', 'Gruselgast', 'Ein Treffen am 31. Oktober (Halloween)', date(10, 31), 1],
      ['Mittel', '🤡', 'Jeck', 'Ein Treffen am 11.11.', date(11, 11), 1],
      ['Mittel', '🎅', 'Nikolaus', 'Ein Treffen am 6. Dezember (Nikolaus)', date(12, 6), 1],
      ['Mittel', '🎁', 'Christkind', 'Ein Treffen am 24. Dezember (Heiligabend)', date(12, 24), 1],
      ['Mittel', '🐈‍⬛', 'Glückspilz', 'Ein Treffen an einem Freitag, dem 13.', on((d) => d.getDay() === 5 && d.getDate() === 13), 1],
    ],
    'Profil': [
      ['Leicht', '🖼️', 'Gesichtszeiger', 'Ein eigenes Profilbild eingestellt', filled[0], 1],
      ['Leicht', '📏', 'Maßnehmer', 'Deine Körperdaten ausgefüllt', filled[1], 1],
      ['Leicht', '🏗️', 'Häuslebauer', 'Dein Zuhause festgelegt', filled[2], 1],
      ['Leicht', '🚩', 'Ortsstifter', 'Einen eigenen Ort unter „Meine Orte“ angelegt', filled[3], 1],
      ['Leicht', '🧷', 'Kontaktknüpfer', 'Den ersten Freund hinzugefügt', filled[4], 1],
      ['Mittel', '🪪', 'Musterschüler', 'Alles ausgefüllt: Bild, Körperdaten, Zuhause, eigener Ort und ein Freund', filled.reduce((a, b) => a + b), 5],
      ['Leicht', '🏷️', 'Ortssammler', '3 eigene Orte unter „Meine Orte“ angelegt', facts?.spots ?? 0, 3],
      ['Mittel', '🗾', 'Reviermarkierer', '5 eigene Orte unter „Meine Orte“ angelegt', facts?.spots ?? 0, 5],
      ['Leicht', '📒', 'Telefonliste', '3 Freunde in deiner Liste', facts?.friends ?? 0, 3],
      ['Mittel', '📮', 'Brieffreund', '10 Freunde in deiner Liste', facts?.friends ?? 0, 10],
    ],
    'Tadel': [
      ['Leicht', '👆', 'Ermahner', '1-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 1],
      ['Mittel', '🧐', 'Oberlehrer', '10-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 10],
      ['Schwer', '👮', 'Sittenwächter', '50-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 50],
      ['Leicht', '🙈', 'Vergesser', '1-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 1],
      ['Mittel', '🐌', 'Trödler', '10-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 10],
      ['Schwer', '🦥', 'Dauerschläfer', '50-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 50],
      ['Leicht', '☝️', 'Zeigefinger', '5-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 5],
      ['Mittel', '🎓', 'Lehrmeister', '25-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 25],
      ['Leicht', '😴', 'Schlafmütze', '5-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 5],
      ['Mittel', '🐢', 'Schildkröte', '25-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 25],
    ],
    'Besonderes': [
      ['Mittel', '🫗', 'Wasserträger', 'An 10 Tagen neben einem anderen Getränk auch Wasser eingetragen', watered, 10],
      ['Mittel', '🚘', 'Fahrer', 'An 5 Tagen bei Treffen nur Alkoholfreies gehabt (Kaffee zählt nicht)', sober, 5],
      ['Mittel', '🛂', 'Landstreicher', 'Einträge in fünf Gegenden, die etwa 50 km auseinander liegen', regions, 5],
      ['Schwer', '🎂', 'Jubilar', 'Seit einem Jahr dabei: 365 Tage nach deinem ersten Eintrag', age, 365],
      ['Mittel', '🤗', 'Türsteher', '10-mal „Dein Bier wartet“ gesagt (je Freund zählt einmal am Tag)', facts?.hosted ?? 0, 10],
      ['Schwer', '🧩', 'Stammrunde', 'Vier Wochen hintereinander denselben Freund getroffen', round, 4],
      ['Leicht', '🐤', 'Eingewöhnt', 'Seit 30 Tagen dabei', age, 30],
      ['Mittel', '🌲', 'Angewachsen', 'Seit 90 Tagen dabei', age, 90],
      ['Mittel', '🏵️', 'Alter Hase', 'Seit 180 Tagen dabei', age, 180],
      ['Leicht', '🚿', 'Erfrischt', 'An einem Tag neben einem anderen Getränk auch Wasser eingetragen', watered, 1],
      ['Leicht', '🫙', 'Wasserflasche', 'An 3 Tagen neben einem anderen Getränk auch Wasser eingetragen', watered, 3],
      ['Leicht', '🚦', 'Grüne Welle', 'Ein Treffen, bei dem du nur Alkoholfreies hattest (Kaffee zählt nicht)', sober, 1],
      ['Schwer', '🛞', 'Chauffeur', 'An 15 Tagen bei Treffen nur Alkoholfreies gehabt (Kaffee zählt nicht)', sober, 15],
      ['Leicht', '🔂', 'Doppelpack', 'Zwei Wochen hintereinander denselben Freund getroffen', round, 2],
      ['Schwer', '🔁', 'Dauerbrenner', 'Acht Wochen hintereinander denselben Freund getroffen', round, 8],
      ['Leicht', '🚉', 'Umsteiger', 'Einträge in 2 Gegenden, die etwa 50 km auseinander liegen', regions, 2],
      ['Leicht', '🫱', 'Herein!', 'Einmal „Dein Bier wartet“ gesagt', facts?.hosted ?? 0, 1],
      ['Schwer', '🎫', 'Einlasschef', '25-mal „Dein Bier wartet“ gesagt (je Freund zählt einmal am Tag)', facts?.hosted ?? 0, 25],
      ['Schwer', '🎟️', 'Volles Haus', '50-mal „Dein Bier wartet“ gesagt (je Freund zählt einmal am Tag)', facts?.hosted ?? 0, 50],
    ],
    'Pausen': [
      ['Leicht', '🌬️', 'Durchatmer', 'Eine Pause von mindestens 3 Tagen ohne Eintrag', pause, 3],
      ['Leicht', '🧘', 'Wochenpausierer', 'Eine Pause von mindestens 7 Tagen ohne Eintrag', pause, 7],
      ['Mittel', '🫀', 'Leberschoner', 'Eine Pause von mindestens 14 Tagen ohne Eintrag', pause, 14],
      ['Mittel', '🌵', 'Trockenleger', 'Eine Pause von mindestens 30 Tagen ohne Eintrag', pause, 30],
      ['Schwer', '🪷', 'Klostergänger', 'Eine Pause von mindestens 60 Tagen ohne Eintrag', pause, 60],
      ['Schwer', '🏕️', 'Aussteiger', 'Eine Pause von mindestens 100 Tagen ohne Eintrag', pause, 100],
      ['Schwer', '🪨', 'Standhafter', 'Eine Pause von mindestens 180 Tagen ohne Eintrag', pause, 180],
      ['Leicht', '🍃', 'Frischluft', 'Eine Pause von mindestens 5 Tagen ohne Eintrag', pause, 5],
      ['Mittel', '🌿', 'Kräutergarten', 'Eine Pause von mindestens 21 Tagen ohne Eintrag', pause, 21],
      ['Mittel', '🏜️', 'Wüstenwanderer', 'Eine Pause von mindestens 45 Tagen ohne Eintrag', pause, 45],
      ['Schwer', '🧗‍♀️', 'Gipfelstürmer', 'Eine Pause von mindestens 90 Tagen ohne Eintrag', pause, 90],
    ],
    'Tageszeit': [
      ['Leicht', '🥪', 'Mittagspäusler', 'Ein Treffen zwischen 11 und 14 Uhr', on((d) => d.getHours() >= 11 && d.getHours() < 14), 1],
      ['Leicht', '🌆', 'Feierabendheld', 'Ein Treffen zwischen 17 und 19 Uhr an einem Werktag', on((d) => d.getDay() % 6 !== 0 && d.getHours() >= 17 && d.getHours() < 19), 1],
      ['Leicht', '🌅', 'Frühaufsteher', 'Einmal „Kaffee“ zwischen 5 und 10 Uhr eingetragen', log.filter((e) => e.drink === 'Kaffee' && new Date(e.at).getHours() >= 5 && new Date(e.at).getHours() < 10).length, 1],
    ],
  };

  const all = Object.entries(categories).flatMap(([category, rows]) =>
    rows.map(([level, icon, title, goal, have, need]) => ({ icon, title: t(title), goal: t(goal), have: Math.min(have, need), need, level: t(level), category: t(MERGED[category] ?? category), series: seriesOf(category, goal), rarity: BASE[level], color: '', raw: level })));
  // Within a series each level of the same difficulty is one step rarer than the one before.
  const seen = new Map<string, number>();
  for (const b of [...all].sort((x, y) => x.need - y.need)) {
    const k = `${b.series}|${b.raw}`;
    const rank = seen.get(k) ?? 0;
    seen.set(k, rank + 1);
    b.rarity = Math.min(BASE[b.raw] + rank, TOP[b.raw]);
    b.color = COLORS[b.rarity];
  }
  return all.map(({ raw: _raw, ...b }) => b);
}

const known = badges([]);
/** One badge of every colour, the rarest last. */
export const colorSamples = () => [...new Map(badges([]).map((b) => [b.rarity, b])).values()].sort((a, b) => a.rarity - b.rarity);
/** Only these may appear next to a name, whatever a friend's app sends. */
export const BADGE_ICONS = new Set(known.map((b) => b.icon));
export const MAX_WORN = 1;
/** The worn badge with its name, e.g. "🤝 Angestoßen". */
export const wornLabel = (icons?: string[]) => {
  const badge = icons?.[0] ? badges([]).find((b) => b.icon === icons[0]) : undefined;
  return badge ? `${badge.icon} ${badge.title}` : '';
};
/** The colour of the worn badge, so that others see how rare it is. */
export const wornColor = (icons?: string[]) => (icons?.[0] ? known.find((b) => b.icon === icons[0])?.color : undefined);
/** A worn badge that is not white also dresses up the whole card of its wearer. */
export const wornEffect = (icons?: string[]) => {
  const badge = icons?.[0] ? known.find((b) => b.icon === icons[0]) : undefined;
  return badge && badge.rarity >= 1 ? { rarity: badge.rarity, color: badge.color } : undefined;
};

