// SPDX-License-Identifier: GPL-3.0-or-later
import { en } from './en.ts';
import { es } from './es.ts';
import { fr } from './fr.ts';
import { it } from './it.ts';
import { nl } from './nl.ts';

export type Lang = 'de' | 'en' | 'fr' | 'es' | 'it' | 'nl';
/** The languages to choose from, each written in itself. German is the language of the code itself. */
export const LANGUAGES: [Lang, string][] = [['de', 'Deutsch'], ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'], ['nl', 'Nederlands']];
const TABLES: Record<Exclude<Lang, 'de'>, Record<string, string>> = { en, fr, es, it, nl };
const LOCALES: Record<Lang, string> = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', nl: 'nl-NL' };

export const isLang = (v: unknown): v is Lang => LANGUAGES.some(([code]) => code === v);
export const deviceLang = (): Lang => {
  const own = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2);
  return isLang(own) ? own : 'en';
};
let lang = deviceLang();

export const setLang = (next: Lang) => {
  lang = next;
};
export const locale = () => LOCALES[lang];

/** `{name}` in the text is filled from `vars`. Unknown texts, such as own drinks, stay as they are. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const found = lang === 'de' ? text : (TABLES[lang][text] ?? en[text] ?? text);
  return vars ? found.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? String(vars[key]) : all)) : found;
}
