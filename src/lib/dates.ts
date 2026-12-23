// SPDX-License-Identifier: GPL-3.0-or-later
// Dates and times as the app writes them, in the chosen language.
import { locale } from './i18n.ts';

/** "Fr., 14.03., 20:15" */
export const dateTime = (at: number | string) =>
  new Date(at).toLocaleString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/** "20:15" */
export const clock = (at: number | string) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
