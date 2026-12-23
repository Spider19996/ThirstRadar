// SPDX-License-Identifier: GPL-3.0-or-later
// A log as a file, your own or what a friend shares of theirs: to see why something was counted or was not.
import type { Friend, LogEntry } from '../data/types';
import { dateTime } from './dates.ts';

/**
 * `time` is for reading; `at` and `until` (ms) are what the app counts with. Keys and ids stay out, they are addresses,
 * so company is written by name: `friends` are all who may turn up in it, you as well for a friend's log.
 */
export const logFile = (name: string, entries: LogEntry[], friends: Pick<Friend, 'id' | 'name'>[]) =>
  JSON.stringify({
    name,
    saved: new Date().toISOString(),
    entries: entries.map(({ drink, place, position, at, until, with: ids, test }) => ({
      time: dateTime(at), drink, place, position, at, until,
      with: ids.length ? ids.map((id) => friends.find((f) => f.id === id)?.name ?? '?') : undefined,
      test,
    })),
  }, null, 2);
