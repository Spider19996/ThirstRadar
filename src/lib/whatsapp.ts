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

type ContactPicker = { select(properties: string[], options?: { multiple?: boolean }): Promise<{ tel?: string[] }[]> };
const picker = () => (typeof navigator !== 'undefined' ? (navigator as { contacts?: ContactPicker }).contacts : undefined);

/** The contact picker exists in Chrome on Android only; elsewhere the number is typed. */
export const canPickContact = () => !!picker() && typeof window !== 'undefined' && 'ContactsManager' in window;

/**
 * Lets the user choose one contact in the system's own list and returns its first number. The app sees
 * only that one contact, never the address book, and nothing is uploaded. Null if nothing was chosen.
 */
export async function pickContactNumber(): Promise<string | null> {
  const [contact] = (await picker()?.select(['tel'], { multiple: false })) ?? [];
  return contact?.tel?.find((n) => whatsappNumber(n)) ?? contact?.tel?.[0] ?? null;
}
