// SPDX-License-Identifier: GPL-3.0-or-later
// The chosen look of this device; empty follows the system.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

export type Theme = '' | 'light' | 'dark' | 'oled' | 'custom';
/** The two colours somebody picks; the rest is worked out from them. */
export type Custom = { bg: string; accent: string; /** The boxes; worked out from the background when not chosen. */ card?: string };
export const DEFAULT_CUSTOM: Custom = { bg: '#14110b', accent: '#f2a900' };
const shared = { accent: '#f2a900', onAccent: '#1b1400' };
const PALETTES = {
  light: { bg: '#fffaf0', card: '#f7edd6', text: '#231c0a', dim: '#756a4c', ...shared },
  dark: { bg: '#14110b', card: '#231e14', text: '#fdf6e3', dim: '#b3a98f', ...shared },
  // Pure black switches OLED pixels off.
  oled: { bg: '#000000', card: '#121212', text: '#fdf6e3', dim: '#a8a08a', ...shared },
};

let choice: Theme = '';
let custom: Custom = DEFAULT_CUSTOM;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: string, b: string, share: number) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * share));
/** How bright a colour looks, 0 to 1. */
const lightness = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const isColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

/** All colours of the app from a background and an accent: text, cards and the like follow by themselves. */
export function derive({ bg, accent, card }: Custom) {
  const dark = lightness(bg) < 0.4;
  const text = dark ? '#fdf6e3' : '#231c0a';
  // Text on the accent is black or white, whichever reads better; an accent too close to the background is pulled away from it.
  const apart = Math.abs(lightness(accent) - lightness(bg)) < 0.12 ? mix(accent, dark ? '#ffffff' : '#000000', 0.45) : accent;
  return { bg, card: isColor(card) ? card : mix(bg, dark ? '#ffffff' : '#000000', dark ? 0.08 : 0.06), text, dim: mix(text, bg, 0.35), accent: apart, onAccent: lightness(apart) > 0.35 ? '#1b1400' : '#ffffff' };
}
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
AsyncStorage.getItem('themeColors').then((v) => {
  try {
    const c = JSON.parse(v ?? 'null');
    if (isColor(c?.bg) && isColor(c?.accent)) custom = { bg: c.bg, accent: c.accent, card: isColor(c.card) ? c.card : undefined };
  } catch {}
  return AsyncStorage.getItem('theme').then((t) => apply(t === 'light' || t === 'dark' || t === 'oled' || t === 'custom' ? t : ''));
});

export const getCustom = () => custom;
export const chooseColors = (next: Custom) => {
  custom = next;
  choice = 'custom';
  listeners.forEach((l) => l());
  return Promise.all([AsyncStorage.setItem('themeColors', JSON.stringify(next)), AsyncStorage.setItem('theme', 'custom')]);
};

export const chooseTheme = (next: Theme) => {
  apply(next);
  return AsyncStorage.setItem('theme', next);
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useThemeChoice = () => useSyncExternalStore(subscribe, () => choice, () => choice);

/** The colors to draw with, and whether they are dark ones. */
export function useTheme() {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const name = useThemeChoice() || system;
  const picked = useSyncExternalStore(subscribe, () => custom, () => custom);
  if (name === 'custom') {
    const colors = derive(picked);
    return { colors, dark: lightness(colors.bg) < 0.4 };
  }
  return { colors: PALETTES[name], dark: name !== 'light' };
}
