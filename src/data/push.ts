// SPDX-License-Identifier: GPL-3.0-or-later
// Rings friends through our forwarder (worker/push.js). The text is encrypted here for each friend's
// browser (RFC 8291), so the forwarder and the push service cannot read it.

/** What a notification says. The receiving service worker turns it into words (public/sw.js). */
export type PushNote = {
  kind: 'scold' | 'zimmermann' | 'checkin' | 'ask' | 'accepted' | 'declined' | 'coming' | 'cheers' | 'retract' | 'mood' | 'meetup' | 'meetupEdit' | 'meetupEnd' | 'rsvp' | 'reminder' | 'post';
  /** Public key of the sender, so that one friend's news does not replace another's. */
  from: string;
  name: string;
  /** With a cheers, what was sent instead of the mugs. */
  emoji?: string;
  /** For a post, its caption; for a mood, its emoji; for a meetup, its title (`at` is when it starts); for an answer, yes, maybe or no (`place` is the title). */
  drink: string;
  place?: string;
  /** Whether a spot on the map came with it. */
  spot?: boolean;
  at: number;
  /** For a reminder: which plan it belongs to, and when the forwarder should deliver it (milliseconds). `cancel` withdraws it instead. */
  key?: string; deliverAt?: number; cancel?: boolean;
  /** Seconds the service worker waits before showing it; only for tests. */
  delay?: number;
};

const url = process.env.EXPO_PUBLIC_PUSH_URL;
export const canForward = !!url;

const fromBase64 = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const utf8 = (text: string) => new TextEncoder().encode(text);
const join = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (all.set(p, at), at + p.length), 0);
  return all;
};
type Bytes = Uint8Array<ArrayBuffer>;
const hkdf = async (salt: Bytes, secret: Bytes, info: Bytes, length: number) => {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
};

/** The body of a Web Push message, `aes128gcm` as in RFC 8291. */
export async function encryptPush(text: string, p256dh: string, auth: string) {
  const theirs = fromBase64(p256dh);
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const mine = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const theirKey = await crypto.subtle.importKey('raw', theirs, curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, mine.privateKey, 256));
  const secret = await hkdf(fromBase64(auth), shared, join(utf8('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, utf8('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, secret, utf8('Content-Encoding: nonce\0'), 12);
  // 2 marks the last (and only) record.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(utf8(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}

/** A token is the push address, with the browser's keys after a `#`; older ones are the address only. */
export async function sendPush(tokens: string[], note: PushNote) {
  if (!url || !tokens.length) return;
  const endpoints: string[] = [];
  const bodies: (string | null)[] = [];
  for (const token of tokens) {
    const [endpoint, keys] = token.split('#');
    const [p256dh, auth] = keys?.split('.') ?? [];
    endpoints.push(endpoint);
    // Without usable keys the friend still gets the general notification.
    bodies.push(p256dh && auth ? await encryptPush(JSON.stringify(note), p256dh, auth).then(toBase64).catch(() => null) : null);
  }
  // A reminder is held by the forwarder under a name that is unique to the plan and the device.
  const ids = note.key ? endpoints.map((endpoint) => `${note.key}|${endpoint.slice(-24)}`) : undefined;
  const post = (data: object) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  if (note.cancel) await post({ cancel: ids });
  else {
    const answer = await post({ endpoints, bodies, ...(note.deliverAt && { at: Math.floor(note.deliverAt / 1000), ids }) });
    if (!answer.ok) throw new Error(`Push: ${answer.status}`);
    // 200 instead of 204: a push service refused some of them.
    if (answer.status === 200) return ((await answer.json().catch(() => null))?.failed ?? []) as (number | string)[];
  }
}
