// SPDX-License-Identifier: GPL-3.0-or-later
// Short codes that two screens show, so that a person can see that they belong together.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Eight characters for an account (its public key in hex), such as K7QM-2X9A. */
export async function accountId(publicKey: string) {
  const id = Array.from((await digest(`account:${publicKey}`)).slice(0, 8), (b) => ALPHABET[b % 32]).join('');
  return `${id.slice(0, 4)}-${id.slice(4)}`;
}

/** Four digits for the code a new device shows (`durstradar-link:npub…`), such as 4821. */
export async function linkNumber(code: string) {
  const bytes = await digest(`link:${code.trim()}`);
  return String(((bytes[0] << 8) | bytes[1]) % 10000).padStart(4, '0');
}
