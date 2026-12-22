// SPDX-License-Identifier: GPL-3.0-or-later
export type Lang = 'de' | 'en' | 'fr' | 'es' | 'it' | 'nl';
/** The languages to choose from, each written in itself. German is the language of the code itself. */
export const LANGUAGES: [Lang, string][] = [['de', 'Deutsch'], ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'], ['nl', 'Nederlands']];
type Table = Record<string, string>;
// Each language is a file of its own, so that nobody downloads the ones they do not read.
const FILES: Record<Exclude<Lang, 'de'>, () => Promise<Table>> = {
  en: () => import('./en.ts').then((m) => m.en),
  fr: () => import('./fr.ts').then((m) => m.fr),
  es: () => import('./es.ts').then((m) => m.es),
  it: () => import('./it.ts').then((m) => m.it),
  nl: () => import('./nl.ts').then((m) => m.nl),
};
const LOCALES: Record<Lang, string> = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', nl: 'nl-NL' };

export const isLang = (v: unknown): v is Lang => LANGUAGES.some(([code]) => code === v);
export const deviceLang = (): Lang => {
  const own = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2);
  return isLang(own) ? own : 'en';
};
let lang: Lang = 'de';
let table: Table = {};
let wanted: Lang = lang;

/** Loads the language and then speaks it. If its file cannot be had, everything stays as it was and this fails. */
export const setLang = async (next: Lang) => {
  wanted = next;
  const loaded = next === 'de' ? {} : await FILES[next]();
  // Somebody has chosen another one in the meantime.
  if (wanted !== next) return;
  lang = next;
  table = loaded;
};
export const currentLang = () => lang;
export const locale = () => LOCALES[lang];

/** `{name}` in the text is filled from `vars`. Unknown texts, such as own drinks, stay as they are. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const found = table[text] ?? text;
  return vars ? found.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? String(vars[key]) : all)) : found;
}
