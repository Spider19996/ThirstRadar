// SPDX-License-Identifier: GPL-3.0-or-later
// The tutorial's progress. It lives on this device only: nothing of it is ever sent to a friend or synced.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

type State = { done: string[]; off: boolean };

/** A page can have views of its own (the log's ranking, the plans); each has its own short tour. */
let subpage = '';
const subs = new Set<() => void>();
export const setSubpage = (name: string) => {
  subpage = name;
  subs.forEach((l) => l());
};
export const useSubpage = () =>
  useSyncExternalStore((l) => (subs.add(l), () => void subs.delete(l)), () => subpage, () => subpage);

/** Told whenever the progress changes, so that it can reach the other devices of the account. */
let syncer: () => unknown = () => {};
export const onTourChange = (fn: () => unknown) => {
  syncer = fn;
};
let state: State = { done: [], off: false };
let ready = false;
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
  return AsyncStorage.setItem('tour', JSON.stringify(next)).then(() => syncer());
};
/** Reads what is stored; also after another device of the account sent its progress. */
export const loadTour = () =>
  AsyncStorage.getItem('tour').then((v) => {
    try {
      const saved = JSON.parse(v ?? 'null');
      if (saved && Array.isArray(saved.done)) state = { done: saved.done.filter((d: unknown) => typeof d === 'string'), off: !!saved.off };
    } catch {}
    ready = true;
    listeners.forEach((l) => l());
  });
loadTour();

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** `undefined` until the stored progress has been read. */
export const useTour = () => useSyncExternalStore(subscribe, () => (ready ? state : undefined), () => undefined);
export const finishPage = (page: string) => (state.done.includes(page) ? undefined : set({ ...state, done: [...state.done, page] }));
export const setTourOff = (off: boolean) => set({ ...state, off });
/** Counts the resets, so that a note which was on its last step starts again at the first. */
let epoch = 0;
export const useTourEpoch = () => useSyncExternalStore(subscribe, () => epoch, () => epoch);
export const resetTour = () => {
  epoch += 1;
  return set({ done: [], off: false });
};

// A control the tour made the user open (a menu) is closed again when the tour moves on by its own button.
const closers = new Set<() => unknown>();
export const onTourClose = (fn: () => unknown) => {
  closers.add(fn);
  return () => void closers.delete(fn);
};
export const closeTourMenus = () => closers.forEach((fn) => fn());
