// SPDX-License-Identifier: GPL-3.0-or-later
// What a friend can be scolded for. Only the id travels, so nobody can send words of their own.

export const REASONS = [
  { id: 'forgot', icon: '📝', label: 'Nicht eingetragen', message: 'Dein Getränk ist nirgends gemeldet, Schwarztrinker!' },
  { id: 'late', icon: '⏰', label: 'Zu spät da', message: 'Du bist zu spät, sogar die Schildkröte war schneller!' },
  { id: 'noshow', icon: '👻', label: 'Nicht aufgetaucht', message: 'Nicht da? Wir lästern dann mal über dich.' },
  { id: 'silent', icon: '🔇', label: 'Meldet sich nicht', message: 'Meld dich, sonst verteilen wir dein Erbe!' },
  { id: 'home', icon: '🛋️', label: 'Lieber zuhause', message: 'Dein Sofa und du, wann ist die Hochzeit?' },
  { id: 'phone', icon: '📱', label: 'Nur am Handy', message: 'Dein Handy braucht auch mal eine Pause von dir!' },
  // Meant to take it easy and got hammered, or the other way round.
  { id: 'plan', icon: '🤡', label: 'Plan verfehlt', message: 'Dein Plan hat angerufen, er vermisst dich!' },
] as const;

export type Why = (typeof REASONS)[number]['id'];
/** Whatever a friend's app sends: an unknown or missing reason is the plain scolding. */
export const reason = (why?: unknown) => REASONS.find((r) => r.id === why) ?? REASONS[0];
