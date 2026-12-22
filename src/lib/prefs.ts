// SPDX-License-Identifier: GPL-3.0-or-later
// Personal settings that are never sent to anyone: they stay in the app's storage on this device.
import { t } from '@/lib/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Position } from '@/data/types';
import type { Spot } from './geo';
import { BASE_DRINKS, type Drink } from './drinks';
import type { Body, Sip } from './promille';

const read = async <T>(key: string, fallback: T): Promise<T> => JSON.parse((await AsyncStorage.getItem(key)) || 'null') ?? fallback;
const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

export const getHome = () => read<Position | null>('home', null);
export const setHome = (p: Position | null) => write('home', p);

export const getSpots = () => read<Spot[]>('spots', []);
export const setSpots = (spots: Spot[]) => write('spots', spots);
/** A visit is over when the app has not seen you there for this long: closed, it cannot see you leave. */
export const getVisitHours = () => read<number>('visitHours', 8);
export const setVisitHours = (hours: number) => write('visitHours', hours);
// 0 is "never ask again": what you have been asked about once stays noted.
export const getInside = async () => {
  const hours = await getVisitHours();
  return !hours || Date.now() - (await read('spotsSeen', 0)) < hours * 3_600_000 ? read<string[]>('spotsInside', []) : [];
};
export async function setInside(keys: string[]) {
  await write('spotsInside', (await getVisitHours()) ? keys : [...new Set([...(await read<string[]>('spotsInside', [])), ...keys])]);
  await write('spotsSeen', Date.now());
}

export const getBody = () => read<Body | null>('body', null);
export const setBody = (b: Body | null) => write('body', b);

/** With the size you last chose for each. */
export async function getDrinks(): Promise<Drink[]> {
  const sizes = await read<Record<string, number>>('sizes', {});
  const abvs = await read<Record<string, number>>('abvs', {});
  return [...BASE_DRINKS, ...(await read<Drink[]>('drinks', []))].map((d) => ({ ...d, ml: sizes[d.name] ?? d.ml, abv: abvs[d.name] ?? d.abv }));
}
/** Your own alcohol content for a drink; `null` restores the usual one. */
export async function setAbv(name: string, abv: number | null) {
  const abvs = await read<Record<string, number>>('abvs', {});
  if (abv === null) delete abvs[name];
  else abvs[name] = abv;
  await write('abvs', abvs);
}
export const setSize = async (name: string, ml: number) => write('sizes', { ...(await read<Record<string, number>>('sizes', {})), [name]: ml });
export async function addDrink(drink: Drink) {
  if ((await getDrinks()).some((d) => d.name.toLowerCase() === drink.name.toLowerCase()))
    throw new Error(t('Dieses Getränk gibt es schon.'));
  await write('drinks', [...(await read<Drink[]>('drinks', [])), drink]);
}
export const removeDrink = async (name: string) =>
  write('drinks', (await read<Drink[]>('drinks', [])).filter((d) => d.name !== name));

/** What was drunk within the last day. */
export const getSips = async () => (await read<Sip[]>('sips', [])).filter((s) => s.at > Date.now() - 24 * 3_600_000);
export async function addSip(name: string) {
  const drink = (await getDrinks()).find((d) => d.name === name);
  if (drink?.abv) await write('sips', [...(await getSips()), { at: Date.now(), ml: drink.ml, abv: drink.abv }]);
}
/** Takes back the drink that was counted with a check-in started at `time`. */
export async function removeSipSince(time: number) {
  const sips = await getSips();
  const first = sips.findIndex((s) => s.at >= time && s.at < time + 5 * 60_000);
  if (first >= 0) await write('sips', sips.filter((_, i) => i !== first));
}
export const clearSips = () => write('sips', []);
export const removeLastSip = async () => write('sips', (await getSips()).slice(0, -1));

/** Whose name a notification shows: the nickname you gave a friend (default) or the name they chose themselves. */
export const getNotifyName = async () => (await read<'nickname' | 'username'>('notifyName', 'nickname'));
export const setNotifyName = (mode: 'nickname' | 'username') => write('notifyName', mode);
