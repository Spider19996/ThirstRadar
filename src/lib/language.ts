// SPDX-License-Identifier: GPL-3.0-or-later
// The chosen language of this device; empty follows the system.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { deviceLang, isLang, setLang, t, type Lang } from './i18n';

export type Choice = Lang | '';
let choice: Choice = '';
// Nothing is drawn before this, or the first screen would come up in German.
let ready = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const apply = async (next: Choice) => {
  await setLang(next || deviceLang());
  choice = next;
  tell();
};

const start = async () => {
  const stored = await AsyncStorage.getItem('lang').catch(() => null);
  const first = isLang(stored) ? stored : '';
  // A second try, as a phone that has just woken up is often not online yet. After that German is better than nothing.
  await apply(first).catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => apply(first))).catch(console.warn);
  ready = true;
  tell();
};
void start();

/** The choice only counts once its texts are there. */
export const chooseLang = async (next: Choice) => {
  try {
    await apply(next);
  } catch {
    throw new Error(t('Die Sprache konnte nicht geladen werden. Bist du online?'));
  }
  await AsyncStorage.setItem('lang', next);
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useLangChoice = () => useSyncExternalStore(subscribe, () => choice, () => choice);
export const useLangReady = () => useSyncExternalStore(subscribe, () => ready, () => ready);
