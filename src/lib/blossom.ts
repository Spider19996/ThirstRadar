// SPDX-License-Identifier: GPL-3.0-or-later
// Pictures in full size do not fit into a Nostr message, so they go to public Blossom servers
// (https://github.com/hzrd149/blossom): a file is found by the SHA-256 of its bytes, which is also how its
// content is checked. Only the address travels to friends, inside the encrypted message.
//
// The servers take only real pictures, so they are stored as they are, without encryption. They are
// re-encoded on the device first, which drops the camera's metadata (place, time, device). Whoever knows
// the address, and the server's operator, can see the picture; the address is a long random-looking hash
// that only friends get.
import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure';

import type { Picture } from '../data/types.ts';

/** Each picture goes to all of them, so that one that is down or deletes it does not matter. */
export const SERVERS = ['https://blossom.primal.net', 'https://cdn.nostrcheck.me', 'https://files.sovbit.host'];

const HEX = /^[0-9a-f]{64}$/;
/** Pictures are fetched from these servers only (the page's content security policy allows nothing else). */
const trusted = [...SERVERS];
const known = (url: string) => trusted.some((server) => url.startsWith(`${server}/`));
/** For tests: more servers whose addresses are believed. */
export const trustServers = (more: string[]) => void trusted.push(...more);

export async function sha256(bytes: Uint8Array) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The permission to upload this one file, signed with a key made for it alone: no server learns who you are. */
function permit(x: string) {
  const at = Math.floor(Date.now() / 1000);
  const event = finalizeEvent({ kind: 24242, created_at: at, content: 'Upload', tags: [['t', 'upload'], ['x', x], ['expiration', String(at + 600)]] }, generateSecretKey());
  return `Nostr ${btoa(JSON.stringify(event))}`;
}

/** Uploads to every server; resolves to the picture's address once at least one has it. */
export async function upload(bytes: Uint8Array, size: { w: number; h: number }, servers = SERVERS, type = 'image/jpeg'): Promise<Picture> {
  const x = await sha256(bytes);
  const results = await Promise.allSettled(
    servers.map(async (server) => {
      const res = await fetch(`${server}/upload`, {
        method: 'PUT',
        headers: { Authorization: permit(x), 'Content-Type': type, 'X-SHA-256': x },
        body: bytes as BodyInit,
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`${server}: ${res.status} ${res.headers.get('x-reason') ?? ''}`);
      const answer = await res.json().catch(() => ({}));
      // A server that changed the file would serve something else than what friends check for.
      if (answer.sha256 && answer.sha256 !== x) throw new Error(`${server}: changed the file`);
      return typeof answer.url === 'string' && known(answer.url) ? answer.url : `${server}/${x}`;
    }),
  );
  const urls = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value as string] : []));
  if (!urls.length) {
    console.warn(results);
    throw new Error('upload');
  }
  return { x, urls, w: Math.round(size.w), h: Math.round(size.h) };
}

/** The picture's bytes from the first server that still has them unchanged. */
export async function download(picture: Picture): Promise<Uint8Array> {
  for (const url of picture.urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if ((await sha256(bytes)) === picture.x) return bytes;
    } catch {
      // The next one.
    }
  }
  throw new Error('gone');
}

/** Checks an address that came from a friend: only our picture servers, and only what a picture needs. */
export function checkPicture(v: unknown): Picture | undefined {
  const p = v as Partial<Picture> | null;
  if (!p || typeof p !== 'object' || typeof p.x !== 'string' || !HEX.test(p.x) || !Array.isArray(p.urls)) return undefined;
  const urls = p.urls.filter((u): u is string => typeof u === 'string' && u.length <= 300 && known(u)).slice(0, 6);
  const w = Number(p.w);
  const h = Number(p.h);
  if (!urls.length || !(w > 0 && w <= 10_000) || !(h > 0 && h <= 10_000)) return undefined;
  return { x: p.x, urls, w: Math.round(w), h: Math.round(h) };
}

// Kept on the device: once received, a picture stays even if every server forgets it.
const CACHE = 'pictures';
const shown = new Map<string, Promise<string>>();

/** An address the page can show, from the device's own copy or, the first time, from a server. */
export function pictureUrl(picture: Picture): Promise<string> {
  let url = shown.get(picture.x);
  if (!url) {
    url = (async () => {
      const key = `/picture/${picture.x}`;
      const cache = typeof caches === 'undefined' ? undefined : await caches.open(CACHE).catch(() => undefined);
      const kept = await cache?.match(key);
      const blob = kept
        ? await kept.blob()
        : await download(picture).then(async (bytes) => {
            const fresh = new Blob([bytes as BlobPart], { type: 'image/jpeg' });
            await cache?.put(key, new Response(fresh)).catch(() => {});
            return fresh;
          });
      return URL.createObjectURL(blob);
    })();
    url.catch(() => shown.delete(picture.x));
    shown.set(picture.x, url);
  }
  return url;
}

/** Your own picture goes into the device's copy right away, so it shows without a download. */
export async function keepPicture(picture: Picture, bytes: Uint8Array) {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(CACHE).catch(() => undefined);
  await cache?.put(`/picture/${picture.x}`, new Response(new Blob([bytes as BlobPart], { type: 'image/jpeg' }))).catch(() => {});
}

/** Removes the device's copy, for a post taken back. */
export async function forgetPicture(x: string) {
  shown.delete(x);
  if (typeof caches === 'undefined') return;
  await (await caches.open(CACHE).catch(() => undefined))?.delete(`/picture/${x}`);
}
