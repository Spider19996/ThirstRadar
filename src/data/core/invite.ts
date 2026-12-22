// SPDX-License-Identifier: GPL-3.0-or-later
// Invite codes and signing in another device.
import * as nip19 from 'nostr-tools/nip19';
import { LINK, WRAP } from './consts.ts';
import type { State } from './types.ts';
import { unwrap } from './wire.ts';
import { SimplePool } from 'nostr-tools/pool';
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';

export const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
/** Eight characters that stand for a full invite code, as long as that code is valid. */
export const shortCode = async (full: string) => Array.from((await digest(`invite:${full}`)).slice(0, 8), (b) => ALPHABET[b % 32]).join('');
/** Both sides derive the same mailbox from the short code; slow on purpose, against guessing. */
export async function mailbox(short: string) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(short), 'PBKDF2', false, ['deriveBits']);
  const salt = new TextEncoder().encode('durstradar-invite');
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200_000 }, material, 256));
}
/** The short code in what somebody typed or pasted, such as a whole invitation message. */
export const findShortCode = (input: string) => {
  const found = input.toUpperCase().match(/\b[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}\b/)?.[0] ?? input.toUpperCase().replace(/[\s-]/g, '');
  return /^[2-9A-HJ-NP-Z]{8}$/.test(found.replace('-', '')) ? found.replace('-', '') : undefined;
};

export const codeOf = (sk: Uint8Array, s: State) => `${nip19.npubEncode(getPublicKey(sk))}.${s.secret}`;

/** For a device that is not signed in yet: show `code`, and `offer` resolves once another device answers it. */
export function createLink(relays: string[]) {
  const me = generateSecretKey();
  const pool = new SimplePool();
  let stopped = false;
  const offer = (async () => {
    while (!stopped) {
      const events = await pool.querySync(relays, { kinds: [WRAP], '#p': [getPublicKey(me)] }, { maxWait: 3000 });
      for (const e of events) {
        const message = unwrap(e, me)?.message;
        if (message?.t === 'link' && typeof message.pin === 'string' && /^\d{6}$/.test(message.pin)) return { key: message.key, pin: message.pin };
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    return null;
  })();
  return { code: LINK + nip19.npubEncode(getPublicKey(me)), offer, stop: () => void (stopped = true) };
}
