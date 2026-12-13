// SPDX-License-Identifier: GPL-3.0-or-later
// Whether profile pictures are shown at all; a choice of this device.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

let hidden = false;
const listeners = new Set<() => void>();
const set = (value: boolean) => {
  hidden = value;
  listeners.forEach((l) => l());
};
AsyncStorage.getItem('hideAvatars').then((v) => set(v === '1'));

export const setAvatarsHidden = (value: boolean) => {
  set(value);
  return AsyncStorage.setItem('hideAvatars', value ? '1' : '');
};

export const useAvatarsHidden = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => hidden,
    () => hidden,
  );
