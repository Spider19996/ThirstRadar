// SPDX-License-Identifier: GPL-3.0-or-later
// The tutorial's progress. It lives on this device only: nothing of it is ever sent to a friend or synced.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

type State = { done: string[]; off: boolean };
let state: State = { done: [], off: false };
let ready = false;
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
  return AsyncStorage.setItem('tour', JSON.stringify(next));
};
AsyncStorage.getItem('tour').then((v) => {
  try {
    const saved = JSON.parse(v ?? 'null');
    if (saved && Array.isArray(saved.done)) state = { done: saved.done.filter((d: unknown) => typeof d === 'string'), off: !!saved.off };
  } catch {}
  ready = true;
  listeners.forEach((l) => l());
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** `undefined` until the stored progress has been read. */
export const useTour = () => useSyncExternalStore(subscribe, () => (ready ? state : undefined), () => undefined);
export const finishPage = (page: string) => (state.done.includes(page) ? undefined : set({ ...state, done: [...state.done, page] }));
export const setTourOff = (off: boolean) => set({ ...state, off });
export const resetTour = () => set({ done: [], off: false });
