// SPDX-License-Identifier: GPL-3.0-or-later
// The chosen language of this device; empty follows the system.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { deviceLang, setLang, type Lang } from './i18n';

export type Choice = Lang | '';
let choice: Choice = '';
const listeners = new Set<() => void>();
const apply = (next: Choice) => {
  choice = next;
  setLang(next || deviceLang());
  listeners.forEach((l) => l());
};

export const languageReady = AsyncStorage.getItem('lang').then((v) => apply(v === 'de' || v === 'en' ? v : ''));

export const chooseLang = (next: Choice) => {
  apply(next);
  return AsyncStorage.setItem('lang', next);
};

export const useLangChoice = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => choice,
    () => choice,
  );
