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

/** First and last levels that are worded differently, with the wording of the series they belong to. */
const WORDED: Record<string, string> = {
  'Den ersten Freund hinzugefügt': '# Freunde in deiner Liste',
  'Einen eigenen Ort unter „Meine Orte“ angelegt': '# eigene Orte unter „Meine Orte“ angelegt',
  'Ein Treffen bei dir zu Hause': 'An # Tagen Freunde bei dir zu Hause getroffen',
  'An einem Tag „Kaffee“ eingetragen': 'An # Tagen „Kaffee“ eingetragen',
  'An 1 Tag etwas Alkoholfreies eingetragen (Kaffee zählt nicht)': 'An # Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)',
  'An einem Tag neben einem anderen Getränk auch Wasser eingetragen': 'An # Tagen neben einem anderen Getränk auch Wasser eingetragen',
  'Ein Treffen, bei dem du nur Alkoholfreies hattest (Kaffee zählt nicht)': 'An # Tagen bei Treffen nur Alkoholfreies gehabt (Kaffee zählt nicht)',
  'Einmal „Dein Bier wartet“ gesagt': '# „Dein Bier wartet“ gesagt (je Freund zählt einmal am Tag)',
  'Seit einem Jahr dabei: 365 Tage nach deinem ersten Eintrag': 'Seit # Tagen dabei',
  'Jeden Wochentag mindestens ein Treffen, egal in welcher Woche, Pausen sind erlaubt': 'Treffen an # verschiedenen Wochentagen',
  'In jedem der zwölf Monate ein Treffen, egal in welchem Jahr': 'Treffen in # verschiedenen Monaten',
};

/** Goals that differ only in the number are levels of one series. */
const seriesOf = (category: string, goal: string, need: number) => {
  // "A meetup with Pils" is the first step towards "Pils on 5 days".
  const first = goal.match(/^Ein Treffen, bei dem du (?!nur )(.+?) eingetragen hast( \(Kaffee zählt nicht\))?$/);
  const text = WORDED[goal] ?? (first ? `An # Tagen ${first[1]} bei einem Treffen eingetragen${first[2] ?? ''}` : goal);
  return `${category}|${text.replace(/, eigene zählen mit/, '').replace(new RegExp(`\\b${need}(?![\\d:.]| km oder mehr)(-mal)?`, 'g'), '#').replace(WORDS, '#').replace(/fünfmal|zehnmal/g, '#mal')}`;
};

