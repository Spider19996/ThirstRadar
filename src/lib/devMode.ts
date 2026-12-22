// SPDX-License-Identifier: GPL-3.0-or-later
// The developer's test mode: nothing of what you do reaches your friends.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

let quiet = false;
const listeners = new Set<() => void>();
const apply = (on: boolean) => {
  quiet = on;
  listeners.forEach((l) => l());
};
AsyncStorage.getItem('devQuiet').then((v) => apply(!!v));

export const setTestMode = async (on: boolean) => {
  // Test friends start with everything switched off each time.
  if (on) await AsyncStorage.multiRemove(['testFriend', 'testFriends']);
  if (on) await AsyncStorage.setItem('devQuiet', '1');
  else await AsyncStorage.removeItem('devQuiet');
  apply(on);
};

export const useTestMode = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => quiet,
    () => quiet,
  );
