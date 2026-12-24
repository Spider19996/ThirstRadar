// SPDX-License-Identifier: GPL-3.0-or-later
// Dates and times as the app writes them, in the chosen language.
import { locale } from './i18n.ts';

const formats: Record<string, Intl.DateTimeFormat> = {};
/** Making a format takes ten times as long as using it, and a long log has thousands of dates, so each is made once. */
function write(at: number | string, options: Intl.DateTimeFormatOptions) {
  const date = new Date(at);
  if (Number.isNaN(+date)) return String(date);
  // On a journey the time zone changes while the app stays open.
  const key = [locale(), new Date().getTimezoneOffset(), ...Object.keys(options)].join();
  return (formats[key] ??= new Intl.DateTimeFormat(locale(), options)).format(date);
}

/** "Fr., 14.03., 20:15" */
export const dateTime = (at: number | string) =>
  write(at, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/** "20:15" */
export const clock = (at: number | string) => write(at, { hour: '2-digit', minute: '2-digit' });
