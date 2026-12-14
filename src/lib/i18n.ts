// SPDX-License-Identifier: GPL-3.0-or-later
import { en } from './en.ts';

export type Lang = 'de' | 'en';

export const deviceLang = (): Lang => (Intl.DateTimeFormat().resolvedOptions().locale.startsWith('de') ? 'de' : 'en');
let lang = deviceLang();

export const setLang = (next: Lang) => {
  lang = next;
};
export const locale = () => (lang === 'de' ? 'de-DE' : 'en-GB');

/** `{name}` in the text is filled from `vars`. Unknown texts, such as own drinks, stay as they are. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const found = lang === 'de' ? text : (en[text] ?? text);
  return vars ? found.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? String(vars[key]) : all)) : found;
}
