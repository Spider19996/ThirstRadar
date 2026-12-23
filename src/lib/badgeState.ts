// SPDX-License-Identifier: GPL-3.0-or-later
// What badges are worked out from on this device, and when each one was reached.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { api } from '@/data';
import type { LogEntry, Position, Profile } from '@/data/types';
import { badges, type Facts } from './badges';
import { BASE_DRINKS } from './drinks';
import type { Refined } from './refine';
import { getBody, getDrinks, getHome, getSpots } from './prefs';

export async function badgeInput(me: Profile) {
  const [log, friends, home, body, spots, scolds, hosted, drinks] = await Promise.all([api.history(), api.friends(), getHome(), getBody(), getSpots(), api.scolds(), api.hosted(), getDrinks()]);
  const strong = drinks.filter((d) => d.abv > 0 && !BASE_DRINKS.some((b) => b.name === d.name)).map((d) => d.name);
  const facts: Facts = { picture: !!me.avatar, body: !!body, home: !!home, spots: spots.length + (home ? 1 : 0), friends: friends.filter((f) => f.state === 'friend' && !f.id.startsWith('test')).length, scoldsGiven: scolds.given, scoldsGot: scolds.got, zimmermann: scolds.zimmermann, hosted, strong };
  return { log, home, facts };
}

export type Earned = Record<string, number>;
export const getEarned = async (): Promise<Earned | null> => JSON.parse((await AsyncStorage.getItem('earned')) || 'null');
export const setEarned = (e: Earned) => AsyncStorage.setItem('earned', JSON.stringify(e));

/** Effects bought with points. */
export const getRefined = async (): Promise<Refined> => JSON.parse((await AsyncStorage.getItem('refined')) || '{}');
export async function setRefined(r: Refined) {
  await AsyncStorage.setItem('refined', JSON.stringify(r));
  api.syncSettings().catch(console.warn);
}

/** For badges reached before dates were kept: replay the history and note the first day each one holds. */
export function pastDates(log: LogEntry[], home: Position | null, icons: string[]): Earned {
  const sorted = [...log].sort((a, b) => a.at - b.at);
  const found: Earned = {};
  sorted.forEach((e, i) => {
    const next = sorted[i + 1];
    if (next && new Date(next.at).toDateString() === new Date(e.at).toDateString()) return;
    for (const b of badges(sorted.slice(0, i + 1), home, undefined, e.at))
      if (b.have >= b.need && icons.includes(b.icon)) found[b.icon] ??= e.at;
  });
  for (const icon of icons) found[icon] ??= Date.now();
  return found;
}

/** Badges you have not got yet and are aiming for. */
export const getPinned = async (): Promise<string[]> => JSON.parse((await AsyncStorage.getItem('pinnedBadges')) || '[]');
export async function setPinned(icons: string[]) {
  await AsyncStorage.setItem('pinnedBadges', JSON.stringify(icons));
  api.syncSettings().catch(console.warn);
}
