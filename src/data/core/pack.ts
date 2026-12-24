// SPDX-License-Identifier: GPL-3.0-or-later
// A long diary in little room: a quarter of what the entries take as they are.
import type { LogEntry } from '../types.ts';

/**
 * Drinks, places, positions and people come back again and again. Each is written down once in `texts`, and the
 * entries only name its number, starting at 1; 0 stands for none.
 */
export type Packed = { texts: string[]; rows: (Row | LogEntry)[] };
/** When, for how long, whose, its id, what, where, the position, what else there is to say, and who was there. */
type Row = [at: number, lasts: number, by: number, id: string, drink: number, place: number, position: number, marks: number, ...company: number[]];

const MINE = 1;
const TEST = 2;
const ENDS = 4;

const whole = (n: unknown) => Number.isSafeInteger(n);
/** Whether nothing gets lost. A newer version may have added something to its entries. */
function fits({ key, mine, drink, place, position, at, until, with: company, test, ...more }: LogEntry) {
  return !Object.keys(more).length && typeof key === 'string' && key.includes(':') && typeof mine === 'boolean' && typeof drink === 'string'
    && (place === undefined || typeof place === 'string') && whole(at) && (until === undefined || whole(until)) && (test === undefined || test === true)
    && (position === undefined || (!!position && Object.keys(position).length === 2 && Number.isFinite(position.lat) && Number.isFinite(position.lng)))
    && Array.isArray(company) && company.every((id) => typeof id === 'string');
}

/** `unpack` gives back the same entries. What does not fit the form is kept as it is. */
export function pack(log: LogEntry[]): Packed {
  const numbers = new Map<string, number>();
  const numberOf = (text?: string) => {
    if (text === undefined) return 0;
    const known = numbers.get(text);
    if (!known) numbers.set(text, numbers.size + 1);
    return known ?? numbers.size;
  };
  const rows = log.map((e): Row | LogEntry => {
    if (!fits(e)) return e;
    const colon = e.key.indexOf(':');
    const marks = (e.mine ? MINE : 0) | (e.test ? TEST : 0) | (e.until === undefined ? 0 : ENDS);
    return [
      e.at, (e.until ?? e.at) - e.at, numberOf(e.key.slice(0, colon)), e.key.slice(colon + 1),
      numberOf(e.drink), numberOf(e.place), numberOf(e.position && `${e.position.lat},${e.position.lng}`), marks, ...e.with.map((id) => numberOf(id)),
    ];
  });
  return { texts: [...numbers.keys()], rows };
}

export function unpack({ texts, rows }: Packed): LogEntry[] {
  const text = (n: number) => texts[n - 1];
  return rows.map((row) => {
    if (!Array.isArray(row)) return row;
    const [at, lasts, by, id, drink, place, position, marks, ...company] = row;
    const e: LogEntry = { key: `${text(by)}:${id}`, mine: !!(marks & MINE), drink: text(drink), at, with: company.map((n) => text(n)) };
    if (place) e.place = text(place);
    if (position) {
      const [lat, lng] = text(position).split(',').map(Number);
      e.position = { lat, lng };
    }
    if (marks & ENDS) e.until = at + lasts;
    if (marks & TEST) e.test = true;
    return e;
  });
}
