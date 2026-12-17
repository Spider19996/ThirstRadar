// SPDX-License-Identifier: GPL-3.0-or-later
// Whether badges show their effects; a choice of this device.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

let off = false;
const listeners = new Set<() => void>();
const set = (value: boolean) => {
  off = value;
  listeners.forEach((l) => l());
};
AsyncStorage.getItem('noEffects').then((v) => set(v === '1'));

export const setEffectsOff = (value: boolean) => {
  set(value);
  return AsyncStorage.setItem('noEffects', value ? '1' : '');
};

export const useEffectsOff = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => off,
    () => off,
  );
