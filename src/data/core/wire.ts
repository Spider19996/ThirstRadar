// SPDX-License-Identifier: GPL-3.0-or-later
// Sealing and opening messages (NIP-59).
import * as nip44 from 'nostr-tools/nip44';
import { WRAP, SEAL, RUMOR, now } from './consts.ts';
import type { Message } from './types.ts';
import { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent, type Event } from 'nostr-tools/pure';

/** Encrypt for `to` so that relays learn neither content nor sender. */
export function wrap(message: Message, from: Uint8Array, to: string, ttl: number): Event {
  const me = getPublicKey(from);
  const rumor = { pubkey: me, kind: RUMOR, created_at: now(), tags: [['p', to]], content: JSON.stringify(message) };
  const seal = finalizeEvent(
    { kind: SEAL, created_at: now(), tags: [], content: nip44.encrypt(JSON.stringify(rumor), nip44.getConversationKey(from, to)) },
    from,
  );
  const once = generateSecretKey();
  return finalizeEvent(
    {
      kind: WRAP,
      created_at: now(),
      tags: [['p', to], ['expiration', String(now() + Math.ceil(ttl))]],
      content: nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(once, to)),
    },
    once,
  );
}

/** Returns the authenticated sender and message, or null for anything forged or foreign. */
export function unwrap(event: Event, me: Uint8Array, keys = new Map<string, Uint8Array>()): { from: string; message: Message } | null {
  try {
    const seal = JSON.parse(nip44.decrypt(event.content, nip44.getConversationKey(me, event.pubkey)));
    if (seal.kind !== SEAL || !verifyEvent(seal)) return null;
    // Working out the key takes longer than reading the message, and a friend's is always the same.
    const key = keys.get(seal.pubkey) ?? nip44.getConversationKey(me, seal.pubkey);
    keys.set(seal.pubkey, key);
    const rumor = JSON.parse(nip44.decrypt(seal.content, key));
    // Only the seal is signed: without this check anybody could claim to be anybody.
    if (rumor.pubkey !== seal.pubkey) return null;
    const message = JSON.parse(rumor.content) as Message;
    return typeof message?.at === 'number' ? { from: seal.pubkey, message } : null;
  } catch {
    return null;
  }
}
