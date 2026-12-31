// SPDX-License-Identifier: GPL-3.0-or-later
// What a friend can be scolded for. Only the id travels, so nobody can send words of their own.

export const REASONS = [
  { id: 'forgot', icon: '📝', label: 'Nicht eingetragen', message: 'Trag dein Getränk ein!' },
  { id: 'late', icon: '⏰', label: 'Zu spät da', message: 'Wir warten schon.' },
  { id: 'noshow', icon: '👻', label: 'Nicht aufgetaucht', message: 'Nicht da? Wir lästern dann mal über dich.' },
  { id: 'silent', icon: '🔇', label: 'Meldet sich nicht', message: 'Lebst du noch?' },
  { id: 'home', icon: '🛋️', label: 'Lieber zuhause', message: 'Raus mit dir, komm dazu!' },
  { id: 'phone', icon: '📱', label: 'Nur am Handy', message: 'Du hängst nur am Handy!' },
  // Meant to take it easy and got hammered, or the other way round.
  { id: 'plan', icon: '🤡', label: 'Plan verfehlt', message: 'Dein Plan sah anders aus!' },
] as const;

export type Why = (typeof REASONS)[number]['id'];
/** Whatever a friend's app sends: an unknown or missing reason is the plain scolding. */
export const reason = (why?: unknown) => REASONS.find((r) => r.id === why) ?? REASONS[0];