/** Which badges do the same thing at another time or with another drink. */
const groupOf = (category: string, goal: string) => {
  if (category === 'Monate' || category === 'Feiertage' || category === 'Sommer und Winter') return category;
  if (category === 'Stundenplan' && /^Ein Treffen zwischen \d+ und \d+ Uhr$/.test(goal)) return 'hours';
  if (category === 'Kalender' && goal.includes('an irgendeinem ')) return 'weekdays';
  if (category === 'Kalender' && /^Ein Treffen im \S+, \S+ oder /.test(goal)) return 'seasons';
  if (category === 'Getränk und Ort' && goal.endsWith(' bei dir zu Hause eingetragen')) return 'home';
  if (category === 'Getränk und Ort' && goal.endsWith(' 100 km von zu Hause eingetragen')) return 'far';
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
      ['Mittel', '🎺', 'Fanfarenbläser', 'An 35 Tagen Freunde getroffen', met.length, 35],
      ['Schwer', '🎖️', 'Ehrengast', 'An 75 Tagen Freunde getroffen', met.length, 75],
      ['Schwer', '🏺', 'Antiquar', 'An 150 Tagen Freunde getroffen', met.length, 150],
      ['Mittel', '🀄', 'Skatbruder', 'Ein Treffen, bei dem vier Freunde gleichzeitig dabei sind', biggest, 4],
      ['Mittel', '🎳', 'Kegelbruder', 'Ein Treffen, bei dem sechs Freunde gleichzeitig dabei sind', biggest, 6],
      ['Schwer', '🧙', 'Schneewittchen', 'Ein Treffen, bei dem sieben Freunde gleichzeitig dabei sind', biggest, 7],
      ['Schwer', '🥁', 'Tambourmajor', 'Ein Treffen, bei dem neun Freunde gleichzeitig dabei sind', biggest, 9],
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
      ['Schwer', '🌍', 'Stadtbekannter', 'Nach und nach 30 verschiedene Freunde getroffen', people, 30],
      ['Mittel', '🤜', 'Bester Kumpel', 'An 10 Tagen denselben Freund getroffen', most(friends), 10],
      ['Schwer', '💍', 'Ehepartner', 'An 50 Tagen denselben Freund getroffen', most(friends), 50],
      ['Mittel', '🔱', 'Kleeblattpfleger', 'Drei Freunde, jeden davon an mindestens fünf Tagen getroffen', atLeast(friends, 5), 3],
      ['Schwer', '🖖', 'Cliquenchef', 'Fünf Freunde, jeden davon an mindestens zehn Tagen getroffen', atLeast(friends, 10), 5],
      ['Schwer', '🤴', 'Hofstaatführer', 'Zehn Freunde, jeden davon an mindestens zehn Tagen getroffen', atLeast(friends, 10), 10],
      ['Mittel', '🐝‍⬛', 'Schwarmführer', 'Nach und nach 7 verschiedene Freunde getroffen', people, 7],
      ['Schwer', '📇', 'Adressbuchführer', 'Nach und nach 25 verschiedene Freunde getroffen', people, 25],
      ['Mittel', '🔗', 'Kettenschmied', 'An 15 Tagen denselben Freund getroffen', most(friends), 15],
      ['Schwer', '🪢', 'Seebär-Knoter', 'An 35 Tagen denselben Freund getroffen', most(friends), 35],
    ],
    'Gastgeber und Gast': [
      ['Mittel', '📣', 'Gastgeber', 'An 5 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 5],
      ['Schwer', '👑', 'Lokalpromi', 'An 25 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 25],
      ['Mittel', '🏃', 'Mitkommer', 'An 5 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 5],
      ['Schwer', '🚀', 'Dauergast', 'An 25 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 25],
      ['Mittel', '📯', 'Einlader', 'An 10 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 10],
      ['Schwer', '🏰', 'Stadtherbergsvater', 'An 50 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 50],
      ['Mittel', '👟', 'Spontaner', 'An 10 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 10],
      ['Schwer', '🛸', 'Hansdampf', 'An 50 Tagen bist du zum Check-in eines Freundes dazugekommen', guest, 50],
      ['Mittel', '⚖️', 'Ausgleicher', 'An 5 Tagen Besuch bekommen und an 5 Tagen selbst dazugekommen', Math.min(host, guest), 5],
      ['Schwer', '☯️', 'Diplomat', 'An 20 Tagen Besuch bekommen und an 20 Tagen selbst dazugekommen', Math.min(host, guest), 20],
      ['Schwer', '🕉️', 'Weltenlenker', 'An 50 Tagen Besuch bekommen und an 50 Tagen selbst dazugekommen', Math.min(host, guest), 50],
      ['Mittel', '🍽️', 'Stubenherr', 'An 15 Tagen ist ein Freund bei dir zu Hause dazugekommen', host, 15],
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
      ['Schwer', '🏙️', 'Stadtplaner', '20 Orte, jeden davon an mindestens drei Tagen besucht', atLeast(visits.map((e) => e.place), 3), 20],
      ['Leicht', '🐾', 'Spurensucher', 'Einträge an 7 Orten mit verschiedenen Namen', places, 7],
      ['Mittel', '🚵', 'Geländegänger', 'Einträge an 20 Orten mit verschiedenen Namen', places, 20],
      ['Schwer', '🦅', 'Adlerauge', 'Einträge an 35 Orten mit verschiedenen Namen', places, 35],
      ['Schwer', '📚', 'Atlasträger', 'Einträge an 75 Orten mit verschiedenen Namen', places, 75],
      ['Mittel', '🪵', 'Sitzriese', 'An 15 verschiedenen Tagen am selben Ort eingetragen', regular, 15],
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
      ['Leicht', '🔔', 'Klingelputzer', 'An 3 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 3],
      ['Schwer', '🏚️', 'Vereinswirt', 'An 15 Tagen Freunde bei dir zu Hause getroffen', visitors.length, 15],
      ['Mittel', '🕯️', 'Sofakapitän', 'Nach und nach 5 verschiedene Freunde bei dir zu Hause', guests, 5],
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
      ['Mittel', '🥂', 'Tafelmeister', 'Bei Treffen nach und nach fünf verschiedene Getränke gehabt', distinct(met.flatMap((e) => e.drinks)), 5],
      ['Mittel', '🎨', 'Farbenfreund', 'Nach und nach 7 verschiedene Getränke eingetragen, eigene zählen mit', kinds, 7],
      ['Schwer', '🗃️', 'Kartenkenner', 'Nach und nach 12 verschiedene Getränke eingetragen, eigene zählen mit', kinds, 12],
      ['Leicht', '🔀', 'Durchprobierer', 'Bei Treffen nach und nach 3 verschiedene alkoholische Sorten gehabt', spirits, 3],
      ['Mittel', '🎰', 'Sortenjäger', 'Bei Treffen nach und nach 6 verschiedene alkoholische Sorten gehabt', spirits, 6],
      ['Mittel', '🧫', 'Laborant', 'Bei Treffen nach und nach 10 verschiedene alkoholische Sorten gehabt', spirits, 10],
      ['Schwer', '🗄️', 'Barschrankbesitzer', 'Bei Treffen nach und nach 15 verschiedene alkoholische Sorten gehabt', spirits, 15],
      ['Schwer', '🏪', 'Getränkehändler', 'Bei Treffen nach und nach 20 verschiedene alkoholische Sorten gehabt', spirits, 20],
      ['Schwer', '🧠', 'Barbuchautor', 'Bei Treffen nach und nach 25 verschiedene alkoholische Sorten gehabt', spirits, 25],
      ['Leicht', '🍏', 'Dreikämpfer', 'Bei Treffen nach und nach 3 Getränkearten mit Alkohol gehabt (Bier, Wein, Schnaps …)', families, 3],
      ['Mittel', '🌶️', 'Fünfkämpfer', 'Bei Treffen nach und nach 5 Getränkearten mit Alkohol gehabt (Bier, Wein, Schnaps …)', families, 5],
      ['Schwer', '🎽', 'Zehnkämpfer', 'Bei Treffen nach und nach 7 Getränkearten mit Alkohol gehabt (Bier, Wein, Schnaps …)', families, 7],
    ],
    'Bier': [
      ['Leicht', '🍋', 'Radlerfahrer', 'Ein Treffen, bei dem du Radler eingetragen hast', having('Radler'), 1],
      ['Leicht', '🍺', 'Biertrinker', 'Ein Treffen, bei dem du Bier eingetragen hast', having('Bier'), 1],
      ['Leicht', '🌼', 'Hopfenschnupperer', 'Ein Treffen, bei dem du Pils eingetragen hast', having('Pils'), 1],
      ['Mittel', '🏅', 'Pilskenner', 'An 5 Tagen Pils bei einem Treffen eingetragen', having('Pils'), 5],
      ['Schwer', '🪣', 'Pilspapst', 'An 15 Tagen Pils bei einem Treffen eingetragen', having('Pils'), 15],
      ['Leicht', '🔆', 'Hellseher', 'Ein Treffen, bei dem du Helles eingetragen hast', having('Helles'), 1],
      ['Mittel', '🌞', 'Biergartenkind', 'An 5 Tagen Helles bei einem Treffen eingetragen', having('Helles'), 5],
      ['Schwer', '😎', 'Biergartenkaiser', 'An 15 Tagen Helles bei einem Treffen eingetragen', having('Helles'), 15],
      ['Leicht', '🥖', 'Weizenlehrling', 'Ein Treffen, bei dem du Weizen eingetragen hast', having('Weizen'), 1],
      ['Mittel', '🚜', 'Weißbierbauer', 'An 5 Tagen Weizen bei einem Treffen eingetragen', having('Weizen'), 5],
      ['Schwer', '👨‍🌾', 'Weizengraf', 'An 15 Tagen Weizen bei einem Treffen eingetragen', having('Weizen'), 15],
      ['Leicht', '🌑', 'Glas-Nachtschwärmer', 'Ein Treffen, bei dem du Dunkel eingetragen hast', having('Dunkel'), 1],
      ['Mittel', '🖤', 'Dunkelkenner', 'An 5 Tagen Dunkel bei einem Treffen eingetragen', having('Dunkel'), 5],
      ['Schwer', '🧞', 'Schattenbrauer', 'An 15 Tagen Dunkel bei einem Treffen eingetragen', having('Dunkel'), 15],
      ['Leicht', '⚫', 'Schwarzer Peter', 'Ein Treffen, bei dem du Schwarzbier eingetragen hast', having('Schwarzbier'), 1],
      ['Leicht', '🔨', 'Bockanstecher', 'Ein Treffen, bei dem du Bock eingetragen hast', having('Bock'), 1],
      ['Leicht', '⛪', 'Domspatz', 'Ein Treffen, bei dem du Kölsch / Alt eingetragen hast', having('Kölsch / Alt'), 1],
      ['Mittel', '🚣', 'Rheinschiffer', 'An 5 Tagen Kölsch / Alt bei einem Treffen eingetragen', having('Kölsch / Alt'), 5],
      ['Schwer', '⛵', 'Rheinadmiral', 'An 15 Tagen Kölsch / Alt bei einem Treffen eingetragen', having('Kölsch / Alt'), 15],
      ['Mittel', '🚴', 'Radler-Rennfahrer', 'An 5 Tagen Radler bei einem Treffen eingetragen', having('Radler'), 5],
      ['Schwer', '🚵‍♂️', 'Radler-Weltmeister', 'An 15 Tagen Radler bei einem Treffen eingetragen', having('Radler'), 15],
      ['Mittel', '🛢️', 'Fassanstecher', 'An 10 Tagen Bier bei einem Treffen eingetragen', having('Bier'), 10],
      ['Schwer', '🫐', 'Braumeister der Herzen', 'An 25 Tagen Bier bei einem Treffen eingetragen', having('Bier'), 25],
      ['Schwer', '🍈', 'Bierkönig', 'An 50 Tagen Bier bei einem Treffen eingetragen', having('Bier'), 50],
    ],
    'Wein und Sekt': [
      ['Leicht', '🍷', 'Winzerfreund', 'Ein Treffen, bei dem du Wein eingetragen hast', having('Wein'), 1],
      ['Leicht', '🤍', 'Weißweinfreund', 'Ein Treffen, bei dem du Weißwein eingetragen hast', having('Weißwein'), 1],
      ['Mittel', '🦢', 'Schwanenritter', 'An 5 Tagen Weißwein bei einem Treffen eingetragen', having('Weißwein'), 5],
      ['Schwer', '🧝', 'Weißweinfürst', 'An 15 Tagen Weißwein bei einem Treffen eingetragen', having('Weißwein'), 15],
      ['Leicht', '🥥', 'Rotweinfreund', 'Ein Treffen, bei dem du Rotwein eingetragen hast', having('Rotwein'), 1],
      ['Mittel', '🌹', 'Rotweinromantiker', 'An 5 Tagen Rotwein bei einem Treffen eingetragen', having('Rotwein'), 5],
      ['Schwer', '🧛', 'Rotweingraf', 'An 15 Tagen Rotwein bei einem Treffen eingetragen', having('Rotwein'), 15],
      ['Leicht', '🎀', 'Rosabrillenträger', 'Ein Treffen, bei dem du Rosé eingetragen hast', having('Rosé'), 1],
      ['Mittel', '🦩', 'Flamingoflüsterer', 'An 5 Tagen Rosé bei einem Treffen eingetragen', having('Rosé'), 5],
      ['Schwer', '🧚', 'Rosenblütenkönig', 'An 15 Tagen Rosé bei einem Treffen eingetragen', having('Rosé'), 15],
      ['Leicht', '🫧', 'Sprudelkopf', 'Ein Treffen, bei dem du Weinschorle eingetragen hast', having('Weinschorle'), 1],
      ['Mittel', '⛲', 'Schorlekönig', 'An 5 Tagen Weinschorle bei einem Treffen eingetragen', having('Weinschorle'), 5],
      ['Schwer', '💦', 'Spritzweltmeister', 'An 15 Tagen Weinschorle bei einem Treffen eingetragen', having('Weinschorle'), 15],
      ['Leicht', '🧣', 'Frostbeule', 'Ein Treffen, bei dem du Glühwein eingetragen hast', having('Glühwein'), 1],
      ['Mittel', '🧤', 'Budenzauberer', 'An 5 Tagen Glühwein bei einem Treffen eingetragen', having('Glühwein'), 5],
      ['Schwer', '🔮', 'Punschpatron', 'An 15 Tagen Glühwein bei einem Treffen eingetragen', having('Glühwein'), 15],
      ['Leicht', '✨', 'Perlenfischer', 'Ein Treffen, bei dem du Sekt eingetragen hast', having('Sekt'), 1],
      ['Leicht', '💅', 'Prosecco-Prinz', 'Ein Treffen, bei dem du Prosecco eingetragen hast', having('Prosecco'), 1],
      ['Mittel', '👒', 'Gartenparty-Löwe', 'An 5 Tagen Prosecco bei einem Treffen eingetragen', having('Prosecco'), 5],
      ['Schwer', '👗', 'Gartenfestfürstin', 'An 15 Tagen Prosecco bei einem Treffen eingetragen', having('Prosecco'), 15],
      ['Leicht', '💎', 'Edelschlürfer', 'Ein Treffen, bei dem du Champagner eingetragen hast', having('Champagner'), 1],
      ['Mittel', '🤵', 'Champagnerbaron', 'An 5 Tagen Champagner bei einem Treffen eingetragen', having('Champagner'), 5],
      ['Schwer', '🏆', 'Champagnerkaiser', 'An 15 Tagen Champagner bei einem Treffen eingetragen', having('Champagner'), 15],
      ['Mittel', '🍇', 'Weinleser', 'An 10 Tagen Wein bei einem Treffen eingetragen', having('Wein'), 10],
      ['Schwer', '🍍', 'Kellermeister', 'An 25 Tagen Wein bei einem Treffen eingetragen', having('Wein'), 25],
      ['Schwer', '⚜️', 'Weingott', 'An 50 Tagen Wein bei einem Treffen eingetragen', having('Wein'), 50],
      ['Mittel', '🎇', 'Korkenschütze', 'An 10 Tagen Sekt bei einem Treffen eingetragen', having('Sekt'), 10],
      ['Schwer', '🧨', 'Sprudelmeister', 'An 25 Tagen Sekt bei einem Treffen eingetragen', having('Sekt'), 25],
    ],
    'Cocktails und Longdrinks': [
      ['Leicht', '🍒', 'Schirmchensammler', 'Ein Treffen, bei dem du Cocktail eingetragen hast', having('Cocktail'), 1],
      ['Leicht', '🌴', 'Minzpflücker', 'Ein Treffen, bei dem du Mojito eingetragen hast', having('Mojito'), 1],
      ['Mittel', '🦜', 'Havanna-Tänzer', 'An 5 Tagen Mojito bei einem Treffen eingetragen', having('Mojito'), 5],
      ['Schwer', '🪅', 'Mojito-Maestro', 'An 15 Tagen Mojito bei einem Treffen eingetragen', having('Mojito'), 15],
      ['Leicht', '🥝', 'Limettenquetscher', 'Ein Treffen, bei dem du Caipirinha eingetragen hast', having('Caipirinha'), 1],
      ['Mittel', '🇧🇷', 'Strandkönig', 'An 5 Tagen Caipirinha bei einem Treffen eingetragen', having('Caipirinha'), 5],
      ['Schwer', '🪘', 'Samba-König', 'An 15 Tagen Caipirinha bei einem Treffen eingetragen', having('Caipirinha'), 15],
      ['Leicht', '🧡', 'Orangenschäler', 'Ein Treffen, bei dem du Aperol Spritz eingetragen hast', having('Aperol Spritz'), 1],
      ['Mittel', '🌇', 'Lebenskünstler', 'An 5 Tagen Aperol Spritz bei einem Treffen eingetragen', having('Aperol Spritz'), 5],
      ['Schwer', '🌉', 'Spritz-Botschafter', 'An 15 Tagen Aperol Spritz bei einem Treffen eingetragen', having('Aperol Spritz'), 15],
      ['Leicht', '📐', 'Longdrinker', 'Ein Treffen, bei dem du Longdrink eingetragen hast', having('Longdrink'), 1],
      ['Leicht', '🫒', 'Wacholderfreund', 'Ein Treffen, bei dem du Gin Tonic eingetragen hast', having('Gin Tonic'), 1],
      ['Mittel', '🎩', 'Gentleman', 'An 5 Tagen Gin Tonic bei einem Treffen eingetragen', having('Gin Tonic'), 5],
      ['Schwer', '🕴️', 'Lordsiegelbewahrer', 'An 15 Tagen Gin Tonic bei einem Treffen eingetragen', having('Gin Tonic'), 15],
      ['Leicht', '🔋', 'Energiebündel', 'Ein Treffen, bei dem du Wodka Energy eingetragen hast', having('Wodka Energy'), 1],
      ['Mittel', '🦇', 'Nachtfalter', 'An 5 Tagen Wodka Energy bei einem Treffen eingetragen', having('Wodka Energy'), 5],
      ['Schwer', '🔌', 'Dauerstromer', 'An 15 Tagen Wodka Energy bei einem Treffen eingetragen', having('Wodka Energy'), 15],
      ['Leicht', '🦑', 'Leichtmatrose', 'Ein Treffen, bei dem du Cola-Rum eingetragen hast', having('Cola-Rum'), 1],
      ['Mittel', '🏴‍☠️', 'Freibeuter', 'An 5 Tagen Cola-Rum bei einem Treffen eingetragen', having('Cola-Rum'), 5],
      ['Schwer', '⚔️', 'Piratenadmiral', 'An 15 Tagen Cola-Rum bei einem Treffen eingetragen', having('Cola-Rum'), 15],
      ['Mittel', '🥄', 'Barhocker', 'An 10 Tagen Cocktail bei einem Treffen eingetragen', having('Cocktail'), 10],
      ['Schwer', '🦚', 'Paradiesvogel', 'An 25 Tagen Cocktail bei einem Treffen eingetragen', having('Cocktail'), 25],
      ['Mittel', '🧋', 'Strohhalmprofi', 'An 10 Tagen Longdrink bei einem Treffen eingetragen', having('Longdrink'), 10],
      ['Schwer', '🎷', 'Nachtschwärmer', 'An 25 Tagen Longdrink bei einem Treffen eingetragen', having('Longdrink'), 25],
    ],
    'Schnaps und Likör': [
      ['Leicht', '🍬', 'Süßschnabel', 'Ein Treffen, bei dem du Likör eingetragen hast', having('Likör'), 1],
      ['Leicht', '🥭', 'Kräuterhexe', 'Ein Treffen, bei dem du Kräuterlikör eingetragen hast', having('Kräuterlikör'), 1],
      ['Mittel', '🦌', 'Jägermeister', 'An 5 Tagen Kräuterlikör bei einem Treffen eingetragen', having('Kräuterlikör'), 5],
      ['Schwer', '🛡️', 'Waidmannsmeister', 'An 15 Tagen Kräuterlikör bei einem Treffen eingetragen', having('Kräuterlikör'), 15],
      ['Leicht', '👅', 'Kurzentschlossener', 'Ein Treffen, bei dem du Schnaps eingetragen hast', having('Schnaps'), 1],
      ['Leicht', '🐻', 'Russischer Bär', 'Ein Treffen, bei dem du Wodka eingetragen hast', having('Wodka'), 1],
      ['Mittel', '🪆', 'Puppenspieler', 'An 5 Tagen Wodka bei einem Treffen eingetragen', having('Wodka'), 5],
      ['Schwer', '🧵', 'Strippentänzer', 'An 15 Tagen Wodka bei einem Treffen eingetragen', having('Wodka'), 15],
      ['Leicht', '🌽', 'Kornkreiszieher', 'Ein Treffen, bei dem du Korn eingetragen hast', having('Korn'), 1],
      ['Mittel', '🐓', 'Dorfgockel', 'An 5 Tagen Korn bei einem Treffen eingetragen', having('Korn'), 5],
      ['Schwer', '🛺', 'Schützenkönig', 'An 15 Tagen Korn bei einem Treffen eingetragen', having('Korn'), 15],
      ['Leicht', '🧂', 'Salzlecker', 'Ein Treffen, bei dem du Tequila eingetragen hast', having('Tequila'), 1],
      ['Mittel', '🤠', 'Sombreroträger', 'An 5 Tagen Tequila bei einem Treffen eingetragen', having('Tequila'), 5],
      ['Schwer', '🌮', 'Tequila-Sheriff', 'An 15 Tagen Tequila bei einem Treffen eingetragen', having('Tequila'), 15],
      ['Leicht', '🍑', 'Obstpflücker', 'Ein Treffen, bei dem du Obstler eingetragen hast', having('Obstler'), 1],
      ['Mittel', '🐐', 'Almhüttengast', 'An 5 Tagen Obstler bei einem Treffen eingetragen', having('Obstler'), 5],
      ['Schwer', '🚠', 'Gipfelwirt', 'An 15 Tagen Obstler bei einem Treffen eingetragen', having('Obstler'), 15],
      ['Leicht', '🪙', 'Fassverkoster', 'Ein Treffen, bei dem du Whisky eingetragen hast', having('Whisky'), 1],
      ['Mittel', '🍯', 'Honigschlecker', 'An 10 Tagen Likör bei einem Treffen eingetragen', having('Likör'), 10],
      ['Schwer', '🧁', 'Zuckerbäcker', 'An 25 Tagen Likör bei einem Treffen eingetragen', having('Likör'), 25],
      ['Mittel', '🧯', 'Feuerwehrhauptmann', 'An 10 Tagen Schnaps bei einem Treffen eingetragen', having('Schnaps'), 10],
      ['Schwer', '🐉', 'Drachentöter', 'An 25 Tagen Schnaps bei einem Treffen eingetragen', having('Schnaps'), 25],
      ['Mittel', '🏴', 'Schotte', 'An 10 Tagen Whisky bei einem Treffen eingetragen', having('Whisky'), 10],
      ['Schwer', '🦉', 'Jahrgangskenner', 'An 25 Tagen Whisky bei einem Treffen eingetragen', having('Whisky'), 25],
    ],
    'Trinkanlässe': [
      ['Leicht', '🥒', 'Adventsglüher', 'Ein Treffen mit Glühwein im Dezember', during(['Glühwein'], (d) => d.getMonth() === 11), 1],
      ['Mittel', '🧀', 'Mitternachtsanstoßer', 'Ein Treffen mit Sekt oder Champagner an Silvester oder Neujahr', during(['Sekt', 'Champagner'], (d) => (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1)), 1],
      ['Mittel', '🥜', 'Reinheitswächter', 'Ein Treffen mit Bier am Tag des Bieres (23. April)', during(['Bier'], (d) => d.getMonth() === 3 && d.getDate() === 23), 1],
      ['Leicht', '⛱️', 'Spritz-Tourist', 'Ein Treffen mit Aperol Spritz im Juni, Juli oder August', during(['Aperol Spritz'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🌰', 'Festzeltkönig', 'Ein Treffen mit Bier im September oder Oktober', during(['Bier'], (d) => d.getMonth() === 8 || d.getMonth() === 9), 1],
      ['Leicht', '🌃', 'Wochenendgenießer', 'Ein Treffen mit Bier an einem Freitag oder Samstag', during(['Bier'], (d) => d.getDay() === 5 || d.getDay() === 6), 1],
    ],
    'Serien': [
      ['Leicht', '🐫', 'Nachschlagholer', 'An 2 Tagen am Stück etwas Alkoholisches eingetragen', streak, 2],
      ['Leicht', '🎬', 'Wiederholungsprofi', 'An 3 Tagen am Stück etwas Alkoholisches eingetragen', streak, 3],
      ['Mittel', '🚂', 'Wochenarbeitstrinker', 'An 5 Tagen am Stück etwas Alkoholisches eingetragen', streak, 5],
      ['Mittel', '📆', 'Durchzecher', 'An 7 Tagen am Stück etwas Alkoholisches eingetragen', streak, 7],
      ['Schwer', '🦾', 'Langstreckenzecher', 'An 14 Tagen am Stück etwas Alkoholisches eingetragen', streak, 14],
      ['Schwer', '🚒', 'Eisenleberträger', 'An 30 Tagen am Stück etwas Alkoholisches eingetragen', streak, 30],
    ],
    'Stundenplan': [
      ['Leicht', '🕛', 'Mitternachtsritter', 'Ein Treffen zwischen 0 und 1 Uhr', when((d) => d.getHours() === 0), 1],
      ['Mittel', '🕐', 'Ein-Uhr-Poltergeist', 'Ein Treffen zwischen 1 und 2 Uhr', when((d) => d.getHours() === 1), 1],
      ['Mittel', '🕑', 'Zweite-Luft-Holer', 'Ein Treffen zwischen 2 und 3 Uhr', when((d) => d.getHours() === 2), 1],
      ['Mittel', '🕒', 'Steppenwolf', 'Ein Treffen zwischen 3 und 4 Uhr', when((d) => d.getHours() === 3), 1],
      ['Mittel', '🕓', 'Kehrausmeister', 'Ein Treffen zwischen 4 und 5 Uhr', when((d) => d.getHours() === 4), 1],
      ['Schwer', '🕔', 'Hahnenwecker', 'Ein Treffen zwischen 5 und 6 Uhr', when((d) => d.getHours() === 5), 1],
      ['Schwer', '🕕', 'Morgenröte-Jäger', 'Ein Treffen zwischen 6 und 7 Uhr', when((d) => d.getHours() === 6), 1],
      ['Schwer', '🕖', 'Frühschichtleiter', 'Ein Treffen zwischen 7 und 8 Uhr', when((d) => d.getHours() === 7), 1],
      ['Mittel', '🕗', 'Nachrichtensprecher', 'Ein Treffen zwischen 8 und 9 Uhr', when((d) => d.getHours() === 8), 1],
      ['Leicht', '🕘', 'Brotzeitmacher', 'Ein Treffen zwischen 9 und 10 Uhr', when((d) => d.getHours() === 9), 1],
      ['Leicht', '🕙', 'Vormittagsheld', 'Ein Treffen zwischen 10 und 11 Uhr', when((d) => d.getHours() === 10), 1],
      ['Leicht', '🕚', 'Elfenfürst', 'Ein Treffen zwischen 11 und 12 Uhr', when((d) => d.getHours() === 11), 1],
      ['Leicht', '🕜', 'Glöckner', 'Ein Treffen zwischen 12 und 13 Uhr', when((d) => d.getHours() === 12), 1],
      ['Leicht', '🕝', 'Verdauungsspezialist', 'Ein Treffen zwischen 13 und 14 Uhr', when((d) => d.getHours() === 13), 1],
      ['Leicht', '🕞', 'Siestameister', 'Ein Treffen zwischen 14 und 15 Uhr', when((d) => d.getHours() === 14), 1],
      ['Leicht', '🕟', 'Teestündler', 'Ein Treffen zwischen 15 und 16 Uhr', when((d) => d.getHours() === 15), 1],
      ['Leicht', '🕠', 'Dämmerungsschwärmer', 'Ein Treffen zwischen 16 und 17 Uhr', when((d) => d.getHours() === 16), 1],
      ['Leicht', '🕡', 'Stechuhrflüchtling', 'Ein Treffen zwischen 17 und 18 Uhr', when((d) => d.getHours() === 17), 1],
      ['Leicht', '🕢', 'Abendbrotwächter', 'Ein Treffen zwischen 18 und 19 Uhr', when((d) => d.getHours() === 18), 1],
      ['Leicht', '🕣', 'Quotenkönig', 'Ein Treffen zwischen 19 und 20 Uhr', when((d) => d.getHours() === 19), 1],
      ['Leicht', '🕤', 'Tatortkommissar', 'Ein Treffen zwischen 20 und 21 Uhr', when((d) => d.getHours() === 20), 1],
      ['Leicht', '🕥', 'Spätvorsteller', 'Ein Treffen zwischen 21 und 22 Uhr', when((d) => d.getHours() === 21), 1],
      ['Leicht', '🕦', 'Zapfenstreicher', 'Ein Treffen zwischen 22 und 23 Uhr', when((d) => d.getHours() === 22), 1],
      ['Leicht', '🕧', 'Morgenstarter', 'Ein Treffen zwischen 23 und 24 Uhr', when((d) => d.getHours() === 23), 1],
      ['Leicht', '⏱', 'Zeitzeuge', 'Treffen zu 6 verschiedenen Stunden des Tages', hourKinds, 6],
      ['Mittel', '⏲', 'Halbtagskraft', 'Treffen zu 12 verschiedenen Stunden des Tages', hourKinds, 12],
      ['Schwer', '⏰', 'Schichtarbeiter', 'Treffen zu 18 verschiedenen Stunden des Tages', hourKinds, 18],
      ['Schwer', '🐵', 'Uhrmachermeister', 'Treffen zu 24 verschiedenen Stunden des Tages', hourKinds, 24],
      ['Mittel', '🐒', 'Nachteule', '5 Treffen zwischen 2 und 5 Uhr nachts', when((d) => d.getHours() >= 2 && d.getHours() < 5), 5],
      ['Leicht', '🌤', 'Frühschoppenwirt', 'Ein Treffen mit Bier vor 12 Uhr', when((d) => d.getHours() >= 5 && d.getHours() < 12, 'Bier'), 1],
      ['Mittel', '🚨', 'Sekundenzeiger', 'Ein Eintrag bei einem Treffen um 11:55 oder 23:55 Uhr', when((d) => d.getHours() % 12 === 11 && d.getMinutes() === 55), 1],
      ['Mittel', '🌄', 'Durchmacher', 'Ein Treffen zwischen 4 und 6 Uhr morgens', when((d) => d.getHours() >= 4 && d.getHours() < 6), 1],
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
    'Wechselspiele': [
      ['Leicht', '🐅', 'Reihenfolgenbrecher', 'An einem Tag Bier und Wein bei Treffen gehabt', both('Bier', 'Wein'), 1],
      ['Leicht', '⚓', 'Gedeckbesteller', 'An einem Tag Bier und Schnaps bei Treffen gehabt', both('Bier', 'Schnaps'), 1],
      ['Mittel', '🐆', 'Grappa-Genießer', 'An einem Tag Wein und Schnaps bei Treffen gehabt', both('Wein', 'Schnaps'), 1],
      ['Leicht', '👔', 'Stilbrecher', 'An einem Tag Sekt und Bier bei Treffen gehabt', both('Sekt', 'Bier'), 1],
      ['Mittel', '🏄', 'Strandkombinierer', 'An einem Tag Cocktail und Bier bei Treffen gehabt', both('Cocktail', 'Bier'), 1],
      ['Mittel', '🐴', 'Doppelagent', 'An einem Tag Longdrink und Wein bei Treffen gehabt', both('Longdrink', 'Wein'), 1],
      ['Mittel', '🐎', 'Kräuterbegleiter', 'An einem Tag Likör und Bier bei Treffen gehabt', both('Likör', 'Bier'), 1],
      ['Mittel', '🦓', 'Revolverheld', 'An einem Tag Whisky und Bier bei Treffen gehabt', both('Whisky', 'Bier'), 1],
      ['Mittel', '🦬', 'Umwegfahrer', 'An einem Tag Radler und Schnaps bei Treffen gehabt', both('Radler', 'Schnaps'), 1],
      ['Leicht', '🐮', 'Sommelierlehrling', 'An einem Tag Wasser und Wein bei Treffen gehabt', both('Wasser', 'Wein'), 1],
      ['Leicht', '🐃', 'Brandmeister', 'An einem Tag Wasser und Schnaps bei Treffen gehabt', both('Wasser', 'Schnaps'), 1],
      ['Mittel', '🐄', 'Verlängerer', 'An einem Tag Kaffee und Likör bei Treffen gehabt', both('Kaffee', 'Likör'), 1],
      ['Leicht', '🐷', 'Vorspeisenfürst', 'An einem Tag Sekt und Wein bei Treffen gehabt', both('Sekt', 'Wein'), 1],
      ['Mittel', '🐖', 'Piratenkapitän', 'An einem Tag Cocktail und Schnaps bei Treffen gehabt', both('Cocktail', 'Schnaps'), 1],
      ['Mittel', '🍊', 'Brunchbaronin', 'An einem Tag Saft und Sekt bei Treffen gehabt', both('Saft', 'Sekt'), 1],
      ['Mittel', '🐗', 'Spezi-Freund', 'An einem Tag Limo / Cola und Bier bei Treffen gehabt', both('Limo / Cola', 'Bier'), 1],
      ['Mittel', '🐽', 'Hochspannungstechniker', 'An einem Tag Energy und Longdrink bei Treffen gehabt', both('Energy', 'Longdrink'), 1],
      ['Mittel', '🐏', 'Teestunden-Scharfschütze', 'An einem Tag Tee und Whisky bei Treffen gehabt', both('Tee', 'Whisky'), 1],
      ['Mittel', '🐑', 'Katerbändiger', 'Vor 12 Uhr etwas Alkoholisches, nachdem es am Vortag auch schon eins gab', hairOfTheDog, 1],
      ['Mittel', '✈', 'Weltumsegler', 'Tequila, Wodka und Whisky innerhalb von sieben Tagen', within7(['Tequila', 'Wodka', 'Whisky']), 1],
      ['Mittel', '🦙', 'Südländer', 'Wein, Sekt und Aperol Spritz innerhalb von sieben Tagen', within7(['Wein', 'Sekt', 'Aperol Spritz']), 1],
      ['Mittel', '🏝', 'Karibiksteuermann', 'Mojito, Caipirinha und Cola-Rum innerhalb von sieben Tagen', within7(['Mojito', 'Caipirinha', 'Cola-Rum']), 1],
    ],
    'Getränk und Ort': [
      ['Leicht', '🦒', 'Kneipentourist', 'Bier an 3 verschiedenen Orten eingetragen', placesWith('Bier'), 3],
      ['Schwer', '🚋', 'Zapfhahn-Kartograf', 'Bier an 10 verschiedenen Orten eingetragen', placesWith('Bier'), 10],
      ['Schwer', '⛴️', 'Braukapitän', 'Bier an 25 verschiedenen Orten eingetragen', placesWith('Bier'), 25],
      ['Leicht', '🗺', 'Weinstraßenfahrer', 'Wein an 3 verschiedenen Orten eingetragen', placesWith('Wein'), 3],
      ['Schwer', '🏞', 'Rebenwanderer', 'Wein an 10 verschiedenen Orten eingetragen', placesWith('Wein'), 10],
      ['Schwer', '🌠', 'Weinweltenwanderer', 'Wein an 25 verschiedenen Orten eingetragen', placesWith('Wein'), 25],
      ['Leicht', '🐘', 'Empfangsschwänzer', 'Sekt an 3 verschiedenen Orten eingetragen', placesWith('Sekt'), 3],
      ['Schwer', '🦣', 'Perlenreisender', 'Sekt an 10 verschiedenen Orten eingetragen', placesWith('Sekt'), 10],
      ['Schwer', '🚤', 'Perlenkapitän', 'Sekt an 25 verschiedenen Orten eingetragen', placesWith('Sekt'), 25],
      ['Leicht', '🦏', 'Barhopper', 'Cocktail an 3 verschiedenen Orten eingetragen', placesWith('Cocktail'), 3],
      ['Schwer', '🦛', 'Routenplaner', 'Cocktail an 10 verschiedenen Orten eingetragen', placesWith('Cocktail'), 10],
      ['Schwer', '🚁', 'Cocktail-Überflieger', 'Cocktail an 25 verschiedenen Orten eingetragen', placesWith('Cocktail'), 25],
      ['Leicht', '🚕', 'Nachtbusfahrer', 'Longdrink an 3 verschiedenen Orten eingetragen', placesWith('Longdrink'), 3],
      ['Schwer', '🚇', 'Clubgänger', 'Longdrink an 10 verschiedenen Orten eingetragen', placesWith('Longdrink'), 10],
      ['Schwer', '🎚️', 'Tanzflächenbaron', 'Longdrink an 25 verschiedenen Orten eingetragen', placesWith('Longdrink'), 25],
      ['Leicht', '🐭', 'Likörspaziergänger', 'Likör an 3 verschiedenen Orten eingetragen', placesWith('Likör'), 3],
      ['Schwer', '🐁', 'Bienenkönig', 'Likör an 10 verschiedenen Orten eingetragen', placesWith('Likör'), 10],
      ['Schwer', '🧶', 'Likör-Landvogt', 'Likör an 25 verschiedenen Orten eingetragen', placesWith('Likör'), 25],
      ['Leicht', '🎯', 'Kurzstreckenläufer', 'Schnaps an 3 verschiedenen Orten eingetragen', placesWith('Schnaps'), 3],
      ['Schwer', '🏹', 'Schnapsjäger', 'Schnaps an 10 verschiedenen Orten eingetragen', placesWith('Schnaps'), 10],
      ['Schwer', '🤺', 'Schnapsritter', 'Schnaps an 25 verschiedenen Orten eingetragen', placesWith('Schnaps'), 25],
      ['Leicht', '🐀', 'Highlander', 'Whisky an 3 verschiedenen Orten eingetragen', placesWith('Whisky'), 3],
      ['Schwer', '⛰', 'Destillenprüfer', 'Whisky an 10 verschiedenen Orten eingetragen', placesWith('Whisky'), 10],
      ['Schwer', '🥼', 'Whisky-Lord', 'Whisky an 25 verschiedenen Orten eingetragen', placesWith('Whisky'), 25],
      ['Leicht', '🐹', 'Kühlschrankwächter', 'Bier bei dir zu Hause eingetragen', atHomeWith('Bier'), 1],
      ['Leicht', '🕯', 'Kaminfreund', 'Wein bei dir zu Hause eingetragen', atHomeWith('Wein'), 1],
      ['Leicht', '🐰', 'Sockensektierer', 'Sekt bei dir zu Hause eingetragen', atHomeWith('Sekt'), 1],
      ['Leicht', '🐿', 'Hausbarkeeper', 'Cocktail bei dir zu Hause eingetragen', atHomeWith('Cocktail'), 1],
      ['Leicht', '🦔', 'Eiswürfelmeister', 'Longdrink bei dir zu Hause eingetragen', atHomeWith('Longdrink'), 1],
      ['Leicht', '🐨', 'Omas Liebling', 'Likör bei dir zu Hause eingetragen', atHomeWith('Likör'), 1],
      ['Leicht', '🗝', 'Geheimniskrämer', 'Schnaps bei dir zu Hause eingetragen', atHomeWith('Schnaps'), 1],
      ['Leicht', '🐼', 'Bücherwurm', 'Whisky bei dir zu Hause eingetragen', atHomeWith('Whisky'), 1],
      ['Mittel', '🦦', 'Auswärtsfahrer', 'Bier mindestens 100 km von zu Hause eingetragen', farWith('Bier'), 1],
      ['Mittel', '🏖', 'Urlaubsprofi', 'Wein mindestens 100 km von zu Hause eingetragen', farWith('Wein'), 1],
      ['Mittel', '🛳', 'Landgang-Matrose', 'Sekt mindestens 100 km von zu Hause eingetragen', farWith('Sekt'), 1],
      ['Mittel', '🦨', 'Palmenschüttler', 'Cocktail mindestens 100 km von zu Hause eingetragen', farWith('Cocktail'), 1],
      ['Mittel', '🛫', 'Vielflieger', 'Longdrink mindestens 100 km von zu Hause eingetragen', farWith('Longdrink'), 1],
      ['Mittel', '🗻', 'Glasgipfelstürmer', 'Schnaps mindestens 100 km von zu Hause eingetragen', farWith('Schnaps'), 1],
    ],
    'Runden und Wiedersehen': [
      ['Leicht', '🦘', 'Tresenerster', 'An 1 Tagen selbst Bescheid gesagt, und Freunde waren dabei', first, 1],
      ['Mittel', '🦡', 'Ausrufer', 'An 5 Tagen selbst Bescheid gesagt, und Freunde waren dabei', first, 5],
      ['Mittel', '🦃', 'Rundenrufer', 'An 25 Tagen selbst Bescheid gesagt, und Freunde waren dabei', first, 25],
      ['Schwer', '🐔', 'Herold', 'An 50 Tagen selbst Bescheid gesagt, und Freunde waren dabei', first, 50],
      ['Schwer', '🎤', 'Anheizer', 'An 100 Tagen selbst Bescheid gesagt, und Freunde waren dabei', first, 100],
      ['Leicht', '🐥', 'Lückenfüller', 'An 1 Tagen zu einer Runde gekommen, in der schon andere waren', late, 1],
      ['Mittel', '🐦', 'Nachzügler', 'An 5 Tagen zu einer Runde gekommen, in der schon andere waren', late, 5],
      ['Schwer', '🐧', 'Zugabenrufer', 'An 25 Tagen zu einer Runde gekommen, in der schon andere waren', late, 25],
      ['Leicht', '👋', 'Lange-Vermisster', 'Jemanden nach mindestens 30 Tagen wieder getroffen', reunion, 30],
      ['Mittel', '🦤', 'Wiedersehensfeierer', 'Jemanden nach mindestens 90 Tagen wieder getroffen', reunion, 90],
      ['Schwer', '🕊', 'Heimkehrer', 'Jemanden nach mindestens 180 Tagen wieder getroffen', reunion, 180],
      ['Schwer', '💫', 'Klassensprecher', 'Jemanden nach mindestens 365 Tagen wieder getroffen', reunion, 365],
      ['Leicht', '🛏', 'Wochenendbewohner', 'An 1 Wochenenden Samstag und Sonntag Freunde getroffen', weekends, 1],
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
      ['Leicht', '🍎', 'Biergartenchef', 'Bier im Juni, Juli oder August bei einem Treffen', during(['Bier'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🌨', 'Winterbockhalter', 'Bier im Dezember, Januar oder Februar bei einem Treffen', during(['Bier'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🍐', 'Sommerweinlaune-Profi', 'Wein im Juni, Juli oder August bei einem Treffen', during(['Wein'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍅', 'Rotweinhüter', 'Wein im Dezember, Januar oder Februar bei einem Treffen', during(['Wein'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🥑', 'Bowlenmeister', 'Sekt im Juni, Juli oder August bei einem Treffen', during(['Sekt'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '❄', 'Eisprinzessin', 'Sekt im Dezember, Januar oder Februar bei einem Treffen', during(['Sekt'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🍉', 'Bademeister', 'Cocktail im Juni, Juli oder August bei einem Treffen', during(['Cocktail'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🍆', 'Schneebarkeeper', 'Cocktail im Dezember, Januar oder Februar bei einem Treffen', during(['Cocktail'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🥔', 'Wellenreiter', 'Longdrink im Juni, Juli oder August bei einem Treffen', during(['Longdrink'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🎿', 'Skilehrer', 'Longdrink im Dezember, Januar oder Februar bei einem Treffen', during(['Longdrink'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🍨', 'Eisverkäufer', 'Likör im Juni, Juli oder August bei einem Treffen', during(['Likör'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🥕', 'Plätzchendieb', 'Likör im Dezember, Januar oder Februar bei einem Treffen', during(['Likör'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🌶', 'Kaktusflüsterer', 'Schnaps im Juni, Juli oder August bei einem Treffen', during(['Schnaps'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🥬', 'Heizungsmonteur', 'Schnaps im Dezember, Januar oder Februar bei einem Treffen', during(['Schnaps'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Leicht', '🥦', 'Sonnenuntergangsgucker', 'Whisky im Juni, Juli oder August bei einem Treffen', during(['Whisky'], (d) => d.getMonth() >= 5 && d.getMonth() <= 7), 1],
      ['Leicht', '🧄', 'Kaminbutler', 'Whisky im Dezember, Januar oder Februar bei einem Treffen', during(['Whisky'], (d) => d.getMonth() === 11 || d.getMonth() <= 1), 1],
      ['Mittel', '🥵', 'Sommerglüher', 'Glühwein im Juli', during(['Glühwein'], (d) => d.getMonth() === 6), 1],
    ],
    'Kurioses': [
      ['Schwer', '🐸', 'Schaltjahrtrinker', 'Ein Treffen am 29. Februar', date(2, 29), 1],
      ['Mittel', '🧅', 'Minutennarr', 'Ein Eintrag bei einem Treffen um Punkt 11:11 Uhr', when((d) => d.getHours() === 11 && d.getMinutes() === 11), 1],
      ['Mittel', '🍞', 'Geisterjäger', 'Ein Eintrag bei einem Treffen um Punkt 0:00 Uhr', when((d) => d.getHours() === 0 && d.getMinutes() === 0), 1],
      ['Mittel', '🥯', 'Schwanenzähler', 'Ein Eintrag bei einem Treffen um Punkt 22:22 Uhr', when((d) => d.getHours() === 22 && d.getMinutes() === 22), 1],
      ['Mittel', '🔢', 'Rechenkünstler', 'Ein Eintrag bei einem Treffen um Punkt 12:34 Uhr', when((d) => d.getHours() === 12 && d.getMinutes() === 34), 1],
      ['Mittel', '💻', 'Hacker', 'Ein Eintrag bei einem Treffen um Punkt 13:37 Uhr', when((d) => d.getHours() === 13 && d.getMinutes() === 37), 1],
      ['Schwer', '🥞', 'Kräutergärtner', 'Ein Eintrag bei einem Treffen um Punkt 4:20 Uhr', when((d) => d.getHours() === 4 && d.getMinutes() === 20), 1],
      ['Mittel', '🛎', 'Punktlander', 'Ein Eintrag bei einem Treffen um Punkt 18:00 Uhr', when((d) => d.getHours() === 18 && d.getMinutes() === 0), 1],
      ['Mittel', '📺', 'Sendeleiter', 'Ein Eintrag bei einem Treffen um Punkt 20:15 Uhr', when((d) => d.getHours() === 20 && d.getMinutes() === 15), 1],
      ['Mittel', '🧇', 'Sandwichkünstler', 'An einem Tag Bier, dann Wasser, dann wieder Bier', sandwich, 1],
      ['Mittel', '🍖', 'Saftladenbesitzer', 'An einem Tag Wein, dann Saft, dann wieder Wein', juiceSandwich, 1],
      ['Schwer', '🦄', 'Einhornreiter', 'Ein Treffen an einem Freitag, dem 13., mit Sekt', during(['Sekt'], (d) => d.getDay() === 5 && d.getDate() === 13), 1],
      ['Mittel', '🍗', 'Schnapszahlsammler', 'Ein Eintrag bei einem Treffen um 1:11, 2:22, 3:33, 4:44 oder 5:55 Uhr', when((d) => d.getHours() >= 1 && d.getHours() <= 5 && d.getMinutes() === d.getHours() * 11), 1],
      ['Leicht', '🥩', 'Sonntagsmuffel', 'Ein Treffen an einem Sonntag vor 12 Uhr', when((d) => d.getDay() === 0 && d.getHours() < 12), 1],
      ['Mittel', '🌚', 'Montagsmusiker', 'Ein Treffen an einem Montag nach 22 Uhr', when((d) => d.getDay() === 1 && d.getHours() >= 22), 1],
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
      ['Schwer', '🛕', 'Zen-Meister', 'An 25 Tagen etwas Alkoholfreies bei einem Treffen eingetragen (Kaffee zählt nicht)', having('Alkoholfrei'), 25],
      ['Mittel', '🐬', 'Delfin', 'An 15 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 15],
      ['Schwer', '🐳', 'Blauwal', 'An 35 Tagen etwas Alkoholfreies eingetragen (Kaffee zählt nicht)', free, 35],
      ['Mittel', '🍪', 'Kaffeetanten-Chef', 'An 15 Tagen „Kaffee“ eingetragen', coffee, 15],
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
      ['Mittel', '🎆', 'Silvesterfeuerwerker', 'Ein Treffen am 31. Dezember', on((d) => d.getMonth() === 11 && d.getDate() === 31), 1],
      ['Leicht', '🌙', 'Blaumacher', 'Ein Treffen an irgendeinem Montag', on((d) => d.getDay() === 1), 1],
      ['Leicht', '🔥', 'Dienstagsheld', 'Ein Treffen an irgendeinem Dienstag', on((d) => d.getDay() === 2), 1],
      ['Leicht', '🐪', 'Bergsteiger', 'Ein Treffen an irgendeinem Mittwoch', on((d) => d.getDay() === 3), 1],
      ['Leicht', '⚡', 'Frühstarter', 'Ein Treffen an irgendeinem Donnerstag', on((d) => d.getDay() === 4), 1],
      ['Leicht', '🕺', 'Freitagsfeierer', 'Ein Treffen an irgendeinem Freitag', on((d) => d.getDay() === 5), 1],
      ['Leicht', '💃', 'Samstagstänzer', 'Ein Treffen an irgendeinem Samstag', on((d) => d.getDay() === 6), 1],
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
      ['Leicht', '🚲', 'Ausflügler', 'Ein Eintrag mit Standort mindestens 5 km Luftlinie von zu Hause', farthest, 5],
      ['Mittel', '🚆', 'Tagesreisender', 'Ein Eintrag mit Standort mindestens 50 km Luftlinie von zu Hause', farthest, 50],
      ['Mittel', '🚗', 'Roadtripper', 'Ein Eintrag mit Standort mindestens 200 km Luftlinie von zu Hause', farthest, 200],
      ['Schwer', '🏝️', 'Fernreisender', 'Ein Eintrag mit Standort mindestens 1000 km Luftlinie von zu Hause', farthest, 1000],
      ['Leicht', '🚏', 'Tapetenwechsler', 'Einträge in zwei Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 2],
      ['Mittel', '⛺', 'Wandervogel', 'Einträge in fünf Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 5],
      ['Schwer', '🧳', 'Tourneestar', 'Einträge in zehn Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 10],
      ['Leicht', '🥾', 'Wandersmann', 'Einträge in 3 Gegenden, die etwa 10 km oder mehr auseinander liegen', areas, 3],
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
      ['Mittel', '🤹', 'Funkenmariechen', 'Ein Treffen am Rosenmontag', on((d) => fromEaster(d) === -48), 1],
      ['Mittel', '👺', 'Kehrausnarr', 'Ein Treffen am Faschingsdienstag', on((d) => fromEaster(d) === -47), 1],
      ['Mittel', '🐋', 'Büßer', 'Ein Treffen an Aschermittwoch', on((d) => fromEaster(d) === -46), 1],
      ['Mittel', '🐠', 'Freitagsfischer', 'Ein Treffen am Karfreitag', on((d) => fromEaster(d) === -2), 1],
      ['Mittel', '🥚', 'Eiersucher', 'Ein Treffen am Ostersonntag', on((d) => fromEaster(d) === 0), 1],
      ['Mittel', '🐇', 'Osterhase', 'Ein Treffen am Ostermontag', on((d) => fromEaster(d) === 1), 1],
      ['Mittel', '🦭', 'Feuerredner', 'Ein Treffen am Pfingstsonntag', on((d) => fromEaster(d) === 49), 1],
      ['Mittel', '🐂', 'Pfingstochse', 'Ein Treffen am Pfingstmontag', on((d) => fromEaster(d) === 50), 1],
      ['Mittel', '🐡', 'Prozessionsgast', 'Ein Treffen am Fronleichnam', on((d) => fromEaster(d) === 60), 1],
      ['Mittel', '💐', 'Mamas Liebling', 'Ein Treffen am Muttertag', on((d) => d.getMonth() === 4 && d.getDay() === 0 && d.getDate() >= 8 && d.getDate() <= 14), 1],
      ['Mittel', '🦈', 'Kerzenanzünder', 'Ein Treffen am 1. Advent', on((d) => advent(d) === 1), 1],
      ['Mittel', '🐙', 'Lichterfreund', 'Ein Treffen am 2. Advent', on((d) => advent(d) === 2), 1],
      ['Mittel', '🏮', 'Adventskranzbinder', 'Ein Treffen am 3. Advent', on((d) => advent(d) === 3), 1],
      ['Mittel', '🐚', 'Weihnachtsvorbote', 'Ein Treffen am 4. Advent', on((d) => advent(d) === 4), 1],
      ['Mittel', '🦀', 'Sternsinger', 'Ein Treffen am 6. Januar (Dreikönig)', date(1, 6), 1],
      ['Mittel', '🦫', 'Murmeltierwecker', 'Ein Treffen am 2. Februar (Murmeltiertag)', date(2, 2), 1],
      ['Mittel', '🦞', 'Rosenkavalier', 'Ein Treffen am 8. März (Frauentag)', date(3, 8), 1],
      ['Mittel', '🥧', 'Pi-Professor', 'Ein Treffen am 14. März (Pi-Tag)', date(3, 14), 1],
      ['Mittel', '☘', 'Kleeblattfinder', 'Ein Treffen am 17. März (St. Patrick’s Day)', date(3, 17), 1],
      ['Mittel', '🦐', 'Frühlingserwecker', 'Ein Treffen am 20. März (Frühlingsanfang)', date(3, 20), 1],
      ['Mittel', '🃏', 'Scherzkeks', 'Ein Treffen am 1. April (Tag der Scherze)', date(4, 1), 1],
      ['Mittel', '🦪', 'Gewerkschaftsführer', 'Ein Treffen am 1. Mai (Tag der Arbeit)', date(5, 1), 1],
      ['Mittel', '🌌', 'Sternenkrieger', 'Ein Treffen am 4. Mai (Sternenkriegertag)', date(5, 4), 1],
      ['Mittel', '🦆', 'Entendompteur', 'Ein Treffen am 9. Juni (Tag der Ente)', date(6, 9), 1],
      ['Mittel', '🦋', 'Sonnenwendfeierer', 'Ein Treffen am 21. Juni (Sommeranfang)', date(6, 21), 1],
      ['Mittel', '🐛', 'Feuerhüter', 'Ein Treffen am 24. Juni (Johannistag)', date(6, 24), 1],
      ['Mittel', '🐜', 'Glücksritter', 'Ein Treffen am 7. Juli', date(7, 7), 1],
      ['Mittel', '♾', 'Unendlich Durstiger', 'Ein Treffen am 8. August', date(8, 8), 1],
      ['Mittel', '🐞', 'Rumkugelrollerin', 'Ein Treffen am 16. August (Tag des Rums)', date(8, 16), 1],
      ['Mittel', '🐈', 'Neunlebiger', 'Ein Treffen am 9. September', date(9, 9), 1],
      ['Mittel', '🦗', 'Käptn Seebär', 'Ein Treffen am 19. September (Piratentag)', date(9, 19), 1],
      ['Mittel', '🍁', 'Laubsammler', 'Ein Treffen am 22. September (Herbstanfang)', date(9, 22), 1],
      ['Mittel', '🕷', 'Scheinheiliger', 'Ein Treffen am 1. November (Allerheiligen)', date(11, 1), 1],
      ['Mittel', '🕸', 'Mauerspecht', 'Ein Treffen am 9. November (Mauerfall)', date(11, 9), 1],
      ['Mittel', '🦂', 'Laternenträger', 'Ein Treffen am 10. November (Martinstag)', date(11, 10), 1],
      ['Mittel', '☃', 'Schneemannbauer', 'Ein Treffen am 21. Dezember (Winteranfang)', date(12, 21), 1],
      ['Mittel', '🦟', 'Bratenmeister', 'Ein Treffen am 25. Dezember (1. Weihnachtstag)', date(12, 25), 1],
      ['Mittel', '🦠', 'Geschenkeauspacker', 'Ein Treffen am 26. Dezember (2. Weihnachtstag)', date(12, 26), 1],
      ['Mittel', '💮', 'Paschkönig', 'Ein Treffen am 3. März', date(3, 3), 1],
      ['Mittel', '🏵', 'Zwillingsforscher', 'Ein Treffen am 22. Februar', date(2, 22), 1],
      ['Mittel', '🧮', 'Dutzendfreund', 'Ein Treffen am 12. Dezember', date(12, 12), 1],
      ['Mittel', '🖐', 'Abklatscher', 'Ein Treffen am 5. Mai', date(5, 5), 1],
      ['Mittel', '🔟', 'Zehnerkarteninhaber', 'Ein Treffen am 10. Oktober', date(10, 10), 1],
      ['Mittel', '🥀', 'Kräutersegner', 'Ein Treffen am 15. August (Mariä Himmelfahrt)', date(8, 15), 1],
      ['Mittel', '🍄', 'Hexenmeister', 'Ein Treffen am 31. Juli (Tag der Zauberei)', date(7, 31), 1],
      ['Mittel', '🍌', 'Glastourist', 'Ein Treffen am 27. September (Welttourismustag)', date(9, 27), 1],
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
      ['Leicht', '📒', 'Telefonjoker', '3 Freunde in deiner Liste', facts?.friends ?? 0, 3],
      ['Mittel', '📞', 'Telefonzentrale', '10 Freunde in deiner Liste', facts?.friends ?? 0, 10],
      ['Leicht', '📿', 'Schmuckträger', 'Ein Abzeichen am Namen getragen', facts?.wears ? 1 : 0, 1],
    ],
    'Tadel': [
      ['Leicht', '🫥', 'Zimmermann-Sockenschleicher', '1-mal ohne ein Wort abgehauen (ein Freund meldet es, zählt einmal am Tag)', facts?.zimmermann ?? 0, 1],
      ['Leicht', '💨', 'Zimmermann-Schleichschüler', '3-mal ohne ein Wort abgehauen (ein Freund meldet es, zählt einmal am Tag)', facts?.zimmermann ?? 0, 3],
      ['Mittel', '🪚', 'Zimmermann-Schattenläufer', '5-mal ohne ein Wort abgehauen (ein Freund meldet es, zählt einmal am Tag)', facts?.zimmermann ?? 0, 5],
      ['Mittel', '🪜', 'Zimmermann-Ninja', '10-mal ohne ein Wort abgehauen (ein Freund meldet es, zählt einmal am Tag)', facts?.zimmermann ?? 0, 10],
      ['Schwer', '🧰', 'Zimmermann-Ninjameister', '15-mal ohne ein Wort abgehauen (ein Freund meldet es, zählt einmal am Tag)', facts?.zimmermann ?? 0, 15],
      ['Schwer', '👻', 'Zimmermann-Schattenfürst', '25-mal ohne ein Wort abgehauen (ein Freund meldet es, zählt einmal am Tag)', facts?.zimmermann ?? 0, 25],
      ['Schwer', '🥷', 'Zimmermann-Phantom', '50-mal ohne ein Wort abgehauen (ein Freund meldet es, zählt einmal am Tag)', facts?.zimmermann ?? 0, 50],
      ['Leicht', '👆', 'Ermahner', '1-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 1],
      ['Mittel', '🧐', 'Oberlehrer', '10-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 10],
      ['Schwer', '👮', 'Sittenwächter', '50-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 50],
      ['Leicht', '🙈', 'Vergesser', '1-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 1],
      ['Mittel', '🐌', 'Trödler', '10-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 10],
      ['Schwer', '🦥', 'Dauerschläfer', '50-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 50],
      ['Leicht', '☝️', 'Zeigefingerheber', '5-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 5],
      ['Mittel', '🎓', 'Lehrmeister', '25-mal getadelt (je Freund zählt einmal am Tag)', facts?.scoldsGiven ?? 0, 25],
      ['Leicht', '😴', 'Schlafmütze', '5-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 5],
      ['Mittel', '🐢', 'Schildkröte', '25-mal getadelt worden (je Freund zählt einmal am Tag)', facts?.scoldsGot ?? 0, 25],
      ['Leicht', '🫵', 'Bummelant', '5-mal als zu spät getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.late ?? 0, 5],
      ['Mittel', '🕰️', 'Großbummelant', '25-mal als zu spät getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.late ?? 0, 25],
      ['Schwer', '🐻‍❄️', 'Zeitverschieber', '50-mal als zu spät getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.late ?? 0, 50],
      ['Leicht', '💺', 'Versetzer', '5-mal als nicht aufgetaucht getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.noshow ?? 0, 5],
      ['Mittel', '📴', 'Unsichtbarer', '25-mal als nicht aufgetaucht getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.noshow ?? 0, 25],
      ['Schwer', '🕵️', 'Phantombildmodell', '50-mal als nicht aufgetaucht getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.noshow ?? 0, 50],
      ['Leicht', '📵', 'Funkstiller', '5-mal fürs Nichtmelden getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.silent ?? 0, 5],
      ['Mittel', '🙅', 'Einsiedler', '25-mal fürs Nichtmelden getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.silent ?? 0, 25],
      ['Schwer', '🧜', 'Tiefseetaucher', '50-mal fürs Nichtmelden getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.silent ?? 0, 50],
      ['Leicht', '🤙', 'Sofakartoffel', '5-mal fürs Zuhausebleiben getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.home ?? 0, 5],
      ['Mittel', '🫷', 'Couchkönig', '25-mal fürs Zuhausebleiben getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.home ?? 0, 25],
      ['Schwer', '🩴', 'Schlappenkaiser', '50-mal fürs Zuhausebleiben getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.home ?? 0, 50],
      ['Leicht', '📱', 'Bildschirmgucker', '5-mal fürs Handygucken getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.phone ?? 0, 5],
      ['Mittel', '🤳', 'Daumenakrobat', '25-mal fürs Handygucken getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.phone ?? 0, 25],
      ['Schwer', '📡', 'Funkmastumarmer', '50-mal fürs Handygucken getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.phone ?? 0, 50],
      ['Leicht', '📢', 'Sprücheklopfer', '5-mal für den verfehlten Plan getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.plan ?? 0, 5],
      ['Mittel', '🤥', 'Lügenbaron', '25-mal für den verfehlten Plan getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.plan ?? 0, 25],
      ['Schwer', '🤹‍♂️', 'Ausredenakrobat', '50-mal für den verfehlten Plan getadelt worden (je Freund zählt einmal am Tag)', facts?.whyGot?.plan ?? 0, 50],
      ['Mittel', '🪫', 'Oberrichter', 'Jeden der sieben Tadelgründe mindestens einmal verteilt', facts?.reasonsGiven ?? 0, 7],
      ['Schwer', '🪃', 'Sündenbock', 'Jeden der sieben Tadelgründe mindestens einmal abbekommen', Object.keys(facts?.whyGot ?? {}).length, 7],
    ],
    'Besonderes': [
      ['Mittel', '🫗', 'Wasserträger', 'An 10 Tagen neben einem anderen Getränk auch Wasser eingetragen', watered, 10],
      ['Mittel', '🚘', 'Fahrer', 'An 5 Tagen bei Treffen nur Alkoholfreies gehabt (Kaffee zählt nicht)', sober, 5],
      ['Mittel', '🛂', 'Landstreicher', 'Einträge in fünf Gegenden, die etwa 50 km auseinander liegen', regions, 5],
      ['Schwer', '🎑', 'Länderbummler', 'Einträge in zehn Gegenden, die etwa 50 km auseinander liegen', regions, 10],
      ['Schwer', '🎂', 'Jubilar', 'Seit einem Jahr dabei: 365 Tage nach deinem ersten Eintrag', age, 365],
      ['Mittel', '🤗', 'Türsteher', '10-mal „Dein Bier wartet“ gesagt (je Freund zählt einmal am Tag)', facts?.hosted ?? 0, 10],
      ['Schwer', '🧩', 'Stammrundenchef', 'Vier Wochen hintereinander denselben Freund getroffen', round, 4],
      ['Leicht', '🐤', 'Eingewöhnter', 'Seit 30 Tagen dabei', age, 30],
      ['Mittel', '🌲', 'Angewachsener', 'Seit 90 Tagen dabei', age, 90],
      ['Mittel', '🏵️', 'Alter Hase', 'Seit 180 Tagen dabei', age, 180],
      ['Leicht', '🚿', 'Erfrischter', 'An einem Tag neben einem anderen Getränk auch Wasser eingetragen', watered, 1],
      ['Leicht', '🫙', 'Flaschenträger', 'An 3 Tagen neben einem anderen Getränk auch Wasser eingetragen', watered, 3],
      ['Leicht', '🚦', 'Grüne-Welle-Surfer', 'Ein Treffen, bei dem du nur Alkoholfreies hattest (Kaffee zählt nicht)', sober, 1],
      ['Schwer', '🛞', 'Chauffeur', 'An 15 Tagen bei Treffen nur Alkoholfreies gehabt (Kaffee zählt nicht)', sober, 15],
      ['Leicht', '🔂', 'Doppelpacker', 'Zwei Wochen hintereinander denselben Freund getroffen', round, 2],
      ['Schwer', '🔁', 'Dauerbrenner', 'Acht Wochen hintereinander denselben Freund getroffen', round, 8],
      ['Leicht', '🚉', 'Umsteiger', 'Einträge in 2 Gegenden, die etwa 50 km auseinander liegen', regions, 2],
      ['Leicht', '🫱', 'Hereinrufer', 'Einmal „Dein Bier wartet“ gesagt', facts?.hosted ?? 0, 1],
      ['Schwer', '🎫', 'Einlasschef', '25-mal „Dein Bier wartet“ gesagt (je Freund zählt einmal am Tag)', facts?.hosted ?? 0, 25],
      ['Schwer', '🎟️', 'Vollhausmeister', '50-mal „Dein Bier wartet“ gesagt (je Freund zählt einmal am Tag)', facts?.hosted ?? 0, 50],
    ],
    'Pausen': [
      ['Leicht', '🌬️', 'Durchatmer', 'Eine Pause von mindestens 3 Tagen ohne Eintrag', pause, 3],
      ['Leicht', '🧘', 'Wochenpausierer', 'Eine Pause von mindestens 7 Tagen ohne Eintrag', pause, 7],
      ['Mittel', '🫀', 'Leberschoner', 'Eine Pause von mindestens 14 Tagen ohne Eintrag', pause, 14],
      ['Mittel', '🌵', 'Trockenleger', 'Eine Pause von mindestens 30 Tagen ohne Eintrag', pause, 30],
      ['Schwer', '🪷', 'Klostergänger', 'Eine Pause von mindestens 60 Tagen ohne Eintrag', pause, 60],
      ['Schwer', '🏕️', 'Aussteiger', 'Eine Pause von mindestens 100 Tagen ohne Eintrag', pause, 100],
      ['Schwer', '🪨', 'Standhafter', 'Eine Pause von mindestens 180 Tagen ohne Eintrag', pause, 180],
      ['Leicht', '🍃', 'Frischluftfan', 'Eine Pause von mindestens 5 Tagen ohne Eintrag', pause, 5],
      ['Mittel', '🌿', 'Kräuterbeetpfleger', 'Eine Pause von mindestens 21 Tagen ohne Eintrag', pause, 21],
      ['Mittel', '🏜️', 'Wüstenwanderer', 'Eine Pause von mindestens 45 Tagen ohne Eintrag', pause, 45],
      ['Schwer', '🧗‍♀️', 'Gipfelstürmer', 'Eine Pause von mindestens 90 Tagen ohne Eintrag', pause, 90],
    ],
    'Tageszeit': [
      ['Leicht', '🥪', 'Mittagspäusler', 'Ein Treffen zwischen 11 und 14 Uhr', on((d) => d.getHours() >= 11 && d.getHours() < 14), 1],
      ['Leicht', '🌆', 'Feierabendheld', 'Ein Treffen zwischen 17 und 19 Uhr an einem Werktag', on((d) => d.getDay() % 6 !== 0 && d.getHours() >= 17 && d.getHours() < 19), 1],
      ['Leicht', '🌅', 'Frühaufsteher', 'Einmal „Kaffee“ zwischen 5 und 10 Uhr eingetragen', log.filter((e) => e.drink === 'Kaffee' && new Date(e.at).getHours() >= 5 && new Date(e.at).getHours() < 10).length, 1],
    ],
  };

  const kept = new Set(facts?.kept);
  const all = Object.entries(categories).flatMap(([category, rows]) =>
    rows.map(([level, icon, title, goal, count, need]) => {
      const { have, opens } = typeof count === 'number' ? { have: count, opens: undefined } : count;
      return { icon, title: t(title), goal: t(goal), have: kept.has(icon) ? need : Math.min(have, need), need, level: t(level), category: t(MERGED[category] ?? category), series: seriesOf(category, goal, need), group: groupOf(category, goal), opens, rarity: BASE[level], color: '', raw: level };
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
/** The animation, where it was chosen apart from the colour: `!` and the colour it belongs to, or `!x` for none (-1). Older versions skip it. */
export const readScene = (icons?: string[]) => {
  const m = icons?.map((i) => /^!([0-6x])$/.exec(i)).find(Boolean);
  return m ? (m[1] === 'x' ? -1 : Number(m[1])) : undefined;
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
  return badge && badge.scene !== -1 ? { rarity: badge.rarity, color: badge.color, scene: badge.scene } : undefined;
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
