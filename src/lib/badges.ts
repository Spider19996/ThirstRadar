// SPDX-License-Identifier: GPL-3.0-or-later
// Badges reward company and variety. None of them counts how much somebody drinks: a day counts once. The streaks are the one exception
// to not rewarding how often.
import { t } from './i18n.ts';
import type { LogEntry, Position } from '../data/types';
import { meters } from './geo.ts';
import { BASE_DRINKS, familyOf } from './drinks.ts';

export type Level = 'Leicht' | 'Mittel' | 'Schwer';
export type Badge = { icon: string; title: string; goal: string; have: number; need: number; level: string; category: string; series: string; rarity: number; color: string; /** Badges of one kind that share a card. */ group?: string; /** Whether a meetup at that time counts for it. */ opens?: (d: Date) => boolean };

/** Like in games: white is easy, orange is very hard. */
export const COLORS = ['#d9d9d9', '#eab308', '#3fb950', '#3b82f6', '#ef4444', '#a855f7', '#f97316'];
const BASE: Record<string, number> = { Leicht: 0, Mittel: 2, Schwer: 4 };
const TOP: Record<string, number> = { Leicht: 1, Mittel: 3, Schwer: 6 };

const WORDS = /\b(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)(mal)?\b/gi;
/** Small groups are shown together, so that no menu looks empty. */
const MERGED: Record<string, string> = {
  'Gemeinsam': 'Freunde', 'Tadel': 'Freunde',
  'Gastgeber und Gast': 'Gastgeber und Zuhause', 'Zuhause': 'Gastgeber und Zuhause',
  'Orte': 'Orte und Unterwegs', 'Unterwegs': 'Orte und Unterwegs',
  'Pausen': 'Zeiten und Pausen', 'Tageszeit': 'Zeiten und Pausen', 'Serien': 'Zeiten und Pausen',
};

/** What a category is called on screen: short, and plural where it can be. */
const NAMES: Record<string, string> = {
  'Gastgeber und Zuhause': 'Gastgeber',
  'Orte und Unterwegs': 'Orte',
  'Runden und Wiedersehen': 'Treffen',
  'Vielfalt': 'Sorten',
  'Bier': 'Biere',
  'Wein und Sekt': 'Weine',
  'Cocktails und Longdrinks': 'Cocktails',
  'Schnaps und Likör': 'Schnäpse',
  'Alkoholfrei und Kaffee': 'Alkoholfreies',
  'Trinkanlässe': 'Anlässe',
  'Getränk und Ort': 'Schauplätze',
  'Sortentreue': 'Serien',
  'Mischung': 'Kombis',
  'Zeiten und Pausen': 'Pausen',
  'Stundenplan': 'Uhrzeiten',
  'Sommer und Winter': 'Jahreszeiten',
  'Besonderes': 'Extras',
};

/** First and last levels that are worded differently, with the wording of the series they belong to. */
const WORDED: Record<string, string> = {
  'An 1 Tag Bescheid gesagt, Freunde kamen': 'An # Tagen Bescheid gesagt, Freunde kamen',
  'An 1 Tag zu anderen dazugekommen': 'An # Tagen zu anderen dazugekommen',
  'An 1 Wochenende Samstag und Sonntag Freunde getroffen': 'An # Wochenenden Samstag und Sonntag Freunde getroffen',
  'Den ersten Freund hinzugefügt': '# Freunde in deiner Liste',
  'Einen eigenen Ort unter „Meine Orte“ angelegt': '# eigene Orte unter „Meine Orte“ angelegt',
  'Treffen bei dir zu Hause': 'An # Tagen Freunde bei dir zu Hause getroffen',
  'An einem Tag „Kaffee“ eingetragen': 'An # Tagen Kaffee',
  'An 1 Tag Alkoholfreies (ohne Kaffee)': 'An # Tagen Alkoholfreies (ohne Kaffee)',
  'An einem Tag auch Wasser getrunken': 'An # Tagen auch Wasser getrunken',
  'Treffen nur mit Alkoholfreiem (ohne Kaffee)': 'An # Tagen Treffen nur mit Alkoholfreiem (ohne Kaffee)',
  'Einmal „Dein Bier wartet“ gesagt': '# „Dein Bier wartet“ gesagt (je Freund einmal am Tag)',
  'Seit einem Jahr dabei: 365 Tage nach deinem ersten Eintrag': 'Seit # Tagen dabei',
  'Treffen an jedem Wochentag': 'Treffen an # verschiedenen Wochentagen',
  'Treffen in jedem der zwölf Monate': 'Treffen in # verschiedenen Monaten',
};

/** Goals that differ only in the number are levels of one series. */
const seriesOf = (category: string, goal: string, need: number) => {
  // "A meetup with Pils" is the first step towards "Pils on 5 days".
  const first = goal.match(/^Treffen (?!nur )mit (?!.*Freunden)(?!.* an \d)(.+?)( \(ohne Kaffee\))?$/);
  const text = WORDED[goal] ?? (first ? `Treffen mit ${first[1]} an # Tagen${first[2] ?? ''}` : goal);
  return `${category}|${text.replace(new RegExp(`\\b${need}(?![\\d:.+]| km oder mehr)(-mal)?`, 'g'), '#').replace(WORDS, '#').replace(/fünfmal|zehnmal/g, '#mal')}`;
};

