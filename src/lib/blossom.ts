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

/**
 * Picture servers tried out beforehand, and where they stand as far as the address tells. The operator can add others by
 * their address. Addresses from friends are believed only for these and those in the signed list.
 */
export const KNOWN_SERVERS: Record<string, string> = {
  'blossom.primal.net': '🇩🇪 Deutschland',
  'files.sovbit.host': '🇫🇮 Finnland',
  'media.monostr.com': '🇫🇮 Finnland',
  // Spares. They hide behind a network of distributors, so nobody can tell where they stand.
  'cdn.nostrcheck.me': 'Standort unbekannt',
  'media.openresist.com': 'Standort unbekannt',
  '24242.io': 'Standort unbekannt',
  'milo.nostria.app': 'Standort unbekannt',
  'mibo.nostria.app': 'Standort unbekannt',
  'blssm.us': 'Standort unbekannt',
  'blossom.jumble.social': 'Standort unbekannt',
};
/** `use`: each picture goes to all of them, so that one that is down or deletes it does not matter. `next` step in, in this order, when fewer than two take it. `old`: added by the operator once and removed again; what lies there can still be fetched. */
export type Servers = { use: string[]; next: string[]; old?: string[] };
export const BUILT_IN_SERVERS: Servers = { use: Object.keys(KNOWN_SERVERS).slice(0, 3), next: Object.keys(KNOWN_SERVERS).slice(3) };
export const serverUrl = (name: string) => (name.startsWith('localhost') ? `http://${name}` : `https://${name}`);
/** Every picture has to be in two places. */
const COPIES = 2;
let servers = BUILT_IN_SERVERS;
export const currentServers = () => servers;
/** Takes over what the operator chose (see data/relayChoice.ts). */
export function setServers(chosen: Servers) {
  servers = chosen;
  for (const url of [...chosen.use, ...chosen.next, ...(chosen.old ?? [])].map(serverUrl)) if (!trusted.includes(url)) trusted.push(url);
}

const HEX = /^[0-9a-f]{64}$/;
/** Pictures are fetched from these servers only: a friend's message cannot make the app call anywhere else. */
const trusted = Object.keys(KNOWN_SERVERS).map(serverUrl);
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

/** Hands the file to one server; resolves to its address there. */
async function put(server: string, bytes: Uint8Array, x: string, type: string): Promise<string> {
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
}

/** Uploads to every server, and to the next in line while fewer than two took it; fails only when none did. */
export async function upload(bytes: Uint8Array, size: { w: number; h: number }, to?: string[], type = 'image/jpeg'): Promise<Picture> {
  const x = await sha256(bytes);
  const results = await Promise.allSettled((to ?? servers.use.map(serverUrl)).map((server) => put(server, bytes, x, type)));
  const urls = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  for (const server of to ? [] : servers.next.map(serverUrl)) {
    if (urls.length >= COPIES) break;
    await put(server, bytes, x, type).then((url) => urls.push(url), console.warn);
  }
  if (!urls.length) {
    console.warn(results);
    throw new Error('upload');
  }
  return { x, urls, w: Math.round(size.w), h: Math.round(size.h) };
}

/** The picture's bytes from the first server that still has them unchanged. */
export async function download(picture: Picture): Promise<Uint8Array> {
  // It may have been copied to servers its address does not name yet.
  const others = [...servers.use, ...servers.next].map(serverUrl).filter((server) => !picture.urls.some((url) => url.startsWith(`${server}/`)));
  for (const url of [...picture.urls, ...others.map((server) => `${server}/${picture.x}`)]) {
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

/** Whether a server has the picture; nothing when it does not answer. */
async function holds(server: string, x: string): Promise<boolean | undefined> {
  const ask = (mode: RequestMode) => fetch(`${server}/${x}`, { method: 'HEAD', mode, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  try {
    const res = await ask('cors');
    return res.ok ? true : res.status === 404 || res.status === 410 ? false : undefined;
  } catch {
    // Some leave out the header that lets the page read a "not found"; that they answer at all can still be told.
    return ask('no-cors').then(() => false, () => undefined);
  }
}

/** Something that is there, for those without a front page: a "not found" would show up as an error in the console. */
const ALIVE: Record<string, string> = { 'files.sovbit.host': '/.well-known/nostr/nip96.json' };
/** How long a server takes to answer, in ms, or nothing when it does not. */
export async function probeServer(name: string): Promise<number | undefined> {
  const from = Date.now();
  const ask = (mode: RequestMode) => fetch(`${serverUrl(name)}${ALIVE[name] ?? '/'}`, { method: 'HEAD', mode, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  const up = await ask('cors').then((res) => res.status < 500, () => ask('no-cors').then(() => true, () => false));
  return up ? Date.now() - from : undefined;
}

/** Tries out a server with a picture: whether it takes it and hands it out unchanged, also to this page. */
export async function keepsPicture(name: string, bytes: Uint8Array): Promise<boolean> {
  try {
    const x = await sha256(bytes);
    await put(serverUrl(name), bytes, x, 'image/jpeg');
    const res = await fetch(`${serverUrl(name)}/${x}`, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    return res.ok && (await sha256(new Uint8Array(await res.arrayBuffer()))) === x;
  } catch (e) {
    console.warn(e);
    return false;
  }
}

/** What came of comparing the servers. */
export type PictureReport = { at: number; total: number; /** On one server only. */ single: number; /** On none any more, nor on this device. */ gone: number; servers: Record<string, { held: number; refused: number; down: boolean; /** Why it refused the last one. */ reason?: string }> };

/** Looks for each picture on every server in use and brings it to those that lack it. */
export async function spreadPictures(pictures: Picture[]): Promise<PictureReport> {
  const list = [...new Map(pictures.map((p) => [p.x, p])).values()];
  const report: PictureReport = { at: Date.now(), total: list.length, single: 0, gone: 0, servers: Object.fromEntries(servers.use.map((name) => [name, { held: 0, refused: 0, down: false }])) };
  const queue = [...list];
  const work = async () => {
    for (let picture = queue.shift(); picture; picture = queue.shift()) {
      const { x } = picture;
      const lack: string[] = [];
      let copies = 0;
      await Promise.all(Object.entries(report.servers).map(async ([name, state]) => {
        if (state.down) return;
        const there = await holds(serverUrl(name), x);
        if (there) {
          copies++;
          state.held++;
        } else if (there === undefined) state.down = true;
        else lack.push(name);
      }));
      if (lack.length) {
        const bytes = await pictureBytes(picture).catch(() => undefined);
        if (bytes)
          await Promise.all(lack.map((name) => put(serverUrl(name), bytes, x, 'image/jpeg').then(() => { copies++; report.servers[name].held++; }, (e) => { report.servers[name].refused++; report.servers[name].reason = String(e?.message ?? e).replace(`${serverUrl(name)}: `, '').slice(0, 200); })));
        else if (!copies) report.gone++;
      }
      if (copies === 1) report.single++;
    }
  };
  await Promise.all([work(), work(), work()]);
  return report;
}

/** From the device's own copy or a server. */
async function pictureBytes(picture: Picture) {
  const cache = typeof caches === 'undefined' ? undefined : await caches.open(CACHE).catch(() => undefined);
  const kept = await cache?.match(`/picture/${picture.x}`);
  const bytes = kept && new Uint8Array(await kept.arrayBuffer());
  return bytes && (await sha256(bytes)) === picture.x ? bytes : download(picture);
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
