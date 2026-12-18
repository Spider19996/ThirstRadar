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

/** The views of each page, for the sidebar: key, icon, name and what the tutorial points at. */
export const VIEWS: Record<string, { page: string; items: readonly (readonly [view: string, icon: string, label: string, testID?: string])[] }> = {
  index: { page: 'now', items: [['now', '🍻', 'Gerade unterwegs'], ['plans', '📅', 'Verabredungen', 'tour-plans-tab']] },
  friends: { page: 'friends', items: [['list', '👥', 'Freunde'], ['add', '➕', 'Freund hinzufügen', 'tour-add-tab']] },
  history: { page: 'history', items: [['Verlauf', '🕘', 'Verlauf'], ['Karte', '📍', 'Karte'], ['Rangliste', '🏆', 'Rangliste', 'tour-views'], ['Abzeichen', '🏅', 'Abzeichen']] },
};
