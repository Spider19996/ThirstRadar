// SPDX-License-Identifier: GPL-3.0-or-later
// What a friend shares of their log, as a file: to see why something was counted or was not.
import type { LogEntry } from '../data/types';
import { dateTime } from './dates.ts';

/** `time` is for reading; `at` and `until` (ms) are what the app counts with. The keys stay out, they hold the friend's address. */
export const friendLog = (name: string, entries: LogEntry[]) =>
  JSON.stringify({
    name,
    saved: new Date().toISOString(),
    entries: entries.map(({ drink, place, position, at, until }) => ({ time: dateTime(at), drink, place, position, at, until })),
  }, null, 2);