/** Which badges do the same thing at another time or with another drink. */
const groupOf = (category: string, goal: string) => {
  if (category === 'Monate' || category === 'Feiertage' || category === 'Sommer und Winter') return category;
  if (category === 'Stundenplan' && /^Treffen zwischen \d+ und \d+ Uhr$/.test(goal)) return 'hours';
  if (category === 'Kalender' && goal.includes('an irgendeinem ')) return 'weekdays';
  if (category === 'Kalender' && /^Treffen im \S+, \S+ oder /.test(goal)) return 'seasons';
  if (category === 'Getränk und Ort' && goal.endsWith(' bei dir zu Hause')) return 'home';
  if (category === 'Getränk und Ort' && goal.endsWith(' 100 km von zu Hause')) return 'far';
  // No long rows of single cards: what belongs together shares one.
  if (category === 'Mischung' && goal.endsWith(' am selben Tag')) return 'sameday';
  if (category === 'Mischung' && goal.endsWith(' innerhalb von sieben Tagen')) return 'week';
  if (/^Treffen-Eintrag um (Punkt |1:11)/.test(goal)) return 'clock';
  if (/^An einem Tag \S+, dann /.test(goal)) return 'sandwich';
  if (/^Treffen an (einem (Freitag, dem 13\., mit|Sonntag vor|Montag nach)|29\. Februar|31\. Dezember)/.test(goal) && category === 'Kurioses') return 'odd';
  if (/getadelt worden \(/.test(goal) && / (als|fürs|für) /.test(goal)) return 'blamed';
  if (goal.startsWith('Jeden der sieben Tadelgründe')) return 'allreasons';
  if (category === 'Trinkanlässe') return 'occasions';
  if (category === 'Stundenplan' && !/verschiedenen Stunden/.test(goal)) return 'moments';
  if (category === 'Zeiten und Pausen' && /Uhr/.test(goal)) return 'daytimes';
  return undefined;
};

/** The next hour from `now` on at which it can be got; without a time of its own, at once. */
function nextChance(opens: Badge['opens'], now: number) {
  if (!opens) return now;
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  // Friday the 13th in a given month and 29 February can be years away.
  for (let h = 0; h < 24 * 366 * 8; h++, d.setTime(d.getTime() + 3_600_000)) if (opens(d)) return d.getTime();
  return Infinity;
}
/** The one a shared card shows: of those still missing, or else of all, the one that can be got soonest. */
export function nextOf<B extends Badge>(members: B[], now = Date.now()): B {
  const missing = members.filter((b) => b.have < b.need);
  return (missing.length ? missing : members).map((b) => ({ b, at: nextChance(b.opens, now) })).reduce((a, b) => (b.at < a.at ? b : a)).b;
}

const WITH_ALCOHOL = new Set(BASE_DRINKS.filter((d) => d.abv > 0).map((d) => d.name));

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

/** Days from Easter Sunday of that year (Gauss' algorithm). */
function fromEaster(d: Date) {
  const y = d.getFullYear();
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const j = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * (b % 4) + 2 * j - h - k) % 7;
  const mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = new Date(y, Math.floor((h + l - 7 * mm + 114) / 31) - 1, ((h + l - 7 * mm + 114) % 31) + 1);
  return Math.round((Date.UTC(y, d.getMonth(), d.getDate()) - Date.UTC(y, easter.getMonth(), easter.getDate())) / 86_400_000);
}
/** Christi Himmelfahrt is 39 days after Easter Sunday. */
const isAscensionDay = (d: Date) => fromEaster(d) === 39;
/** Which Advent Sunday this is, 0 for any other day. */
const advent = (d: Date) => {
  const fourth = new Date(d.getFullYear(), 11, 24);
  fourth.setDate(24 - fourth.getDay());
  const weeks = Math.round((fourth.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / (7 * 86_400_000));
  return d.getDay() === 0 && weeks >= 0 && weeks < 4 ? 4 - weeks : 0;
};

/** `level`, icon, title, goal, how far you are, how far to go. */
type Row = [Level, string, string, string, number | Timed, number];
/** A count that only certain times add to. */
type Timed = { have: number; opens: (d: Date) => boolean };

/** What is filled in; badges for it only count when this is given. */
export type Facts = { picture: boolean; body: boolean; home: boolean; spots: number; friends: number; wears?: boolean; scoldsGiven?: number; scoldsGot?: number; whyGot?: Record<string, number>; reasonsGiven?: number; hosted?: number; zimmermann?: number; /** Your own drinks that have alcohol, by name. */ strong?: string[]; /** Reached with entries that the log no longer has. */ kept?: string[] };

export function badges(log: LogEntry[], home?: Position | null, facts?: Facts, now = Date.now()): Badge[] {
  const filled = facts ? [facts.picture, facts.body, facts.home, facts.spots > 0, facts.friends > 0].map(Number) : [0, 0, 0, 0, 0];
  // The log can be thousands of entries long: everything here goes through it once, never once for each entry.
  const sorted = [...log].sort((a, b) => a.at - b.at);
  // Nothing is counted per drink: a meeting counts once a day, whoever and however much.
  const names = new Map(log.map((e) => [e.at, new Date(e.at).toDateString()]));
  const day = (e: LogEntry) => names.get(e.at)!;
  const atPlace = (e: LogEntry) => key(e.place ?? '');
  const once = (list: LogEntry[], by: (e: LogEntry) => string) => [...new Map(list.map((e) => [by(e), e])).values()];
  const days = new Map<string, LogEntry & { drinks: string[] }>();
  for (const e of sorted.filter((e) => e.with.length)) {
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
  const on = (opens: (d: Date) => boolean): Timed => ({ have: dates.filter(opens).length, opens });
  const date = (month: number, day: number) => on((d) => d.getMonth() === month - 1 && d.getDate() === day);
  const years = distinct(dates.map((d) => d.getFullYear()));
  const having = (drink: string) => met.filter((e) => e.drinks.some((d) => d === drink || (drink !== 'Radler' && d !== 'Kaffee' && familyOf(d) === drink))).length;
  const during = (drinks: string[], opens: (d: Date) => boolean): Timed => ({ have: met.filter((e) => e.drinks.some((d) => drinks.includes(familyOf(d)) || drinks.includes(d)) && opens(new Date(e.at))).length, opens });
  const alcoholic = met.flatMap((e) => e.drinks).filter((name) => WITH_ALCOHOL.has(name));
  const spirits = distinct(alcoholic);
  const families = distinct(alcoholic.map(familyOf));
  const strong = (name: string) => WITH_ALCOHOL.has(name) || !!facts?.strong?.includes(name);
  // The most days in a row with alcohol, by the date the log shows. What was drunk before six in the morning may count
  // for the evening before instead, whichever makes the longer row, but never for both. Two halves a day: until six, and after.
  const halves = [...new Set(log.filter((e) => strong(e.drink)).map((e) => {
    const d = new Date(e.at);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 43_200_000 + Number(d.getHours() >= 6);
  }))].sort((a, b) => a - b);
  /** The longest row that ends on each day. */
  const rows = new Map<number, number>();
  for (const half of halves) {
    const date = Math.floor(half / 2);
    // Its own date first, so that the evening before does not already hold it.
    for (const at of half % 2 ? [date] : [date, date - 1]) rows.set(at, Math.max(rows.get(at) ?? 1, (rows.get(at - 1) ?? 0) + 1));
  }
  const streak = Math.max(0, ...rows.values());
  const week = (at: number) => Math.floor((at / 86_400_000 + 3) / 7);
  const is = (drink: string, name: string) => drink === name || familyOf(drink) === name;
  const has = (e: { drinks: string[] }, name: string) => e.drinks.some((d) => is(d, name));
  const together = log.filter((e) => e.with.length);
  /** Meetup entries at such a time, with such a drink if one is named. */
  const when = (opens: (d: Date) => boolean, drink?: string): Timed => ({ have: together.filter((e) => (!drink || is(e.drink, drink)) && opens(new Date(e.at))).length, opens });
  const hourKinds = distinct(together.map((e) => new Date(e.at).getHours()));
  const inARow = (name: string) => met.reduce(([best, run], e) => (has(e, name) ? [Math.max(best, run + 1), run + 1] : [best, 0]), [0, 0])[0];
  const both = (a: string, b: string) => met.filter((e) => has(e, a) && has(e, b)).length;
  const strongDays = new Set(log.filter((e) => strong(e.drink)).map(day));
  const hairOfTheDog = log.filter((e) => {
    const d = new Date(e.at);
    return d.getHours() >= 5 && d.getHours() < 12 && strong(e.drink) && strongDays.has(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).toDateString());
  }).length;
  /** Whether each of them was had once within seven days, seen from the last one: when was each had before? */
  const within7 = (drinks: string[]) => {
    const last = drinks.map(() => -Infinity);
    return Number(sorted.some((e) => {
      drinks.forEach((name, i) => { if (is(e.drink, name)) last[i] = e.at; });
      return e.at - Math.min(...last) < 7 * 86_400_000;
    }));
  };
  const placesWith = (name: string) => distinct(log.filter((e) => is(e.drink, name)).map((e) => e.place));
  const atHomeWith = (name: string) => atHome.filter((e) => is(e.drink, name)).length;
  const farWith = (name: string) => (home ? log.filter((e) => is(e.drink, name) && e.position && meters(home, e.position) >= 100_000).length : 0);
  const first = distinct(together.filter((e) => e.mine).map(day));
  const late = distinct(together.filter((e) => !e.mine && e.with.length >= 2).map(day));
  const seenLast = new Map<string, number>();
  let reunion = 0;
  for (const e of met)
    for (const id of e.with) {
      const last = seenLast.get(id);
      if (last !== undefined) reunion = Math.max(reunion, Math.floor((e.at - last) / 86_400_000));
      seenLast.set(id, e.at);
    }
  /** The meetups of each calendar week or month. */
  const grouped = (by: (e: LogEntry) => string | number) => {
    const groups = new Map<string | number, typeof met>();
    for (const e of met) groups.set(by(e), [...(groups.get(by(e)) ?? []), e]);
    return [...groups.values()];
  };
  const weeks = grouped((e) => week(e.at));
  const monthly = grouped((e) => `${new Date(e.at).getFullYear()}-${new Date(e.at).getMonth()}`);
  const weekends = weeks.filter((w) => [6, 0].every((d) => w.some((e) => new Date(e.at).getDay() === d))).length;
  const bestWeek = Math.max(0, ...weeks.map((w) => w.length));
  const bestMonth = Math.max(0, ...monthly.map((m) => m.length));
  const monthPeople = Math.max(0, ...monthly.map((m) => distinct(m.flatMap((e) => e.with))));
  /** One day, `outer`, then `inner`, then `outer` again. */
  const between = (outer: string, inner: string) => {
    const step = new Map<string, number>();
    for (const e of sorted) {
      const done = step.get(day(e)) ?? 0;
      if (done < 3 && is(e.drink, done === 1 ? inner : outer)) step.set(day(e), done + 1);
    }
    return [...step.values()].filter((n) => n === 3).length;
  };
  const sandwich = between('Bier', 'Wasser');
  const juiceSandwich = between('Wein', 'Saft');
  const guests = distinct(atHome.flatMap((e) => e.with));
  const farthest = home ? Math.floor(Math.max(0, ...log.map((e) => (e.position ? meters(home, e.position) : 0))) / 1000) : 0;
  // Cells of about ten kilometres.
  const areas = distinct(log.map((e) => e.position && `${Math.round(e.position.lat * 10)},${Math.round(e.position.lng * 10)}`));

  // Days with water next to something else, meetings you stayed sober at, and how long you are here.
  const others = new Set(log.filter((e) => e.drink !== 'Wasser').map(day));
  const watered = distinct(log.filter((e) => e.drink === 'Wasser' && others.has(day(e))).map(day));
  const sober = met.filter((e) => e.drinks.every((d) => familyOf(d) === 'Alkoholfrei' && d !== 'Kaffee')).length;
  // Cells of about fifty kilometres.
  const regions = distinct(log.map((e) => e.position && `${Math.round(e.position.lat * 2)},${Math.round(e.position.lng * 2)}`));
  const age = log.length ? Math.floor((Math.max(now, ...log.map((e) => e.at)) - Math.min(...log.map((e) => e.at))) / 86_400_000) : 0;
  // The most weeks in a row with the same friend.
  const round = Math.max(0, ...[...new Set(friends)].map((id) => {
    const weeks = [...new Set(met.filter((e) => e.with.includes(id)).map((e) => week(e.at)))].sort((a, b) => a - b);
    let best = 0, run = 0;
    weeks.forEach((w, i) => (best = Math.max(best, (run = i && w === weeks[i - 1] + 1 ? run + 1 : 1))));
    return best;
  }));

  // The longest stretch without an entry, including the one that is running now.
  const stamps = sorted.map((e) => e.at);
  const pause = Math.floor(Math.max(0, ...stamps.slice(1).map((s, i) => s - stamps[i]), stamps.length ? now - stamps[stamps.length - 1] : 0) / 86_400_000);

  const categories: Record<string, Row[]> = {
    'Erste Schritte': [
      ['Leicht', '👣', 'Anfänger', 'Dein erster Eintrag', log.length, 1],
      ['Leicht', '🤝', 'Anstoßer', 'Treffen mit einem Freund', met.length, 1],
      ['Leicht', '🚪', 'Partygast', 'Einmal bei einem Freund dazugekommen', guest, 1],
      ['Leicht', '🛎️', 'Türöffner', 'Ein Freund kam zu dir nach Hause', host, 1],
      ['Leicht', '📍', 'Ortsmelder', 'Eintrag mit Ortsname', places, 1],
    ],
    'Gemeinsam': [
      ['Mittel', '🎉', 'Geselliger', 'An 10 Tagen Freunde getroffen', met.length, 10],
      ['Mittel', '🎊', 'Feierfreund', 'An 25 Tagen Freunde getroffen', met.length, 25],
      ['Schwer', '🏛️', 'Urgestein', 'An 50 Tagen Freunde getroffen', met.length, 50],
      ['Schwer', '🗿', 'Legende', 'An 100 Tagen Freunde getroffen', met.length, 100],
      ['Leicht', '🎲', 'Trio-Spieler', 'Treffen mit zwei Freunden gleichzeitig', biggest, 2],
      ['Mittel', '🎪', 'Hausfüller', 'Treffen mit fünf Freunden gleichzeitig', biggest, 5],
      ['Leicht', '🖐️', 'Warmläufer', 'An 5 Tagen Freunde getroffen', met.length, 5],
      ['Schwer', '🪐', 'Unsterblicher', 'An 200 Tagen Freunde getroffen', met.length, 200],
      ['Leicht', '🍀', 'Vierte-Rad-Holer', 'Treffen mit drei Freunden gleichzeitig', biggest, 3],
      ['Schwer', '🎡', 'Veranstalter', 'Treffen mit acht Freunden gleichzeitig', biggest, 8],
      ['Schwer', '🏟️', 'Stadionfüller', 'Treffen mit zehn Freunden gleichzeitig', biggest, 10],
      ['Mittel', '🎈', 'Ballonfahrer', 'An 15 Tagen Freunde getroffen', met.length, 15],
      ['Mittel', '🎺', 'Fanfarenbläser', 'An 35 Tagen Freunde getroffen', met.length, 35],
      ['Schwer', '🎖️', 'Ehrengast', 'An 75 Tagen Freunde getroffen', met.length, 75],
      ['Schwer', '🏺', 'Antiquar', 'An 150 Tagen Freunde getroffen', met.length, 150],
      ['Mittel', '🀄', 'Skatbruder', 'Treffen mit vier Freunden gleichzeitig', biggest, 4],
      ['Mittel', '🎳', 'Kegelbruder', 'Treffen mit sechs Freunden gleichzeitig', biggest, 6],
      ['Schwer', '🧙', 'Schneewittchen', 'Treffen mit sieben Freunden gleichzeitig', biggest, 7],
      ['Schwer', '🥁', 'Tambourmajor', 'Treffen mit neun Freunden gleichzeitig', biggest, 9],
    ],
    'Freunde': [
      ['Leicht', '👯', 'Kennenlerner', '2 verschiedene Freunde getroffen', people, 2],
      ['Mittel', '👥', 'Rundenschmeißer', '5 verschiedene Freunde getroffen', people, 5],
      ['Mittel', '🧲', 'Magnet', '10 verschiedene Freunde getroffen', people, 10],
      ['Schwer', '🌐', 'Netzwerker', '15 verschiedene Freunde getroffen', people, 15],
      ['Mittel', '🍻', 'Stammtischler', 'An 5 Tagen denselben Freund getroffen', most(friends), 5],
      ['Schwer', '💞', 'Unzertrennlicher', 'An 25 Tagen denselben Freund getroffen', most(friends), 25],
      ['Leicht', '🌱', 'Gespannführer', '3 verschiedene Freunde getroffen', people, 3],
      ['Schwer', '🕸️', 'Strippenzieher', '20 verschiedene Freunde getroffen', people, 20],
      ['Schwer', '🌍', 'Stadtbekannter', '30 verschiedene Freunde getroffen', people, 30],
      ['Mittel', '🤜', 'Bester Kumpel', 'An 10 Tagen denselben Freund getroffen', most(friends), 10],
      ['Schwer', '💍', 'Ehepartner', 'An 50 Tagen denselben Freund getroffen', most(friends), 50],
      ['Mittel', '🔱', 'Kleeblattpfleger', 'Drei Freunde je fünf Tage getroffen', atLeast(friends, 5), 3],
      ['Schwer', '🖖', 'Cliquenchef', 'Fünf Freunde je zehn Tage getroffen', atLeast(friends, 10), 5],
      ['Schwer', '🤴', 'Hofstaatführer', 'Zehn Freunde je zehn Tage getroffen', atLeast(friends, 10), 10],
      ['Mittel', '🐝‍⬛', 'Schwarmführer', '7 verschiedene Freunde getroffen', people, 7],
      ['Schwer', '📇', 'Adressbuchführer', '25 verschiedene Freunde getroffen', people, 25],
      ['Mittel', '🔗', 'Kettenschmied', 'An 15 Tagen denselben Freund getroffen', most(friends), 15],
      ['Schwer', '🪢', 'Seebär-Knoter', 'An 35 Tagen denselben Freund getroffen', most(friends), 35],
    ],
    'Gastgeber und Gast': [
      ['Mittel', '📣', 'Gastgeber', 'An 5 Tagen Besuch zu Hause', host, 5],
      ['Schwer', '👑', 'Lokalpromi', 'An 25 Tagen Besuch zu Hause', host, 25],
      ['Mittel', '🏃', 'Mitkommer', 'An 5 Tagen bei Freunden dazugekommen', guest, 5],
      ['Schwer', '🚀', 'Dauergast', 'An 25 Tagen bei Freunden dazugekommen', guest, 25],
      ['Mittel', '📯', 'Einlader', 'An 10 Tagen Besuch zu Hause', host, 10],
      ['Schwer', '🏰', 'Stadtherbergsvater', 'An 50 Tagen Besuch zu Hause', host, 50],
      ['Mittel', '👟', 'Spontaner', 'An 10 Tagen bei Freunden dazugekommen', guest, 10],
      ['Schwer', '🛸', 'Hansdampf', 'An 50 Tagen bei Freunden dazugekommen', guest, 50],
      ['Mittel', '⚖️', 'Ausgleicher', 'An 5 Tagen Besuch bekommen und an 5 Tagen selbst dazugekommen', Math.min(host, guest), 5],
      ['Schwer', '☯️', 'Diplomat', 'An 20 Tagen Besuch bekommen und an 20 Tagen selbst dazugekommen', Math.min(host, guest), 20],
      ['Schwer', '🕉️', 'Weltenlenker', 'An 50 Tagen Besuch bekommen und an 50 Tagen selbst dazugekommen', Math.min(host, guest), 50],
      ['Mittel', '🍽️', 'Stubenherr', 'An 15 Tagen Besuch zu Hause', host, 15],
      ['Schwer', '🛖', 'Hüttenwirt', 'An 35 Tagen Besuch zu Hause', host, 35],
      ['Mittel', '🧦', 'Sockengast', 'An 15 Tagen bei Freunden dazugekommen', guest, 15],
      ['Schwer', '🪩', 'Partyschreck', 'An 35 Tagen bei Freunden dazugekommen', guest, 35],
    ],
    'Orte': [
      ['Leicht', '🧭', 'Neugieriger', 'Einträge an 3 Orten', places, 3],
      ['Mittel', '🗺️', 'Entdecker', 'Einträge an 5 Orten', places, 5],
      ['Mittel', '🎒', 'Herumtreiber', 'Einträge an 10 Orten', places, 10],
      ['Schwer', '✈️', 'Weltenbummler', 'Einträge an 25 Orten', places, 25],
      ['Mittel', '🪑', 'Stammgast', '5 Tage am selben Ort', regular, 5],
      ['Schwer', '🛋️', 'Inventarstück', '20 Tage am selben Ort', regular, 20],
      ['Mittel', '🔭', 'Kundschafter', 'Einträge an 15 Orten', places, 15],
      ['Schwer', '🧗', 'Pionier', 'Einträge an 50 Orten', places, 50],
      ['Schwer', '🛰️', 'Kartograf', 'Einträge an 100 Orten', places, 100],
      ['Mittel', '🔑', 'Zweitschlüsselbesitzer', '10 Tage am selben Ort', regular, 10],
      ['Schwer', '🗝️', 'Stuhlbesitzer', '50 Tage am selben Ort', regular, 50],
      ['Mittel', '💒', 'Ortsliebhaber', 'Drei Orte je drei Tage besucht', atLeast(visits.map((e) => e.place), 3), 3],
      ['Schwer', '🏘️', 'Ortskundiger', 'Zehn Orte je drei Tage besucht', atLeast(visits.map((e) => e.place), 3), 10],
      ['Schwer', '🏙️', 'Stadtplaner', '20 Orte je drei Tage besucht', atLeast(visits.map((e) => e.place), 3), 20],
      ['Leicht', '🐾', 'Spurensucher', 'Einträge an 7 Orten', places, 7],
      ['Mittel', '🚵', 'Geländegänger', 'Einträge an 20 Orten', places, 20],
      ['Schwer', '🦅', 'Adlerauge', 'Einträge an 35 Orten', places, 35],
      ['Schwer', '📚', 'Atlasträger', 'Einträge an 75 Orten', places, 75],
      ['Mittel', '🪵', 'Sitzriese', '15 Tage am selben Ort', regular, 15],
      ['Schwer', '🌳', 'Wurzelschläger', '35 Tage am selben Ort', regular, 35],
    ],
    'Zuhause': [
      ['Leicht', '🏠', 'Heimspieler', 'Eintrag bei dir zu Hause', atHome.length, 1],
      ['Leicht', '🫂', 'Besuchsempfänger', 'Treffen bei dir zu Hause', visitors.length, 1],
      ['Mittel', '🏡', 'Türaufhalter', 'An 5 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 5],
      ['Mittel', '🛏️', 'Herbergswirt', 'An 10 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 10],
      ['Schwer', '🏨', 'Hotelier', 'An 25 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 25],
      ['Mittel', '🛗', 'Wohnzimmerwirt', 'Drei verschiedene Freunde bei dir zu Hause', guests, 3],
      ['Schwer', '🎠', 'Partykellerchef', 'Zehn verschiedene Freunde bei dir zu Hause', guests, 10],
      ['Leicht', '🔔', 'Klingelputzer', 'An 3 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 3],
      ['Schwer', '🏚️', 'Vereinswirt', 'An 15 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 15],
      ['Mittel', '🕯️', 'Sofakapitän', '5 verschiedene Freunde bei dir zu Hause', guests, 5],
      ['Schwer', '🏯', 'Hofhalter', '15 verschiedene Freunde bei dir zu Hause', guests, 15],
    ],
    'Vielfalt': [
      ['Leicht', '🥤', 'Abwechsler', 'Zwei verschiedene Getränke', kinds, 2],
      ['Mittel', '🍹', 'Probierer', 'Vier verschiedene Getränke', kinds, 4],
      ['Schwer', '🌈', 'Alleskenner', 'Sechs verschiedene Getränke', kinds, 6],
      ['Schwer', '🧪', 'Mixmeister', 'Zehn verschiedene Getränke', kinds, 10],
      ['Leicht', '🧃', 'Sortensammler', 'Drei verschiedene Getränke', kinds, 3],
      ['Mittel', '🍸', 'Kenner', 'Fünf verschiedene Getränke', kinds, 5],
      ['Schwer', '🧉', 'Kosmopolit', 'Acht verschiedene Getränke', kinds, 8],
      ['Mittel', '🥂', 'Tafelmeister', 'Fünf verschiedene Getränke bei Treffen', distinct(met.flatMap((e) => e.drinks)), 5],
      ['Mittel', '🎨', 'Farbenfreund', '7 verschiedene Getränke', kinds, 7],
      ['Schwer', '🗃️', 'Kartenkenner', '12 verschiedene Getränke', kinds, 12],
      ['Leicht', '🔀', 'Durchprobierer', '3 verschiedene alkoholische Sorten bei Treffen', spirits, 3],
      ['Mittel', '🎰', 'Sortenjäger', '6 verschiedene alkoholische Sorten bei Treffen', spirits, 6],
      ['Mittel', '🧫', 'Laborant', '10 verschiedene alkoholische Sorten bei Treffen', spirits, 10],
      ['Schwer', '🗄️', 'Barschrankbesitzer', '15 verschiedene alkoholische Sorten bei Treffen', spirits, 15],
      ['Schwer', '🏪', 'Getränkehändler', '20 verschiedene alkoholische Sorten bei Treffen', spirits, 20],
      ['Schwer', '🧠', 'Barbuchautor', '25 verschiedene alkoholische Sorten bei Treffen', spirits, 25],
      ['Leicht', '🍏', 'Dreikämpfer', '3 Getränkearten mit Alkohol bei Treffen (Bier, Wein, Schnaps …)', families, 3],
      ['Mittel', '🌶️', 'Fünfkämpfer', '5 Getränkearten mit Alkohol bei Treffen (Bier, Wein, Schnaps …)', families, 5],
      ['Schwer', '🎽', 'Zehnkämpfer', '7 Getränkearten mit Alkohol bei Treffen (Bier, Wein, Schnaps …)', families, 7],
    ],
    'Bier': [
      ['Leicht', '🍋', 'Radlerfahrer', 'Treffen mit Radler', having('Radler'), 1],
      ['Leicht', '🍺', 'Biertrinker', 'Treffen mit Bier', having('Bier'), 1],
      ['Leicht', '🌼', 'Hopfenschnupperer', 'Treffen mit Pils', having('Pils'), 1],
      ['Mittel', '🏅', 'Pilskenner', 'Treffen mit Pils an 5 Tagen', having('Pils'), 5],
      ['Schwer', '🪣', 'Pilspapst', 'Treffen mit Pils an 15 Tagen', having('Pils'), 15],
      ['Leicht', '🔆', 'Hellseher', 'Treffen mit Helles', having('Helles'), 1],
      ['Mittel', '🌞', 'Biergartenkind', 'Treffen mit Helles an 5 Tagen', having('Helles'), 5],
      ['Schwer', '😎', 'Biergartenkaiser', 'Treffen mit Helles an 15 Tagen', having('Helles'), 15],
      ['Leicht', '🥖', 'Weizenlehrling', 'Treffen mit Weizen', having('Weizen'), 1],
      ['Mittel', '🚜', 'Weißbierbauer', 'Treffen mit Weizen an 5 Tagen', having('Weizen'), 5],
      ['Schwer', '👨‍🌾', 'Weizengraf', 'Treffen mit Weizen an 15 Tagen', having('Weizen'), 15],
      ['Leicht', '🌑', 'Glas-Nachtschwärmer', 'Treffen mit Dunkel', having('Dunkel'), 1],
      ['Mittel', '🖤', 'Dunkelkenner', 'Treffen mit Dunkel an 5 Tagen', having('Dunkel'), 5],
      ['Schwer', '🧞', 'Schattenbrauer', 'Treffen mit Dunkel an 15 Tagen', having('Dunkel'), 15],
      ['Leicht', '⚫', 'Schwarzer Peter', 'Treffen mit Schwarzbier', having('Schwarzbier'), 1],
      ['Leicht', '🔨', 'Bockanstecher', 'Treffen mit Bock', having('Bock'), 1],
      ['Leicht', '⛪', 'Domspatz', 'Treffen mit Kölsch / Alt', having('Kölsch / Alt'), 1],
      ['Mittel', '🚣', 'Rheinschiffer', 'Treffen mit Kölsch / Alt an 5 Tagen', having('Kölsch / Alt'), 5],
      ['Schwer', '⛵', 'Rheinadmiral', 'Treffen mit Kölsch / Alt an 15 Tagen', having('Kölsch / Alt'), 15],
      ['Mittel', '🚴', 'Radler-Rennfahrer', 'Treffen mit Radler an 5 Tagen', having('Radler'), 5],
      ['Schwer', '🚵‍♂️', 'Radler-Weltmeister', 'Treffen mit Radler an 15 Tagen', having('Radler'), 15],
      ['Mittel', '🛢️', 'Fassanstecher', 'Treffen mit Bier an 10 Tagen', having('Bier'), 10],
      ['Schwer', '🫐', 'Braumeister der Herzen', 'Treffen mit Bier an 25 Tagen', having('Bier'), 25],
      ['Schwer', '🍈', 'Bierkönig', 'Treffen mit Bier an 50 Tagen', having('Bier'), 50],
    ],
    'Wein und Sekt': [
      ['Leicht', '🍷', 'Winzerfreund', 'Treffen mit Wein', having('Wein'), 1],
      ['Leicht', '🤍', 'Weißweinfreund', 'Treffen mit Weißwein', having('Weißwein'), 1],
      ['Mittel', '🦢', 'Schwanenritter', 'Treffen mit Weißwein an 5 Tagen', having('Weißwein'), 5],
      ['Schwer', '🧝', 'Weißweinfürst', 'Treffen mit Weißwein an 15 Tagen', having('Weißwein'), 15],
      ['Leicht', '🥥', 'Rotweinfreund', 'Treffen mit Rotwein', having('Rotwein'), 1],
      ['Mittel', '🌹', 'Rotweinromantiker', 'Treffen mit Rotwein an 5 Tagen', having('Rotwein'), 5],
      ['Schwer', '🧛', 'Rotweingraf', 'Treffen mit Rotwein an 15 Tagen', having('Rotwein'), 15],
      ['Leicht', '🎀', 'Rosabrillenträger', 'Treffen mit Rosé', having('Rosé'), 1],
      ['Mittel', '🦩', 'Flamingoflüsterer', 'Treffen mit Rosé an 5 Tagen', having('Rosé'), 5],
      ['Schwer', '🧚', 'Rosenblütenkönig', 'Treffen mit Rosé an 15 Tagen', having('Rosé'), 15],
      ['Leicht', '🫧', 'Sprudelkopf', 'Treffen mit Weinschorle', having('Weinschorle'), 1],
      ['Mittel', '⛲', 'Schorlekönig', 'Treffen mit Weinschorle an 5 Tagen', having('Weinschorle'), 5],
      ['Schwer', '💦', 'Spritzweltmeister', 'Treffen mit Weinschorle an 15 Tagen', having('Weinschorle'), 15],
      ['Leicht', '🧣', 'Frostbeule', 'Treffen mit Glühwein', having('Glühwein'), 1],
      ['Mittel', '🧤', 'Budenzauberer', 'Treffen mit Glühwein an 5 Tagen', having('Glühwein'), 5],
      ['Schwer', '🔮', 'Punschpatron', 'Treffen mit Glühwein an 15 Tagen', having('Glühwein'), 15],
      ['Leicht', '✨', 'Perlenfischer', 'Treffen mit Sekt', having('Sekt'), 1],
      ['Leicht', '💅', 'Prosecco-Prinz', 'Treffen mit Prosecco', having('Prosecco'), 1],
      ['Mittel', '👒', 'Gartenparty-Löwe', 'Treffen mit Prosecco an 5 Tagen', having('Prosecco'), 5],
      ['Schwer', '👗', 'Gartenfestfürstin', 'Treffen mit Prosecco an 15 Tagen', having('Prosecco'), 15],
      ['Leicht', '💎', 'Edelschlürfer', 'Treffen mit Champagner', having('Champagner'), 1],
      ['Mittel', '🤵', 'Champagnerbaron', 'Treffen mit Champagner an 5 Tagen', having('Champagner'), 5],
      ['Schwer', '🏆', 'Champagnerkaiser', 'Treffen mit Champagner an 15 Tagen', having('Champagner'), 15],
      ['Mittel', '🍇', 'Weinleser', 'Treffen mit Wein an 10 Tagen', having('Wein'), 10],
      ['Schwer', '🍍', 'Kellermeister', 'Treffen mit Wein an 25 Tagen', having('Wein'), 25],
      ['Schwer', '⚜️', 'Weingott', 'Treffen mit Wein an 50 Tagen', having('Wein'), 50],
      ['Mittel', '🎇', 'Korkenschütze', 'Treffen mit Sekt an 10 Tagen', having('Sekt'), 10],
      ['Schwer', '🧨', 'Sprudelmeister', 'Treffen mit Sekt an 25 Tagen', having('Sekt'), 25],
    ],
    'Cocktails und Longdrinks': [
      ['Leicht', '🍒', 'Schirmchensammler', 'Treffen mit Cocktail', having('Cocktail'), 1],
      ['Leicht', '🌴', 'Minzpflücker', 'Treffen mit Mojito', having('Mojito'), 1],
      ['Mittel', '🦜', 'Havanna-Tänzer', 'Treffen mit Mojito an 5 Tagen', having('Mojito'), 5],
      ['Schwer', '🪅', 'Mojito-Maestro', 'Treffen mit Mojito an 15 Tagen', having('Mojito'), 15],
      ['Leicht', '🥝', 'Limettenquetscher', 'Treffen mit Caipirinha', having('Caipirinha'), 1],
      ['Mittel', '🇧🇷', 'Strandkönig', 'Treffen mit Caipirinha an 5 Tagen', having('Caipirinha'), 5],
      ['Schwer', '🪘', 'Samba-König', 'Treffen mit Caipirinha an 15 Tagen', having('Caipirinha'), 15],
      ['Leicht', '🧡', 'Orangenschäler', 'Treffen mit Aperol Spritz', having('Aperol Spritz'), 1],
      ['Mittel', '🌇', 'Lebenskünstler', 'Treffen mit Aperol Spritz an 5 Tagen', having('Aperol Spritz'), 5],
      ['Schwer', '🌉', 'Spritz-Botschafter', 'Treffen mit Aperol Spritz an 15 Tagen', having('Aperol Spritz'), 15],
      ['Leicht', '📐', 'Longdrinker', 'Treffen mit Longdrink', having('Longdrink'), 1],
      ['Leicht', '🫒', 'Wacholderfreund', 'Treffen mit Gin Tonic', having('Gin Tonic'), 1],
      ['Mittel', '🎩', 'Gentleman', 'Treffen mit Gin Tonic an 5 Tagen', having('Gin Tonic'), 5],
      ['Schwer', '🕴️', 'Lordsiegelbewahrer', 'Treffen mit Gin Tonic an 15 Tagen', having('Gin Tonic'), 15],
      ['Leicht', '🔋', 'Energiebündel', 'Treffen mit Wodka Energy', having('Wodka Energy'), 1],
      ['Mittel', '🦇', 'Nachtfalter', 'Treffen mit Wodka Energy an 5 Tagen', having('Wodka Energy'), 5],
      ['Schwer', '🔌', 'Dauerstromer', 'Treffen mit Wodka Energy an 15 Tagen', having('Wodka Energy'), 15],
      ['Leicht', '🦑', 'Leichtmatrose', 'Treffen mit Cola-Rum', having('Cola-Rum'), 1],
      ['Mittel', '🏴‍☠️', 'Freibeuter', 'Treffen mit Cola-Rum an 5 Tagen', having('Cola-Rum'), 5],
      ['Schwer', '⚔️', 'Piratenadmiral', 'Treffen mit Cola-Rum an 15 Tagen', having('Cola-Rum'), 15],
      ['Mittel', '🥄', 'Barhocker', 'Treffen mit Cocktail an 10 Tagen', having('Cocktail'), 10],
      ['Schwer', '🦚', 'Paradiesvogel', 'Treffen mit Cocktail an 25 Tagen', having('Cocktail'), 25],
      ['Mittel', '🧋', 'Strohhalmprofi', 'Treffen mit Longdrink an 10 Tagen', having('Longdrink'), 10],
      ['Schwer', '🎷', 'Nachtschwärmer', 'Treffen mit Longdrink an 25 Tagen', having('Longdrink'), 25],
    ],
    'Schnaps und Likör': [
      ['Leicht', '🍬', 'Süßschnabel', 'Treffen mit Likör', having('Likör'), 1],
      ['Leicht', '🥭', 'Kräuterhexe', 'Treffen mit Kräuterlikör', having('Kräuterlikör'), 1],
      ['Mittel', '🦌', 'Jägermeister', 'Treffen mit Kräuterlikör an 5 Tagen', having('Kräuterlikör'), 5],
      ['Schwer', '🛡️', 'Waidmannsmeister', 'Treffen mit Kräuterlikör an 15 Tagen', having('Kräuterlikör'), 15],
      ['Leicht', '👅', 'Kurzentschlossener', 'Treffen mit Schnaps', having('Schnaps'), 1],
      ['Leicht', '🐻', 'Russischer Bär', 'Treffen mit Wodka', having('Wodka'), 1],
      ['Mittel', '🪆', 'Puppenspieler', 'Treffen mit Wodka an 5 Tagen', having('Wodka'), 5],
      ['Schwer', '🧵', 'Strippentänzer', 'Treffen mit Wodka an 15 Tagen', having('Wodka'), 15],
      ['Leicht', '🌽', 'Kornkreiszieher', 'Treffen mit Korn', having('Korn'), 1],
      ['Mittel', '🐓', 'Dorfgockel', 'Treffen mit Korn an 5 Tagen', having('Korn'), 5],
      ['Schwer', '🛺', 'Schützenkönig', 'Treffen mit Korn an 15 Tagen', having('Korn'), 15],
      ['Leicht', '🧂', 'Salzlecker', 'Treffen mit Tequila', having('Tequila'), 1],
      ['Mittel', '🤠', 'Sombreroträger', 'Treffen mit Tequila an 5 Tagen', having('Tequila'), 5],
      ['Schwer', '🌮', 'Tequila-Sheriff', 'Treffen mit Tequila an 15 Tagen', having('Tequila'), 15],
      ['Leicht', '🍑', 'Obstpflücker', 'Treffen mit Obstler', having('Obstler'), 1],
      ['Mittel', '🐐', 'Almhüttengast', 'Treffen mit Obstler an 5 Tagen', having('Obstler'), 5],
      ['Schwer', '🚠', 'Gipfelwirt', 'Treffen mit Obstler an 15 Tagen', having('Obstler'), 15],
      ['Leicht', '🪙', 'Fassverkoster', 'Treffen mit Whisky', having('Whisky'), 1],
      ['Mittel', '🍯', 'Honigschlecker', 'Treffen mit Likör an 10 Tagen', having('Likör'), 10],
      ['Schwer', '🧁', 'Zuckerbäcker', 'Treffen mit Likör an 25 Tagen', having('Likör'), 25],
      ['Mittel', '🧯', 'Feuerwehrhauptmann', 'Treffen mit Schnaps an 10 Tagen', having('Schnaps'), 10],
      ['Schwer', '🐉', 'Drachentöter', 'Treffen mit Schnaps an 25 Tagen', having('Schnaps'), 25],
      ['Mittel', '🏴', 'Schotte', 'Treffen mit Whisky an 10 Tagen', having('Whisky'), 10],
      ['Schwer', '🦉', 'Jahrgangskenner', 'Treffen mit Whisky an 25 Tagen', having('Whisky'), 25],
    ],
    'Trinkanlässe': [
      ['Leicht', '🥒', 'Adventsglüher', 'Treffen mit Glühwein im Dezember', during(['Glühwein'], (d) => d.getMonth() === 11), 1],
      ['Mittel', '🧀', 'Mitternachtsanstoßer', 'Treffen mit Sekt oder Champagner an Silvester oder Neujahr', during(['Sekt', 'Champagner'], (d) => (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1)), 1],
      ['Mittel', '🥜', 'Reinheitswächter', 'Treffen mit Bier am Tag des Bieres (23. April)', during(['Bier'], (d) => d.getMonth() === 3 && d.getDate() === 23), 1],
      ['Leicht', '⛱️', 'Spritz-Tourist', 'Treffen mit Aperol Spritz im Juni, Juli oder August', during(['Aperol Spritz'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🌰', 'Festzeltkönig', 'Treffen mit Bier im September oder Oktober', during(['Bier'], (d) => d.getMonth() === 8 || d.getMonth() === 9), 1],
      ['Leicht', '🌃', 'Wochenendgenießer', 'Treffen mit Bier an einem Freitag oder Samstag', during(['Bier'], (d) => d.getDay() === 5 || d.getDay() === 6), 1],
    ],
    'Serien': [
      ['Leicht', '🐫', 'Nachschlagholer', 'An 2 Tagen am Stück Alkohol', streak, 2],
      ['Leicht', '🎬', 'Wiederholungsprofi', 'An 3 Tagen am Stück Alkohol', streak, 3],
      ['Mittel', '🚂', 'Wochenarbeitstrinker', 'An 5 Tagen am Stück Alkohol', streak, 5],
      ['Mittel', '📆', 'Durchzecher', 'An 7 Tagen am Stück Alkohol', streak, 7],
      ['Schwer', '🦾', 'Langstreckenzecher', 'An 14 Tagen am Stück Alkohol', streak, 14],
      ['Schwer', '🚒', 'Eisenleberträger', 'An 30 Tagen am Stück Alkohol', streak, 30],
    ],
    'Stundenplan': [
      ['Leicht', '🕛', 'Mitternachtsritter', 'Treffen zwischen 0 und 1 Uhr', when((d) => d.getHours() === 0), 1],
      ['Mittel', '🕐', 'Ein-Uhr-Poltergeist', 'Treffen zwischen 1 und 2 Uhr', when((d) => d.getHours() === 1), 1],
      ['Mittel', '🕑', 'Zweite-Luft-Holer', 'Treffen zwischen 2 und 3 Uhr', when((d) => d.getHours() === 2), 1],
      ['Mittel', '🕒', 'Steppenwolf', 'Treffen zwischen 3 und 4 Uhr', when((d) => d.getHours() === 3), 1],
      ['Mittel', '🕓', 'Kehrausmeister', 'Treffen zwischen 4 und 5 Uhr', when((d) => d.getHours() === 4), 1],
      ['Schwer', '🕔', 'Hahnenwecker', 'Treffen zwischen 5 und 6 Uhr', when((d) => d.getHours() === 5), 1],
      ['Schwer', '🕕', 'Morgenröte-Jäger', 'Treffen zwischen 6 und 7 Uhr', when((d) => d.getHours() === 6), 1],
      ['Schwer', '🕖', 'Frühschichtleiter', 'Treffen zwischen 7 und 8 Uhr', when((d) => d.getHours() === 7), 1],
      ['Mittel', '🕗', 'Nachrichtensprecher', 'Treffen zwischen 8 und 9 Uhr', when((d) => d.getHours() === 8), 1],
      ['Leicht', '🕘', 'Brotzeitmacher', 'Treffen zwischen 9 und 10 Uhr', when((d) => d.getHours() === 9), 1],
      ['Leicht', '🕙', 'Vormittagsheld', 'Treffen zwischen 10 und 11 Uhr', when((d) => d.getHours() === 10), 1],
      ['Leicht', '🕚', 'Elfenfürst', 'Treffen zwischen 11 und 12 Uhr', when((d) => d.getHours() === 11), 1],
      ['Leicht', '🕜', 'Glöckner', 'Treffen zwischen 12 und 13 Uhr', when((d) => d.getHours() === 12), 1],
      ['Leicht', '🕝', 'Verdauungsspezialist', 'Treffen zwischen 13 und 14 Uhr', when((d) => d.getHours() === 13), 1],
      ['Leicht', '🕞', 'Siestameister', 'Treffen zwischen 14 und 15 Uhr', when((d) => d.getHours() === 14), 1],
      ['Leicht', '🕟', 'Teestündler', 'Treffen zwischen 15 und 16 Uhr', when((d) => d.getHours() === 15), 1],
      ['Leicht', '🕠', 'Dämmerungsschwärmer', 'Treffen zwischen 16 und 17 Uhr', when((d) => d.getHours() === 16), 1],
      ['Leicht', '🕡', 'Stechuhrflüchtling', 'Treffen zwischen 17 und 18 Uhr', when((d) => d.getHours() === 17), 1],
      ['Leicht', '🕢', 'Abendbrotwächter', 'Treffen zwischen 18 und 19 Uhr', when((d) => d.getHours() === 18), 1],
      ['Leicht', '🕣', 'Quotenkönig', 'Treffen zwischen 19 und 20 Uhr', when((d) => d.getHours() === 19), 1],
      ['Leicht', '🕤', 'Tatortkommissar', 'Treffen zwischen 20 und 21 Uhr', when((d) => d.getHours() === 20), 1],
      ['Leicht', '🕥', 'Spätvorsteller', 'Treffen zwischen 21 und 22 Uhr', when((d) => d.getHours() === 21), 1],
      ['Leicht', '🕦', 'Zapfenstreicher', 'Treffen zwischen 22 und 23 Uhr', when((d) => d.getHours() === 22), 1],
      ['Leicht', '🕧', 'Morgenstarter', 'Treffen zwischen 23 und 24 Uhr', when((d) => d.getHours() === 23), 1],
      ['Leicht', '⏱', 'Zeitzeuge', 'Treffen zu 6 verschiedenen Stunden des Tages', hourKinds, 6],
      ['Mittel', '⏲', 'Halbtagskraft', 'Treffen zu 12 verschiedenen Stunden des Tages', hourKinds, 12],
      ['Schwer', '⏰', 'Schichtarbeiter', 'Treffen zu 18 verschiedenen Stunden des Tages', hourKinds, 18],
      ['Schwer', '🐵', 'Uhrmachermeister', 'Treffen zu 24 verschiedenen Stunden des Tages', hourKinds, 24],
      ['Mittel', '🐒', 'Nachteule', '5 Treffen zwischen 2 und 5 Uhr nachts', when((d) => d.getHours() >= 2 && d.getHours() < 5), 5],
      ['Leicht', '🌤', 'Frühschoppenwirt', 'Treffen mit Bier vor 12 Uhr', when((d) => d.getHours() >= 5 && d.getHours() < 12, 'Bier'), 1],
      ['Mittel', '🚨', 'Sekundenzeiger', 'Treffen-Eintrag um 11:55 oder 23:55 Uhr', when((d) => d.getHours() % 12 === 11 && d.getMinutes() === 55), 1],
      ['Mittel', '🌄', 'Durchmacher', 'Treffen zwischen 4 und 6 Uhr morgens', when((d) => d.getHours() >= 4 && d.getHours() < 6), 1],
    ],
    'Sortentreue': [
      ['Leicht', '🦍', 'Braumönch', '3 Treffen-Tage hintereinander Bier dabei', inARow('Bier'), 3],
      ['Mittel', '🧱', 'Treuer Pilsener', '5 Treffen-Tage hintereinander Bier dabei', inARow('Bier'), 5],
      ['Schwer', '🦧', 'Bierburgherr', '10 Treffen-Tage hintereinander Bier dabei', inARow('Bier'), 10],
      ['Leicht', '🐶', 'Rebentreuer', '3 Treffen-Tage hintereinander Wein dabei', inARow('Wein'), 3],
      ['Mittel', '🍾', 'Kellertreuer', '5 Treffen-Tage hintereinander Wein dabei', inARow('Wein'), 5],
      ['Schwer', '🐕', 'Messdiener', '10 Treffen-Tage hintereinander Wein dabei', inARow('Wein'), 10],
      ['Leicht', '🦮', 'Perlenketten-Träger', '3 Treffen-Tage hintereinander Sekt dabei', inARow('Sekt'), 3],
      ['Mittel', '🐩', 'Dauersprudler', '5 Treffen-Tage hintereinander Sekt dabei', inARow('Sekt'), 5],
      ['Schwer', '👸', 'Sektkaiserin', '10 Treffen-Tage hintereinander Sekt dabei', inARow('Sekt'), 10],
      ['Leicht', '🐺', 'Mixfreund', '3 Treffen-Tage hintereinander Cocktail dabei', inARow('Cocktail'), 3],
      ['Mittel', '🌺', 'Tiki-Häuptling', '5 Treffen-Tage hintereinander Cocktail dabei', inARow('Cocktail'), 5],
      ['Schwer', '🦊', 'Cocktaildenkmal-Stifter', '10 Treffen-Tage hintereinander Cocktail dabei', inARow('Cocktail'), 10],
      ['Leicht', '🦝', 'Plattenaufleger', '3 Treffen-Tage hintereinander Longdrink dabei', inARow('Longdrink'), 3],
      ['Mittel', '📀', 'Schleifendreher', '5 Treffen-Tage hintereinander Longdrink dabei', inARow('Longdrink'), 5],
      ['Schwer', '🗼', 'Turmtrinker', '10 Treffen-Tage hintereinander Longdrink dabei', inARow('Longdrink'), 10],
      ['Leicht', '🐱', 'Naschkatze', '3 Treffen-Tage hintereinander Likör dabei', inARow('Likör'), 3],
      ['Mittel', '🍭', 'Lolliprinz', '5 Treffen-Tage hintereinander Likör dabei', inARow('Likör'), 5],
      ['Schwer', '🍫', 'Pralinenkavalier', '10 Treffen-Tage hintereinander Likör dabei', inARow('Likör'), 10],
      ['Leicht', '🥃', 'Kurzweilkünstler', '3 Treffen-Tage hintereinander Schnaps dabei', inARow('Schnaps'), 3],
      ['Mittel', '🦁', 'Feuerschlucker', '5 Treffen-Tage hintereinander Schnaps dabei', inARow('Schnaps'), 5],
      ['Schwer', '🐯', 'Lavakehlenbesitzer', '10 Treffen-Tage hintereinander Schnaps dabei', inARow('Schnaps'), 10],
      ['Leicht', '🛋', 'Ohrensesselthroner', '3 Treffen-Tage hintereinander Whisky dabei', inARow('Whisky'), 3],
      ['Mittel', '🚬', 'Salonlöwe', '5 Treffen-Tage hintereinander Whisky dabei', inARow('Whisky'), 5],
      ['Schwer', '🎻', 'Saitenvirtuose', '10 Treffen-Tage hintereinander Whisky dabei', inARow('Whisky'), 10],
    ],
    'Mischung': [
      ['Leicht', '🐅', 'Reihenfolgenbrecher', 'Bier und Wein am selben Tag', both('Bier', 'Wein'), 1],
      ['Leicht', '⚓', 'Gedeckbesteller', 'Bier und Schnaps am selben Tag', both('Bier', 'Schnaps'), 1],
      ['Mittel', '🐆', 'Grappa-Genießer', 'Wein und Schnaps am selben Tag', both('Wein', 'Schnaps'), 1],
      ['Leicht', '👔', 'Stilbrecher', 'Sekt und Bier am selben Tag', both('Sekt', 'Bier'), 1],
      ['Mittel', '🏄', 'Strandkombinierer', 'Cocktail und Bier am selben Tag', both('Cocktail', 'Bier'), 1],
      ['Mittel', '🐴', 'Doppelagent', 'Longdrink und Wein am selben Tag', both('Longdrink', 'Wein'), 1],
      ['Mittel', '🐎', 'Kräuterbegleiter', 'Likör und Bier am selben Tag', both('Likör', 'Bier'), 1],
      ['Mittel', '🦓', 'Revolverheld', 'Whisky und Bier am selben Tag', both('Whisky', 'Bier'), 1],
      ['Mittel', '🦬', 'Umwegfahrer', 'Radler und Schnaps am selben Tag', both('Radler', 'Schnaps'), 1],
      ['Leicht', '🐮', 'Sommelierlehrling', 'Wasser und Wein am selben Tag', both('Wasser', 'Wein'), 1],
      ['Leicht', '🐃', 'Brandmeister', 'Wasser und Schnaps am selben Tag', both('Wasser', 'Schnaps'), 1],
      ['Mittel', '🐄', 'Verlängerer', 'Kaffee und Likör am selben Tag', both('Kaffee', 'Likör'), 1],
      ['Leicht', '🐷', 'Vorspeisenfürst', 'Sekt und Wein am selben Tag', both('Sekt', 'Wein'), 1],
      ['Mittel', '🐖', 'Piratenkapitän', 'Cocktail und Schnaps am selben Tag', both('Cocktail', 'Schnaps'), 1],
      ['Mittel', '🍊', 'Brunchbaronin', 'Saft und Sekt am selben Tag', both('Saft', 'Sekt'), 1],
      ['Mittel', '🐗', 'Spezi-Freund', 'Limo / Cola und Bier am selben Tag', both('Limo / Cola', 'Bier'), 1],
      ['Mittel', '🐽', 'Hochspannungstechniker', 'Energy und Longdrink am selben Tag', both('Energy', 'Longdrink'), 1],
      ['Mittel', '🐏', 'Teestunden-Scharfschütze', 'Tee und Whisky am selben Tag', both('Tee', 'Whisky'), 1],
      ['Mittel', '🐑', 'Katerbändiger', 'Alkohol vor 12 Uhr, am Tag danach', hairOfTheDog, 1],
      ['Mittel', '✈', 'Weltumsegler', 'Tequila, Wodka und Whisky innerhalb von sieben Tagen', within7(['Tequila', 'Wodka', 'Whisky']), 1],
      ['Mittel', '🦙', 'Südländer', 'Wein, Sekt und Aperol Spritz innerhalb von sieben Tagen', within7(['Wein', 'Sekt', 'Aperol Spritz']), 1],
      ['Mittel', '🏝', 'Karibiksteuermann', 'Mojito, Caipirinha und Cola-Rum innerhalb von sieben Tagen', within7(['Mojito', 'Caipirinha', 'Cola-Rum']), 1],
    ],
    'Getränk und Ort': [
      ['Leicht', '🦒', 'Kneipentourist', 'Bier an 3 Orten', placesWith('Bier'), 3],
      ['Schwer', '🚋', 'Zapfhahn-Kartograf', 'Bier an 10 Orten', placesWith('Bier'), 10],
      ['Schwer', '⛴️', 'Braukapitän', 'Bier an 25 Orten', placesWith('Bier'), 25],
      ['Leicht', '🗺', 'Weinstraßenfahrer', 'Wein an 3 Orten', placesWith('Wein'), 3],
      ['Schwer', '🏞', 'Rebenwanderer', 'Wein an 10 Orten', placesWith('Wein'), 10],
      ['Schwer', '🌠', 'Weinweltenwanderer', 'Wein an 25 Orten', placesWith('Wein'), 25],
      ['Leicht', '🐘', 'Empfangsschwänzer', 'Sekt an 3 Orten', placesWith('Sekt'), 3],
      ['Schwer', '🦣', 'Perlenreisender', 'Sekt an 10 Orten', placesWith('Sekt'), 10],
      ['Schwer', '🚤', 'Perlenkapitän', 'Sekt an 25 Orten', placesWith('Sekt'), 25],
      ['Leicht', '🦏', 'Barhopper', 'Cocktail an 3 Orten', placesWith('Cocktail'), 3],
      ['Schwer', '🦛', 'Routenplaner', 'Cocktail an 10 Orten', placesWith('Cocktail'), 10],
      ['Schwer', '🚁', 'Cocktail-Überflieger', 'Cocktail an 25 Orten', placesWith('Cocktail'), 25],
      ['Leicht', '🚕', 'Nachtbusfahrer', 'Longdrink an 3 Orten', placesWith('Longdrink'), 3],
      ['Schwer', '🚇', 'Clubgänger', 'Longdrink an 10 Orten', placesWith('Longdrink'), 10],
      ['Schwer', '🎚️', 'Tanzflächenbaron', 'Longdrink an 25 Orten', placesWith('Longdrink'), 25],
      ['Leicht', '🐭', 'Likörspaziergänger', 'Likör an 3 Orten', placesWith('Likör'), 3],
      ['Schwer', '🐁', 'Bienenkönig', 'Likör an 10 Orten', placesWith('Likör'), 10],
      ['Schwer', '🧶', 'Likör-Landvogt', 'Likör an 25 Orten', placesWith('Likör'), 25],
      ['Leicht', '🎯', 'Kurzstreckenläufer', 'Schnaps an 3 Orten', placesWith('Schnaps'), 3],
      ['Schwer', '🏹', 'Schnapsjäger', 'Schnaps an 10 Orten', placesWith('Schnaps'), 10],
      ['Schwer', '🤺', 'Schnapsritter', 'Schnaps an 25 Orten', placesWith('Schnaps'), 25],
      ['Leicht', '🐀', 'Highlander', 'Whisky an 3 Orten', placesWith('Whisky'), 3],
      ['Schwer', '⛰', 'Destillenprüfer', 'Whisky an 10 Orten', placesWith('Whisky'), 10],
      ['Schwer', '🥼', 'Whisky-Lord', 'Whisky an 25 Orten', placesWith('Whisky'), 25],
      ['Leicht', '🐹', 'Kühlschrankwächter', 'Bier bei dir zu Hause', atHomeWith('Bier'), 1],
      ['Leicht', '🕯', 'Kaminfreund', 'Wein bei dir zu Hause', atHomeWith('Wein'), 1],
      ['Leicht', '🐰', 'Sockensektierer', 'Sekt bei dir zu Hause', atHomeWith('Sekt'), 1],
      ['Leicht', '🐿', 'Hausbarkeeper', 'Cocktail bei dir zu Hause', atHomeWith('Cocktail'), 1],
      ['Leicht', '🦔', 'Eiswürfelmeister', 'Longdrink bei dir zu Hause', atHomeWith('Longdrink'), 1],
      ['Leicht', '🐨', 'Omas Liebling', 'Likör bei dir zu Hause', atHomeWith('Likör'), 1],
      ['Leicht', '🗝', 'Geheimniskrämer', 'Schnaps bei dir zu Hause', atHomeWith('Schnaps'), 1],
      ['Leicht', '🐼', 'Bücherwurm', 'Whisky bei dir zu Hause', atHomeWith('Whisky'), 1],
      ['Mittel', '🦦', 'Auswärtsfahrer', 'Bier 100 km von zu Hause', farWith('Bier'), 1],
      ['Mittel', '🏖', 'Urlaubsprofi', 'Wein 100 km von zu Hause', farWith('Wein'), 1],
      ['Mittel', '🛳', 'Landgang-Matrose', 'Sekt 100 km von zu Hause', farWith('Sekt'), 1],
      ['Mittel', '🦨', 'Palmenschüttler', 'Cocktail 100 km von zu Hause', farWith('Cocktail'), 1],
      ['Mittel', '🛫', 'Vielflieger', 'Longdrink 100 km von zu Hause', farWith('Longdrink'), 1],
      ['Mittel', '🗻', 'Glasgipfelstürmer', 'Schnaps 100 km von zu Hause', farWith('Schnaps'), 1],
    ],
    'Runden und Wiedersehen': [
      ['Leicht', '🦘', 'Tresenerster', 'An 1 Tag Bescheid gesagt, Freunde kamen', first, 1],
      ['Mittel', '🦡', 'Ausrufer', 'An 5 Tagen Bescheid gesagt, Freunde kamen', first, 5],
      ['Mittel', '🦃', 'Rundenrufer', 'An 25 Tagen Bescheid gesagt, Freunde kamen', first, 25],
      ['Schwer', '🐔', 'Herold', 'An 50 Tagen Bescheid gesagt, Freunde kamen', first, 50],
      ['Schwer', '🎤', 'Anheizer', 'An 100 Tagen Bescheid gesagt, Freunde kamen', first, 100],
      ['Leicht', '🐥', 'Lückenfüller', 'An 1 Tag zu anderen dazugekommen', late, 1],
      ['Mittel', '🐦', 'Nachzügler', 'An 5 Tagen zu anderen dazugekommen', late, 5],
      ['Schwer', '🐧', 'Zugabenrufer', 'An 25 Tagen zu anderen dazugekommen', late, 25],
      ['Leicht', '👋', 'Lange-Vermisster', 'Jemanden nach 30 Tagen wieder getroffen', reunion, 30],
      ['Mittel', '🦤', 'Wiedersehensfeierer', 'Jemanden nach 90 Tagen wieder getroffen', reunion, 90],
      ['Schwer', '🕊', 'Heimkehrer', 'Jemanden nach 180 Tagen wieder getroffen', reunion, 180],
      ['Schwer', '💫', 'Klassensprecher', 'Jemanden nach 365 Tagen wieder getroffen', reunion, 365],
      ['Leicht', '🛏', 'Wochenendbewohner', 'An 1 Wochenende Samstag und Sonntag Freunde getroffen', weekends, 1],
      ['Mittel', '🎢', 'Wochenendprofi', 'An 5 Wochenenden Samstag und Sonntag Freunde getroffen', weekends, 5],
      ['Schwer', '🐊', 'Wochenendlegende', 'An 10 Wochenenden Samstag und Sonntag Freunde getroffen', weekends, 10],
      ['Leicht', '🗓', 'Vollzeitfreund', 'In einer Woche an 3 Tagen Freunde getroffen', bestWeek, 3],
      ['Mittel', '🦎', 'Terminjongleur', 'In einer Woche an 5 Tagen Freunde getroffen', bestWeek, 5],
      ['Schwer', '🐍', 'Tapferes Schneiderlein', 'In einer Woche an 7 Tagen Freunde getroffen', bestWeek, 7],
      ['Leicht', '🐲', 'Monatsgeselle', 'In einem Monat 3 verschiedene Freunde getroffen', monthPeople, 3],
      ['Mittel', '👐', 'Händeschüttler', 'In einem Monat 5 verschiedene Freunde getroffen', monthPeople, 5],
      ['Schwer', '🦕', 'Publikumsliebling', 'In einem Monat 10 verschiedene Freunde getroffen', monthPeople, 10],
      ['Leicht', '📈', 'Gefragte Person', 'In einem Monat an 5 Tagen Freunde getroffen', bestMonth, 5],
      ['Mittel', '🦖', 'Raketenpilot', 'In einem Monat an 10 Tagen Freunde getroffen', bestMonth, 10],
      ['Schwer', '☄', 'Kometenreiter', 'In einem Monat an 20 Tagen Freunde getroffen', bestMonth, 20],
    ],
    'Sommer und Winter': [
      ['Leicht', '🍎', 'Biergartenchef', 'Treffen mit Bier, Juni–August', during(['Bier'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🌨', 'Winterbockhalter', 'Treffen mit Bier, Dez.–Februar', during(['Bier'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🍐', 'Sommerweinlaune-Profi', 'Treffen mit Wein, Juni–August', during(['Wein'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍅', 'Rotweinhüter', 'Treffen mit Wein, Dez.–Februar', during(['Wein'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🥑', 'Bowlenmeister', 'Treffen mit Sekt, Juni–August', during(['Sekt'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '❄', 'Eisprinzessin', 'Treffen mit Sekt, Dez.–Februar', during(['Sekt'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🍉', 'Bademeister', 'Treffen mit Cocktail, Juni–August', during(['Cocktail'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍆', 'Schneebarkeeper', 'Treffen mit Cocktail, Dez.–Februar', during(['Cocktail'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🥔', 'Wellenreiter', 'Treffen mit Longdrink, Juni–August', during(['Longdrink'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🎿', 'Skilehrer', 'Treffen mit Longdrink, Dez.–Februar', during(['Longdrink'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🍨', 'Eisverkäufer', 'Treffen mit Likör, Juni–August', during(['Likör'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🥕', 'Plätzchendieb', 'Treffen mit Likör, Dez.–Februar', during(['Likör'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🌶', 'Kaktusflüsterer', 'Treffen mit Schnaps, Juni–August', during(['Schnaps'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🥬', 'Heizungsmonteur', 'Treffen mit Schnaps, Dez.–Februar', during(['Schnaps'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🥦', 'Sonnenuntergangsgucker', 'Treffen mit Whisky, Juni–August', during(['Whisky'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🧄', 'Kaminbutler', 'Treffen mit Whisky, Dez.–Februar', during(['Whisky'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Mittel', '🥵', 'Sommerglüher', 'Glühwein im Juli', during(['Glühwein'], (d) => d.getMonth() === 6), 1],
    ],
    'Kurioses': [
      ['Schwer', '🐸', 'Schaltjahrtrinker', 'Treffen am 29. Februar', date(2, 29), 1],
      ['Mittel', '🧅', 'Minutennarr', 'Treffen-Eintrag um Punkt 11:11 Uhr', when((d) => d.getHours() === 11 && d.getMinutes() === 11), 1],
      ['Mittel', '🍞', 'Geisterjäger', 'Treffen-Eintrag um Punkt 0:00 Uhr', when((d) => d.getHours() === 0 && d.getMinutes() === 0), 1],
      ['Mittel', '🥯', 'Schwanenzähler', 'Treffen-Eintrag um Punkt 22:22 Uhr', when((d) => d.getHours() === 22 && d.getMinutes() === 22), 1],
      ['Mittel', '🔢', 'Rechenkünstler', 'Treffen-Eintrag um Punkt 12:34 Uhr', when((d) => d.getHours() === 12 && d.getMinutes() === 34), 1],
      ['Mittel', '💻', 'Hacker', 'Treffen-Eintrag um Punkt 13:37 Uhr', when((d) => d.getHours() === 13 && d.getMinutes() === 37), 1],
      ['Schwer', '🥞', 'Kräutergärtner', 'Treffen-Eintrag um Punkt 4:20 Uhr', when((d) => d.getHours() === 4 && d.getMinutes() === 20), 1],
      ['Mittel', '🛎', 'Punktlander', 'Treffen-Eintrag um Punkt 18:00 Uhr', when((d) => d.getHours() === 18 && d.getMinutes() === 0), 1],
      ['Mittel', '📺', 'Sendeleiter', 'Treffen-Eintrag um Punkt 20:15 Uhr', when((d) => d.getHours() === 20 && d.getMinutes() === 15), 1],
      ['Mittel', '🧇', 'Sandwichkünstler', 'An einem Tag Bier, dann Wasser, dann wieder Bier', sandwich, 1],
      ['Mittel', '🍖', 'Saftladenbesitzer', 'An einem Tag Wein, dann Saft, dann wieder Wein', juiceSandwich, 1],
      ['Schwer', '🦄', 'Einhornreiter', 'Treffen an einem Freitag, dem 13., mit Sekt', during(['Sekt'], (d) => d.getDay() === 5 && d.getDate() === 13), 1],
      ['Mittel', '🍗', 'Schnapszahlsammler', 'Treffen-Eintrag um 1:11, 2:22, 3:33, 4:44 oder 5:55 Uhr', when((d) => d.getHours() >= 1 && d.getHours() <= 5 && d.getMinutes() === d.getHours() * 11), 1],
      ['Leicht', '🥩', 'Sonntagsmuffel', 'Treffen an einem Sonntag vor 12 Uhr', when((d) => d.getDay() === 0 && d.getHours() < 12), 1],
      ['Mittel', '🌚', 'Montagsmusiker', 'Treffen an einem Montag nach 22 Uhr', when((d) => d.getDay() === 1 && d.getHours() >= 22), 1],
    ],
    'Alkoholfrei und Kaffee': [
      ['Leicht', '💧', 'Klardenker', 'An 1 Tag Alkoholfreies (ohne Kaffee)', free, 1],
      ['Mittel', '🚰', 'Quellentaucher', 'An 5 Tagen Alkoholfreies (ohne Kaffee)', free, 5],
      ['Schwer', '🌊', 'Nüchterner Beobachter', 'An 25 Tagen Alkoholfreies (ohne Kaffee)', free, 25],
      ['Leicht', '🫖', 'Kaffeeneuling', 'An einem Tag „Kaffee“ eingetragen', coffee, 1],
      ['Mittel', '☕', 'Kaffeetante', 'An 5 Tagen Kaffee', coffee, 5],
      ['Mittel', '🐟', 'Wasserratte', 'An 10 Tagen Alkoholfreies (ohne Kaffee)', free, 10],
      ['Schwer', '🏔️', 'Quellenhüter', 'An 50 Tagen Alkoholfreies (ohne Kaffee)', free, 50],
      ['Mittel', '🫘', 'Bohnenfreund', 'An 10 Tagen Kaffee', coffee, 10],
      ['Schwer', '🤎', 'Barista', 'An 25 Tagen Kaffee', coffee, 25],
      ['Leicht', '🧊', 'Cooler Kopf', 'Treffen mit Alkoholfreiem (ohne Kaffee)', having('Alkoholfrei'), 1],
      ['Mittel', '🕊️', 'Friedensstifter', 'Treffen mit Alkoholfreiem an 10 Tagen (ohne Kaffee)', having('Alkoholfrei'), 10],
      ['Schwer', '🛕', 'Zen-Meister', 'Treffen mit Alkoholfreiem an 25 Tagen (ohne Kaffee)', having('Alkoholfrei'), 25],
      ['Mittel', '🐬', 'Delfin', 'An 15 Tagen Alkoholfreies (ohne Kaffee)', free, 15],
      ['Schwer', '🐳', 'Blauwal', 'An 35 Tagen Alkoholfreies (ohne Kaffee)', free, 35],
      ['Mittel', '🍪', 'Kaffeetanten-Chef', 'An 15 Tagen Kaffee', coffee, 15],
      ['Schwer', '🌋', 'Koffeinvulkan', 'An 35 Tagen Kaffee', coffee, 35],
    ],
    'Kalender': [
      ['Leicht', '🛌', 'Frühschopper', 'Treffen an irgendeinem Sonntag', on((d) => d.getDay() === 0), 1],
      ['Mittel', '📅', 'Wochenarbeiter', 'Treffen an jedem Wochentag', weekdays, 7],
      ['Leicht', '🌸', 'Frühlingsbote', 'Treffen im März, April oder Mai', on((d) => d.getMonth() >= 2 && d.getMonth() <= 4), 1],
      ['Leicht', '☀️', 'Sommerschwärmer', 'Treffen im Juni, Juli oder August', on((d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍂', 'Laubfeger', 'Treffen im September, Oktober oder November', on((d) => d.getMonth() >= 8 && d.getMonth() <= 10), 1],
      ['Leicht', '❄️', 'Winterharter', 'Treffen im Dezember, Januar oder Februar', on((d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Schwer', '🗓️', 'Jahresrundläufer', 'Treffen in jedem der zwölf Monate', months, 12],
      ['Mittel', '🎆', 'Silvesterfeuerwerker', 'Treffen am 31. Dezember', on((d) => d.getMonth() === 11 && d.getDate() === 31), 1],
      ['Leicht', '🌙', 'Blaumacher', 'Treffen an irgendeinem Montag', on((d) => d.getDay() === 1), 1],
      ['Leicht', '🔥', 'Dienstagsheld', 'Treffen an irgendeinem Dienstag', on((d) => d.getDay() === 2), 1],
      ['Leicht', '🐪', 'Bergsteiger', 'Treffen an irgendeinem Mittwoch', on((d) => d.getDay() === 3), 1],
      ['Leicht', '⚡', 'Frühstarter', 'Treffen an irgendeinem Donnerstag', on((d) => d.getDay() === 4), 1],
      ['Leicht', '🕺', 'Freitagsfeierer', 'Treffen an irgendeinem Freitag', on((d) => d.getDay() === 5), 1],
      ['Leicht', '💃', 'Samstagstänzer', 'Treffen an irgendeinem Samstag', on((d) => d.getDay() === 6), 1],
      ['Mittel', '⏳', 'Wiederholungstäter', 'Treffen in zwei verschiedenen Kalenderjahren', years, 2],
      ['Schwer', '⌛', 'Veteran', 'Treffen in drei verschiedenen Kalenderjahren', years, 3],
      ['Schwer', '🗽', 'Denkmalinhaber', 'Treffen in fünf verschiedenen Kalenderjahren', years, 5],
      ['Leicht', '🌓', 'Quartalsfreund', 'Treffen in 3 verschiedenen Monaten', months, 3],
      ['Mittel', '🌗', 'Halbjahresheld', 'Treffen in 6 verschiedenen Monaten', months, 6],
      ['Schwer', '🌕', 'Dreivierteljahrheld', 'Treffen in 9 verschiedenen Monaten', months, 9],
      ['Leicht', '🔺', 'Dreitagewöchner', 'Treffen an 3 verschiedenen Wochentagen', weekdays, 3],
      ['Mittel', '💼', 'Fünftagewöchner', 'Treffen an 5 verschiedenen Wochentagen', weekdays, 5],
    ],
    'Unterwegs': [
      ['Leicht', '🚲', 'Ausflügler', 'Eintrag 5 km von zu Hause', farthest, 5],
      ['Mittel', '🚆', 'Tagesreisender', 'Eintrag 50 km von zu Hause', farthest, 50],
      ['Mittel', '🚗', 'Roadtripper', 'Eintrag 200 km von zu Hause', farthest, 200],
      ['Schwer', '🏝️', 'Fernreisender', 'Eintrag 1000 km von zu Hause', farthest, 1000],
      ['Leicht', '🚏', 'Tapetenwechsler', 'Einträge in zwei Gegenden (je 10+ km Abstand)', areas, 2],
      ['Mittel', '⛺', 'Wandervogel', 'Einträge in fünf Gegenden (je 10+ km Abstand)', areas, 5],
      ['Schwer', '🧳', 'Tourneestar', 'Einträge in zehn Gegenden (je 10+ km Abstand)', areas, 10],
      ['Leicht', '🥾', 'Wandersmann', 'Einträge in 3 Gegenden (je 10+ km Abstand)', areas, 3],
      ['Mittel', '🛵', 'Rollerfahrer', 'Einträge in 7 Gegenden (je 10+ km Abstand)', areas, 7],
      ['Leicht', '🛴', 'Vorortler', 'Eintrag 10 km von zu Hause', farthest, 10],
      ['Mittel', '🚌', 'Fernbusfahrer', 'Eintrag 100 km von zu Hause', farthest, 100],
      ['Schwer', '🛳️', 'Kapitän', 'Eintrag 500 km von zu Hause', farthest, 500],
    ],
    'Monate': [
      ['Leicht', '⛄', 'Januarheld', 'Treffen im Januar', on((d) => d.getMonth() === 0), 1],
      ['Leicht', '🎭', 'Faschingsnarr', 'Treffen im Februar', on((d) => d.getMonth() === 1), 1],
      ['Leicht', '🌷', 'Märzhase', 'Treffen im März', on((d) => d.getMonth() === 2), 1],
      ['Leicht', '🐣', 'Aprilnarr', 'Treffen im April', on((d) => d.getMonth() === 3), 1],
      ['Leicht', '🐝', 'Maibock', 'Treffen im Mai', on((d) => d.getMonth() === 4), 1],
      ['Leicht', '🍓', 'Erdbeerpflücker', 'Treffen im Juni', on((d) => d.getMonth() === 5), 1],
      ['Leicht', '🏖️', 'Hitzkopf', 'Treffen im Juli', on((d) => d.getMonth() === 6), 1],
      ['Leicht', '🌻', 'Sonnenanbeter', 'Treffen im August', on((d) => d.getMonth() === 7), 1],
      ['Leicht', '🌾', 'Erntehelfer', 'Treffen im September', on((d) => d.getMonth() === 8), 1],
      ['Leicht', '🥨', 'Wiesngänger', 'Treffen im Oktober', on((d) => d.getMonth() === 9), 1],
      ['Leicht', '🌫️', 'Nebelwanderer', 'Treffen im November', on((d) => d.getMonth() === 10), 1],
      ['Leicht', '🎄', 'Wichtel', 'Treffen im Dezember', on((d) => d.getMonth() === 11), 1],
    ],
    'Feiertage': [
      ['Mittel', '🥳', 'Neujahrsbegrüßer', 'Treffen am 1. Januar', date(1, 1), 1],
      ['Mittel', '💘', 'Herzensbrecher', 'Treffen am 14. Februar (Valentinstag)', date(2, 14), 1],
      ['Mittel', '🛒', 'Bollerwagenfahrer', 'Treffen am Vatertag (Christi Himmelfahrt)', on((d) => isAscensionDay(d)), 1],
      ['Mittel', '📜', 'Braumeister', 'Treffen am Tag des Bieres (23. April)', date(4, 23), 1],
      ['Mittel', '🧹', 'Maitänzer', 'Treffen am 30. April', date(4, 30), 1],
      ['Mittel', '🥐', 'Kaffeefeierer', 'Treffen am Tag des Kaffees (1. Oktober)', date(10, 1), 1],
      ['Mittel', '🇪🇺', 'Einheitsstifter', 'Treffen am 3. Oktober', date(10, 3), 1],
      ['Mittel', '🎃', 'Gruselgast', 'Treffen am 31. Oktober (Halloween)', date(10, 31), 1],
      ['Mittel', '🤡', 'Jeck', 'Treffen am 11.11.', date(11, 11), 1],
      ['Mittel', '🎅', 'Nikolaus', 'Treffen am 6. Dezember (Nikolaus)', date(12, 6), 1],
      ['Mittel', '🎁', 'Christkind', 'Treffen am 24. Dezember (Heiligabend)', date(12, 24), 1],
      ['Mittel', '🐈‍⬛', 'Glückspilz', 'Treffen an einem Freitag, dem 13.', on((d) => d.getDay() === 5 && d.getDate() === 13), 1],
      ['Mittel', '🤹', 'Funkenmariechen', 'Treffen am Rosenmontag', on((d) => fromEaster(d) === -48), 1],
      ['Mittel', '👺', 'Kehrausnarr', 'Treffen am Faschingsdienstag', on((d) => fromEaster(d) === -47), 1],
      ['Mittel', '🐋', 'Büßer', 'Treffen an Aschermittwoch', on((d) => fromEaster(d) === -46), 1],
      ['Mittel', '🐠', 'Freitagsfischer', 'Treffen am Karfreitag', on((d) => fromEaster(d) === -2), 1],
      ['Mittel', '🥚', 'Eiersucher', 'Treffen am Ostersonntag', on((d) => fromEaster(d) === 0), 1],
      ['Mittel', '🐇', 'Osterhase', 'Treffen am Ostermontag', on((d) => fromEaster(d) === 1), 1],
      ['Mittel', '🦭', 'Feuerredner', 'Treffen am Pfingstsonntag', on((d) => fromEaster(d) === 49), 1],
      ['Mittel', '🐂', 'Pfingstochse', 'Treffen am Pfingstmontag', on((d) => fromEaster(d) === 50), 1],
      ['Mittel', '🐡', 'Prozessionsgast', 'Treffen am Fronleichnam', on((d) => fromEaster(d) === 60), 1],
      ['Mittel', '💐', 'Mamas Liebling', 'Treffen am Muttertag', on((d) => d.getMonth() === 4 && d.getDay() === 0 && d.getDate() >= 8 && d.getDate() <= 14), 1],
      ['Mittel', '🦈', 'Kerzenanzünder', 'Treffen am 1. Advent', on((d) => advent(d) === 1), 1],
      ['Mittel', '🐙', 'Lichterfreund', 'Treffen am 2. Advent', on((d) => advent(d) === 2), 1],
      ['Mittel', '🏮', 'Adventskranzbinder', 'Treffen am 3. Advent', on((d) => advent(d) === 3), 1],
      ['Mittel', '🐚', 'Weihnachtsvorbote', 'Treffen am 4. Advent', on((d) => advent(d) === 4), 1],
      ['Mittel', '🦀', 'Sternsinger', 'Treffen am 6. Januar (Dreikönig)', date(1, 6), 1],
      ['Mittel', '🦫', 'Murmeltierwecker', 'Treffen am 2. Februar (Murmeltiertag)', date(2, 2), 1],
      ['Mittel', '🦞', 'Rosenkavalier', 'Treffen am 8. März (Frauentag)', date(3, 8), 1],
      ['Mittel', '🥧', 'Pi-Professor', 'Treffen am 14. März (Pi-Tag)', date(3, 14), 1],
      ['Mittel', '☘', 'Kleeblattfinder', 'Treffen am 17. März (St. Patrick’s Day)', date(3, 17), 1],
      ['Mittel', '🦐', 'Frühlingserwecker', 'Treffen am 20. März (Frühlingsanfang)', date(3, 20), 1],
      ['Mittel', '🃏', 'Scherzkeks', 'Treffen am 1. April (Tag der Scherze)', date(4, 1), 1],
      ['Mittel', '🦪', 'Gewerkschaftsführer', 'Treffen am 1. Mai (Tag der Arbeit)', date(5, 1), 1],
      ['Mittel', '🌌', 'Sternenkrieger', 'Treffen am 4. Mai (Sternenkriegertag)', date(5, 4), 1],
      ['Mittel', '🦆', 'Entendompteur', 'Treffen am 9. Juni (Tag der Ente)', date(6, 9), 1],
      ['Mittel', '🦋', 'Sonnenwendfeierer', 'Treffen am 21. Juni (Sommeranfang)', date(6, 21), 1],
      ['Mittel', '🐛', 'Feuerhüter', 'Treffen am 24. Juni (Johannistag)', date(6, 24), 1],
      ['Mittel', '🐜', 'Glücksritter', 'Treffen am 7. Juli', date(7, 7), 1],
      ['Mittel', '♾', 'Unendlich Durstiger', 'Treffen am 8. August', date(8, 8), 1],
      ['Mittel', '🐞', 'Rumkugelrollerin', 'Treffen am 16. August (Tag des Rums)', date(8, 16), 1],
      ['Mittel', '🐈', 'Neunlebiger', 'Treffen am 9. September', date(9, 9), 1],
      ['Mittel', '🦗', 'Käptn Seebär', 'Treffen am 19. September (Piratentag)', date(9, 19), 1],
      ['Mittel', '🍁', 'Laubsammler', 'Treffen am 22. September (Herbstanfang)', date(9, 22), 1],
      ['Mittel', '🕷', 'Scheinheiliger', 'Treffen am 1. November (Allerheiligen)', date(11, 1), 1],
      ['Mittel', '🕸', 'Mauerspecht', 'Treffen am 9. November (Mauerfall)', date(11, 9), 1],
      ['Mittel', '🦂', 'Laternenträger', 'Treffen am 10. November (Martinstag)', date(11, 10), 1],
      ['Mittel', '☃', 'Schneemannbauer', 'Treffen am 21. Dezember (Winteranfang)', date(12, 21), 1],
      ['Mittel', '🦟', 'Bratenmeister', 'Treffen am 25. Dezember (1. Weihnachtstag)', date(12, 25), 1],
      ['Mittel', '🦠', 'Geschenkeauspacker', 'Treffen am 26. Dezember (2. Weihnachtstag)', date(12, 26), 1],
      ['Mittel', '💮', 'Paschkönig', 'Treffen am 3. März', date(3, 3), 1],
      ['Mittel', '🏵', 'Zwillingsforscher', 'Treffen am 22. Februar', date(2, 22), 1],
      ['Mittel', '🧮', 'Dutzendfreund', 'Treffen am 12. Dezember', date(12, 12), 1],
      ['Mittel', '🖐', 'Abklatscher', 'Treffen am 5. Mai', date(5, 5), 1],
      ['Mittel', '🔟', 'Zehnerkarteninhaber', 'Treffen am 10. Oktober', date(10, 10), 1],
      ['Mittel', '🥀', 'Kräutersegner', 'Treffen am 15. August (Mariä Himmelfahrt)', date(8, 15), 1],
      ['Mittel', '🍄', 'Hexenmeister', 'Treffen am 31. Juli (Tag der Zauberei)', date(7, 31), 1],
      ['Mittel', '🍌', 'Glastourist', 'Treffen am 27. September (Welttourismustag)', date(9, 27), 1],
    ],
    'Profil': [
      ['Leicht', '🖼️', 'Gesichtszeiger', 'Ein eigenes Profilbild eingestellt', filled[0], 1],
      ['Leicht', '📏', 'Maßnehmer', 'Deine Körperdaten ausgefüllt', filled[1], 1],
      ['Leicht', '🏗️', 'Häuslebauer', 'Dein Zuhause unter „Meine Orte“ festgelegt', filled[2], 1],
      ['Leicht', '🚩', 'Ortsstifter', 'Einen eigenen Ort unter „Meine Orte“ angelegt', filled[3], 1],
      ['Leicht', '🧷', 'Kontaktknüpfer', 'Den ersten Freund hinzugefügt', filled[4], 1],
      ['Mittel', '🪪', 'Musterschüler', 'Bild, Körperdaten, Zuhause, Ort und Freund', filled.reduce((a, b) => a + b), 5],
      ['Leicht', '🏷️', 'Ortssammler', '3 eigene Orte unter „Meine Orte“ angelegt', facts?.spots ?? 0, 3],
      ['Mittel', '🗾', 'Reviermarkierer', '5 eigene Orte unter „Meine Orte“ angelegt', facts?.spots ?? 0, 5],
      ['Leicht', '📒', 'Telefonjoker', '3 Freunde in deiner Liste', facts?.friends ?? 0, 3],
      ['Leicht', '📿', 'Schmuckträger', 'Ein Abzeichen am Namen getragen', facts?.wears ? 1 : 0, 1],
    ],
    'Tadel': [
      ['Leicht', '🫥', 'Sockenschleicher', '1-mal ohne ein Wort abgehauen (von Freunden gemeldet)', facts?.zimmermann ?? 0, 1],
      ['Leicht', '💨', 'Schleichschüler', '3-mal ohne ein Wort abgehauen (von Freunden gemeldet)', facts?.zimmermann ?? 0, 3],
      ['Mittel', '🪚', 'Schattenläufer', '5-mal ohne ein Wort abgehauen (von Freunden gemeldet)', facts?.zimmermann ?? 0, 5],
      ['Mittel', '🪜', 'Ninja', '10-mal ohne ein Wort abgehauen (von Freunden gemeldet)', facts?.zimmermann ?? 0, 10],
      ['Schwer', '🧰', 'Ninjameister', '15-mal ohne ein Wort abgehauen (von Freunden gemeldet)', facts?.zimmermann ?? 0, 15],
      ['Schwer', '👻', 'Phantom', '25-mal ohne ein Wort abgehauen (von Freunden gemeldet)', facts?.zimmermann ?? 0, 25],
      ['Schwer', '🥷', 'Zimmermann', '50-mal ohne ein Wort abgehauen (von Freunden gemeldet)', facts?.zimmermann ?? 0, 50],
      ['Leicht', '👆', 'Ermahner', '1-mal getadelt (je Freund einmal am Tag)', facts?.scoldsGiven ?? 0, 1],
      ['Mittel', '🧐', 'Oberlehrer', '10-mal getadelt (je Freund einmal am Tag)', facts?.scoldsGiven ?? 0, 10],
      ['Schwer', '👮', 'Sittenwächter', '50-mal getadelt (je Freund einmal am Tag)', facts?.scoldsGiven ?? 0, 50],
      ['Leicht', '🙈', 'Vergesser', '1-mal getadelt worden (je Freund einmal am Tag)', facts?.scoldsGot ?? 0, 1],
      ['Mittel', '🐌', 'Trödler', '10-mal getadelt worden (je Freund einmal am Tag)', facts?.scoldsGot ?? 0, 10],
      ['Schwer', '🦥', 'Dauerschläfer', '50-mal getadelt worden (je Freund einmal am Tag)', facts?.scoldsGot ?? 0, 50],
      ['Leicht', '☝️', 'Zeigefingerheber', '5-mal getadelt (je Freund einmal am Tag)', facts?.scoldsGiven ?? 0, 5],
      ['Mittel', '🎓', 'Lehrmeister', '25-mal getadelt (je Freund einmal am Tag)', facts?.scoldsGiven ?? 0, 25],
      ['Leicht', '😴', 'Schlafmütze', '5-mal getadelt worden (je Freund einmal am Tag)', facts?.scoldsGot ?? 0, 5],
      ['Mittel', '🐢', 'Schildkröte', '25-mal getadelt worden (je Freund einmal am Tag)', facts?.scoldsGot ?? 0, 25],
      ['Leicht', '🫵', 'Bummelant', '5-mal als zu spät getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.late ?? 0, 5],
      ['Mittel', '🕰️', 'Großbummelant', '25-mal als zu spät getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.late ?? 0, 25],
      ['Schwer', '🐻‍❄️', 'Zeitverschieber', '50-mal als zu spät getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.late ?? 0, 50],
      ['Leicht', '💺', 'Versetzer', '5-mal als nicht aufgetaucht getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.noshow ?? 0, 5],
      ['Mittel', '📴', 'Unsichtbarer', '25-mal als nicht aufgetaucht getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.noshow ?? 0, 25],
      ['Schwer', '🕵️', 'Phantombildmodell', '50-mal als nicht aufgetaucht getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.noshow ?? 0, 50],
      ['Leicht', '📵', 'Funkstiller', '5-mal fürs Nichtmelden getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.silent ?? 0, 5],
      ['Mittel', '🙅', 'Einsiedler', '25-mal fürs Nichtmelden getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.silent ?? 0, 25],
      ['Schwer', '🧜', 'Tiefseetaucher', '50-mal fürs Nichtmelden getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.silent ?? 0, 50],
      ['Leicht', '🤙', 'Sofakartoffel', '5-mal fürs Zuhausebleiben getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.home ?? 0, 5],
      ['Mittel', '🫷', 'Couchkönig', '25-mal fürs Zuhausebleiben getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.home ?? 0, 25],
      ['Schwer', '🩴', 'Schlappenkaiser', '50-mal fürs Zuhausebleiben getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.home ?? 0, 50],
      ['Leicht', '📱', 'Bildschirmgucker', '5-mal fürs Handygucken getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.phone ?? 0, 5],
      ['Mittel', '🤳', 'Daumenakrobat', '25-mal fürs Handygucken getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.phone ?? 0, 25],
      ['Schwer', '📡', 'Funkmastumarmer', '50-mal fürs Handygucken getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.phone ?? 0, 50],
      ['Leicht', '📢', 'Sprücheklopfer', '5-mal für den verfehlten Plan getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.plan ?? 0, 5],
      ['Mittel', '🤥', 'Lügenbaron', '25-mal für den verfehlten Plan getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.plan ?? 0, 25],
      ['Schwer', '🤹‍♂️', 'Ausredenakrobat', '50-mal für den verfehlten Plan getadelt worden (je Freund einmal am Tag)', facts?.whyGot?.plan ?? 0, 50],
      ['Mittel', '🪫', 'Oberrichter', 'Jeden der sieben Tadelgründe einmal verteilt', facts?.reasonsGiven ?? 0, 7],
      ['Schwer', '🪃', 'Sündenbock', 'Jeden der sieben Tadelgründe einmal abbekommen', Object.keys(facts?.whyGot ?? {}).length, 7],
    ],
    'Besonderes': [
      ['Mittel', '🫗', 'Wasserträger', 'An 10 Tagen auch Wasser getrunken', watered, 10],
      ['Mittel', '🚘', 'Fahrer', 'An 5 Tagen Treffen nur mit Alkoholfreiem (ohne Kaffee)', sober, 5],
      ['Mittel', '🛂', 'Landstreicher', 'Einträge in fünf Gegenden (je 50+ km Abstand)', regions, 5],
      ['Schwer', '🎑', 'Länderbummler', 'Einträge in zehn Gegenden (je 50+ km Abstand)', regions, 10],
      ['Schwer', '🎂', 'Jubilar', 'Seit einem Jahr dabei: 365 Tage nach deinem ersten Eintrag', age, 365],
      ['Mittel', '🤗', 'Türsteher', '10-mal „Dein Bier wartet“ gesagt (je Freund einmal am Tag)', facts?.hosted ?? 0, 10],
      ['Schwer', '🧩', 'Stammrundenchef', 'Vier Wochen hintereinander denselben Freund getroffen', round, 4],
      ['Leicht', '🐤', 'Eingewöhnter', 'Seit 30 Tagen dabei', age, 30],
      ['Mittel', '🌲', 'Angewachsener', 'Seit 90 Tagen dabei', age, 90],
      ['Mittel', '🏵️', 'Alter Hase', 'Seit 180 Tagen dabei', age, 180],
      ['Leicht', '🚿', 'Erfrischter', 'An einem Tag auch Wasser getrunken', watered, 1],
      ['Leicht', '🫙', 'Flaschenträger', 'An 3 Tagen auch Wasser getrunken', watered, 3],
      ['Leicht', '🚦', 'Grüne-Welle-Surfer', 'Treffen nur mit Alkoholfreiem (ohne Kaffee)', sober, 1],
      ['Schwer', '🛞', 'Chauffeur', 'An 15 Tagen Treffen nur mit Alkoholfreiem (ohne Kaffee)', sober, 15],
      ['Leicht', '🔂', 'Doppelpacker', 'Zwei Wochen hintereinander denselben Freund getroffen', round, 2],
      ['Schwer', '🔁', 'Dauerbrenner', 'Acht Wochen hintereinander denselben Freund getroffen', round, 8],
      ['Leicht', '🚉', 'Umsteiger', 'Einträge in 2 Gegenden (je 50+ km Abstand)', regions, 2],
      ['Leicht', '🫱', 'Hereinrufer', 'Einmal „Dein Bier wartet“ gesagt', facts?.hosted ?? 0, 1],
      ['Schwer', '🎫', 'Einlasschef', '25-mal „Dein Bier wartet“ gesagt (je Freund einmal am Tag)', facts?.hosted ?? 0, 25],
      ['Schwer', '🎟️', 'Vollhausmeister', '50-mal „Dein Bier wartet“ gesagt (je Freund einmal am Tag)', facts?.hosted ?? 0, 50],
    ],
    'Pausen': [
      ['Leicht', '🌬️', 'Durchatmer', '3 Tage ohne Eintrag', pause, 3],
      ['Leicht', '🧘', 'Wochenpausierer', '7 Tage ohne Eintrag', pause, 7],
      ['Mittel', '🫀', 'Leberschoner', '14 Tage ohne Eintrag', pause, 14],
      ['Mittel', '🌵', 'Trockenleger', '30 Tage ohne Eintrag', pause, 30],
      ['Schwer', '🪷', 'Klostergänger', '60 Tage ohne Eintrag', pause, 60],
      ['Schwer', '🏕️', 'Aussteiger', '100 Tage ohne Eintrag', pause, 100],
      ['Schwer', '🪨', 'Standhafter', '180 Tage ohne Eintrag', pause, 180],
      ['Leicht', '🍃', 'Frischluftfan', '5 Tage ohne Eintrag', pause, 5],
      ['Mittel', '🌿', 'Kräuterbeetpfleger', '21 Tage ohne Eintrag', pause, 21],
      ['Mittel', '🏜️', 'Wüstenwanderer', '45 Tage ohne Eintrag', pause, 45],
      ['Schwer', '🧗‍♀️', 'Gipfelstürmer', '90 Tage ohne Eintrag', pause, 90],
    ],
    'Tageszeit': [
      ['Leicht', '🥪', 'Mittagspäusler', 'Treffen zwischen 11 und 14 Uhr', on((d) => d.getHours() >= 11 && d.getHours() < 14), 1],
      ['Leicht', '🌆', 'Feierabendheld', 'Treffen zwischen 17 und 19 Uhr an einem Werktag', on((d) => d.getDay() % 6 !== 0 && d.getHours() >= 17 && d.getHours() < 19), 1],
      ['Leicht', '🌅', 'Frühaufsteher', 'Einmal „Kaffee“ zwischen 5 und 10 Uhr eingetragen', log.filter((e) => e.drink === 'Kaffee' && new Date(e.at).getHours() >= 5 && new Date(e.at).getHours() < 10).length, 1],
    ],
  };

  const kept = new Set(facts?.kept);
  const all = Object.entries(categories).flatMap(([category, rows]) =>
    rows.map(([level, icon, title, goal, count, need]) => {
      const { have, opens } = typeof count === 'number' ? { have: count, opens: undefined } : count;
      return { icon, title: t(title), goal: t(goal), have: kept.has(icon) ? need : Math.min(have, need), need, level: t(level), category: t(NAMES[MERGED[category] ?? category] ?? MERGED[category] ?? category), series: seriesOf(category, goal, need), group: groupOf(category, goal), opens, rarity: BASE[level], color: '', raw: level };
    }));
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
// The badge whose name is worn and, if chosen, the one the effect comes from.
export const MAX_WORN = 2;
/**
 * An effect that no level of the badge stands for travels behind the icons as `#`, the colour, how it was
 * reached (level, age or points) and `*` if it was not chosen by hand. Older versions skip it.
 */
export const effectToken = (rarity: number, way: 'level' | 'age' | 'points', auto: boolean) => `#${rarity}${way[0]}${auto ? '*' : ''}`;
export const readToken = (icons?: string[]) => {
  const m = icons?.map((i) => /^#([0-6])([lap])(\*?)$/.exec(i)).find(Boolean);
  return m ? { rarity: Number(m[1]), way: ({ l: 'level', a: 'age', p: 'points' } as const)[m[2] as 'l' | 'a' | 'p'], auto: !!m[3] } : undefined;
};
/** The animation, where it was chosen apart from the colour: `!` and the colour it belongs to. Older versions skip it. */
export const readScene = (icons?: string[]) => {
  const m = icons?.map((i) => /^!([0-6])$/.exec(i)).find(Boolean);
  return m ? Number(m[1]) : undefined;
};
/** Only known badges, and at most one valid effect and animation behind them. */
export const wornIcons = (v: unknown): string[] => {
  if (!Array.isArray(v)) return [];
  const list = v.filter((i): i is string => typeof i === 'string');
  const icons = list.filter((i) => BADGE_ICONS.has(i)).slice(0, MAX_WORN);
  const token = list.find((i) => readToken([i]));
  const scene = list.find((i) => readScene([i]) !== undefined);
  return icons.length ? [...icons, ...(token ? [token] : []), ...(scene ? [scene] : [])] : icons;
};
/** The worn badge with its name, e.g. "🤝 Angestoßen", and a mark if its effect came by age or points. */
export const wornLabel = (icons?: string[]) => {
  const badge = icons?.[0] ? badges([]).find((b) => b.icon === icons[0]) : undefined;
  const way = finest(icons)?.way;
  return badge ? `${badge.icon} ${badge.title}${way === 'age' ? ' ⏳' : way === 'points' ? ' 💎' : ''}` : '';
};
/**
 * Where the looks come from: the effect reached by age or points, the level chosen for it, else the
 * rarest level of the worn one's series that the wearer has. So an older name can be worn with a finer effect.
 */
export const finest = (icons?: string[], unlocked: string[] = []) => {
  const looks = colourOf(icons, unlocked);
  return looks && { ...looks, scene: readScene(icons) };
};
const colourOf = (icons?: string[], unlocked: string[] = []): { rarity: number; color: string; icon: string; way?: 'age' | 'points' } | undefined => {
  const worn = icons?.[0] ? known.find((b) => b.icon === icons[0]) : undefined;
  if (!worn) return undefined;
  const series = known.filter((b) => b.series === worn.series);
  const token = readToken(icons);
  // Only what is above the whole series can come from age or points, whatever a friend's app sends.
  const above = !!token && series.every((b) => b.rarity < token.rarity);
  if (token && above === (token.way !== 'level')) return { rarity: token.rarity, color: COLORS[token.rarity], icon: worn.icon, way: token.way === 'level' ? undefined : token.way };
  const chosen = series.find((b) => b.icon === icons?.[1]);
  if (chosen) return chosen;
  return series.filter((b) => unlocked.includes(b.icon)).reduce((best, b) => (b.rarity > best.rarity ? b : best), worn);
};
/** The colour of the worn badge, so that others see how rare it is. White takes the text colour: on a light theme it could not be read. */
export const wornColor = (icons?: string[], unlocked?: string[]) => {
  const badge = finest(icons, unlocked);
  return badge && badge.rarity > 0 ? badge.color : undefined;
};
/** A worn badge also dresses up the whole card of its wearer. */
export const wornEffect = (icons?: string[], unlocked?: string[]) => {
  const badge = finest(icons, unlocked);
  return badge ? { rarity: badge.rarity, color: badge.color, scene: badge.scene } : undefined;
};
/** What the wearer did for it, and how they came by its effect. */
export const wornStory = (icons?: string[], unlocked?: string[]) => {
  const all = badges([]);
  const badge = icons?.[0] ? all.find((b) => b.icon === icons[0]) : undefined;
  if (!badge) return undefined;
  const looks = finest(icons, unlocked)!;
  const effect =
    looks.way === 'age' ? t('⏳ Effekt mit der Zeit verdient: durch Besitzen und Tragen')
    : looks.way === 'points' ? t('💎 Effekt mit Punkten veredelt')
    : looks.icon !== badge.icon ? t('Effekt: erreicht mit {name}', { name: all.find((b) => b.icon === looks.icon)!.title })
    : '';
  return { title: `${badge.icon} ${badge.title}`, text: [badge.goal, `${badge.level} · ${badge.category}`, effect].filter(Boolean).join('\n') };
};
