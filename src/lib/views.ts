// SPDX-License-Identifier: GPL-3.0-or-later
// Which view of a page is open (the log's ranking, the plans, adding a friend). Kept here so that the page
// and the sidebar of a wide screen, which lists the views under the page, show the same one.
import { useSyncExternalStore } from 'react';

const state: Record<string, string> = {};
const listeners = new Set<() => void>();

export const setView = (page: string, view: string) => {
  state[page] = view;
  listeners.forEach((l) => l());
};

export function useView<V extends string>(page: string, initial: V) {
  const view = useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => state[page] ?? initial,
    () => initial,
  ) as V;
  return [view, (next: V) => setView(page, next)] as const;
}

/** The views of each page, for the sidebar: key, icon and name. Every view's tab has the test ID `tour-tab-<page>-<view>`, which the tutorial points at. */
export const VIEWS: Record<string, { page: string; items: readonly (readonly [view: string, icon: string, label: string])[] }> = {
  index: { page: 'now', items: [['level', '🌡️', 'Promille'], ['now', '🍻', 'Gerade unterwegs'], ['plans', '📅', 'Verabredungen'], ['feed', '🖼️', 'Bilder']] },
  friends: { page: 'friends', items: [['list', '👥', 'Freunde'], ['add', '＋', 'Freund hinzufügen']] },
  history: { page: 'history', items: [['Verlauf', '🕘', 'Verlauf'], ['Karte', '📍', 'Karte'], ['Rangliste', '🏆', 'Rangliste'], ['Abzeichen', '🏅', 'Abzeichen']] },
};
