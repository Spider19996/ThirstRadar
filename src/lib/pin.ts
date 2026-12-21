// SPDX-License-Identifier: GPL-3.0-or-later
// The six-digit code that a signed-in phone shows and a new device asks for, such as 123-456.

/** Six random digits, without bias. */
export function newPin() {
  const random = new Uint32Array(1);
  do crypto.getRandomValues(random);
  while (random[0] >= 4_294_000_000);
  return String(random[0] % 1_000_000).padStart(6, '0');
}

export const showPin = (pin: string) => `${pin.slice(0, 3)}-${pin.slice(3)}`;
/** What a person typed, as six digits (spaces and dashes do not matter). */
export const readPin = (typed: string) => typed.replace(/\D/g, '');
