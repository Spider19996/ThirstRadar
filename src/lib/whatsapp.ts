// SPDX-License-Identifier: GPL-3.0-or-later
// No chat of our own: the button hands over to the chat people already use.

/** Digits in international form, or null. A single leading zero is read as a German number. */
export function whatsappNumber(input: string): string | null {
  const raw = input.replace(/\(0\)|[\s()/.-]/g, '');
  if (!/^\+?\d+$/.test(raw)) return null;
  const digits = raw.startsWith('+') ? raw.slice(1) : raw.startsWith('00') ? raw.slice(2) : raw.replace(/^0/, '49');
  return /^[1-9]\d{6,14}$/.test(digits) ? digits : null;
}

export const whatsappUrl = (number: string) => `https://wa.me/${number}`;
