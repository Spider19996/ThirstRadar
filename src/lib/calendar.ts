// SPDX-License-Identifier: GPL-3.0-or-later
// A plan as an .ics file, which Google Calendar, Apple Calendar and most others open. It is made on the
// device and goes nowhere but the file you save.

const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const escape = (text: string) => text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);

export function icsFor(m: { key: string; title: string; place?: string; startsAt: number; hostName: string }, alarm: string, now = Date.now()) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DurstRadar//DE', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${m.key.replace(/[^\w:-]/g, '')}@durstradar`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(m.startsAt)}`,
    // Plans have no end; two hours are a sensible slot.
    `DTEND:${stamp(m.startsAt + 2 * 3_600_000)}`,
    `SUMMARY:${escape(m.title)}`,
    ...(m.place ? [`LOCATION:${escape(m.place)}`] : []),
    `DESCRIPTION:${escape(`DurstRadar · ${m.hostName}`)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(alarm)}`, 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n') + '\r\n';
}

/** Offers the file for saving or opening. */
export function addToCalendar(m: Parameters<typeof icsFor>[0], alarm: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([icsFor(m, alarm)], { type: 'text/calendar' }));
  link.download = `${m.title.replace(/[^\p{L}\p{N}]+/gu, '-') || 'verabredung'}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
