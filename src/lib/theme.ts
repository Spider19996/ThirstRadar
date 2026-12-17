// SPDX-License-Identifier: GPL-3.0-or-later
// The chosen look of this device; empty follows the system.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

export type Theme = '' | 'light' | 'dark' | 'oled';
const shared = { accent: '#f2a900', onAccent: '#1b1400' };
const PALETTES = {
  light: { bg: '#fffaf0', card: '#f7edd6', text: '#231c0a', dim: '#756a4c', ...shared },
  dark: { bg: '#14110b', card: '#231e14', text: '#fdf6e3', dim: '#b3a98f', ...shared },
  // Pure black switches OLED pixels off.
  oled: { bg: '#000000', card: '#121212', text: '#fdf6e3', dim: '#a8a08a', ...shared },
};

let choice: Theme = '';
/** The colors in use, for what is drawn outside React (the map page). */
export let palette = PALETTES.light;
export const rememberPalette = (colors: typeof palette) => {
  palette = colors;
};
const listeners = new Set<() => void>();
const apply = (next: Theme) => {
  choice = next;
  listeners.forEach((l) => l());
};
AsyncStorage.getItem('theme').then((v) => apply(v === 'light' || v === 'dark' || v === 'oled' ? v : ''));

export const chooseTheme = (next: Theme) => {
  apply(next);
  return AsyncStorage.setItem('theme', next);
};

export const useThemeChoice = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => choice,
    () => choice,
  );

/** The colors to draw with, and whether they are dark ones. */
export function useTheme() {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const name = useThemeChoice() || system;
  return { colors: PALETTES[name], dark: name !== 'light' };
}
