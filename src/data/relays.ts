// SPDX-License-Identifier: GPL-3.0-or-later
// Which relays everybody uses. The list can be changed for all without a new version of the app: it is
// published on the relays themselves, signed with a key only the operator has. Each app checks the signature.
import { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent, type Event } from 'nostr-tools/pure';
import { SimplePool, useWebSocketImplementation as setWebSocket } from 'nostr-tools/pool';

import { BUILT_IN_SERVERS, KNOWN_SERVERS, type Servers } from '../lib/blossom.ts';
import { noteSocket } from '../lib/errorLog.ts';

/** Sending into a connection that has just closed does nothing but fill the console; the library does it a lot after a hang-up. */
class QuietSocket extends WebSocket {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols);
    let opened = false;
    this.addEventListener('open', () => { opened = true; });
    this.addEventListener('close', (e) => { if (!e.wasClean) noteSocket(String(url), e.code, opened); });
  }
  send(data: Parameters<WebSocket['send']>[0]) {
    if (this.readyState <= WebSocket.OPEN) super.send(data);
  }
}
setWebSocket(QuietSocket);

/** Public half of the operator's key. A lost key needs a new one here. */
export const RELAY_ADMIN = 'b03fee600287f8d78a1b8d07a051f4c74a58ba821c07df69268985a5e7175c29';
/**
 * Relays tried out beforehand, and where they stand as far as address and distance tell. The operator can add
 * others by their address. The first five are in use unless a signed list says otherwise.
 */
export const KNOWN_RELAYS: Record<string, string> = {
  'nos.lol': '🇩🇪 Deutschland',
  'nostr.culturanerd.it': '🇩🇪 Deutschland',
  'relay.angor.io': '🇩🇪 Deutschland',
  'cs-relay.nostrdev.com': '🇩🇪 Deutschland',
  'freelay.sovbit.host': '🇫🇮 Finnland',
  // Spares.
  'relay.nostrhub.fr': '🇩🇪 Deutschland',
  'relay.veganostr.com': '🇩🇪 Deutschland',
  'relay.edufeed.org': '🇩🇪 Deutschland',
  'relay.camelus.app': '🇫🇮 Finnland',
  'nostr.hifish.org': '🇨🇭 Schweiz',
  // Only read, until what was sent to it before has run out.
  'relay.primal.net': 'Standort unbekannt',
};
/** Never fewer: every message has to be in two places. */
export const MIN_RELAYS = 2;
/** What lasts longest, a backup, is kept for a year. So long a removed relay is still read. */
const READ_ON = 400 * 24 * 3_600_000;
const KIND = 30078;
const TAG = 'durstradar-relays';

export interface RelayList {
  use: string[];
  /** Step in, in this order, for one in use that has been gone for days. Every app decides that for itself. */
  next: string[];
  /** The picture servers, likewise. */
  pictures: Servers;
  /** No longer written to, but read until then (ms). */
  read: { name: string; until: number }[];
  /** When it was signed, in seconds; the newest counts. */
  at: number;
  /** Every app that has not since then compares its mailbox on all relays and copies what one lacks (ms). */
  copyAt?: number;
}
export const BUILT_IN: RelayList = {
  use: ['nos.lol', 'nostr.culturanerd.it', 'relay.angor.io', 'cs-relay.nostrdev.com', 'freelay.sovbit.host'],
  next: ['relay.nostrhub.fr', 'relay.edufeed.org'],
  pictures: BUILT_IN_SERVERS,
  read: [{ name: 'relay.primal.net', until: Date.UTC(2028, 0, 1) }],
  at: 0,
};
export const urlOf = (name: string) => (name.startsWith('localhost') ? `ws://${name}` : `wss://${name}`);

/** A host, with a port or path if need be: nothing that could turn into another kind of address. */
export const isName = (name: unknown): name is string => typeof name === 'string' && name.length <= 100 && /^[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?(\/[\w./-]*)?$/.test(name) && (name.includes('.') || name.startsWith('localhost:'));
/** What somebody typed or pasted as the address of a relay. */
export function nameOf(typed: string) {
  const [, host, path] = /^(?:wss:\/\/)?([^/]*)(.*?)\/*$/i.exec(typed.trim()) ?? [];
  const name = `${(host ?? '').toLowerCase()}${path ?? ''}`;
  return isName(name) ? name : undefined;
}

/** A picture server: a host and nothing behind it. */
const isServer = (name: unknown): name is string => isName(name) && !name.includes('/');
export function serverNameOf(typed: string) {
  const name = /^(?:https:\/\/)?([^/]*)\/*$/i.exec(typed.trim())?.[1].toLowerCase();
  return isServer(name) ? name : undefined;
}

/** The list in a signed message, or nothing when anything about it is not right. */
export function readList(event: unknown, admin = RELAY_ADMIN): RelayList | undefined {
  try {
    const e = event as Event;
    if (e.kind !== KIND || e.pubkey !== admin || !verifyEvent(e)) return;
    if (!e.tags.some((tag) => tag[0] === 'd' && tag[1] === TAG)) return;
    const { use, next = [], read, copyAt, pictures } = JSON.parse(e.content) as RelayList;
    const good = [...new Set(use.filter(isName))];
    if (good.length < MIN_RELAYS) return;
    const some = (names: unknown) => (Array.isArray(names) ? [...new Set(names.filter(isServer))] : []);
    const old = some(pictures?.old);
    const servers: Servers = { use: some(pictures?.use), next: some(pictures?.next).filter((name) => !pictures.use.includes(name)), ...(old.length && { old }) };
    return { use: good, next: [...new Set(next.filter((name) => isName(name) && !good.includes(name)))], pictures: servers.use.length < MIN_RELAYS ? BUILT_IN_SERVERS : servers, read: read.filter((r) => isName(r.name) && !good.includes(r.name) && Number.isFinite(r.until)), at: e.created_at, ...(Number.isFinite(copyAt) && { copyAt }) };
  } catch {
    return;
  }
}

/** The next list. What drops out is still read, so nothing left there is lost. */
export type Change = Partial<Pick<RelayList, 'use' | 'next' | 'pictures' | 'copyAt'>>;
export function nextList(now: RelayList, change: Change): RelayList {
  const { use, next, pictures, copyAt } = { ...now, ...change };
  const until = Date.now() + READ_ON;
  const gone = now.use.filter((name) => !use.includes(name)).map((name) => ({ name, until }));
  const kept = now.read.filter((r) => !use.includes(r.name) && r.until > Date.now());
  // The known ones are always believed, others only as long as the list names them.
  const old = [...new Set([...(now.pictures.old ?? []), ...now.pictures.use, ...now.pictures.next])].filter((name) => !pictures.use.includes(name) && !pictures.next.includes(name) && !(name in KNOWN_SERVERS));
  return { use, next: next.filter((name) => !use.includes(name)), pictures: { use: pictures.use, next: pictures.next, ...(old.length && { old }) }, read: [...gone, ...kept], at: Math.max(Math.floor(Date.now() / 1000), now.at + 1), ...(copyAt && { copyAt }) };
}

/** Since when each relay has not answered (ms), and which ones stepped in and are read until when. */
export type Gaps = Record<string, number>;
/** So long one in use has to be gone before the next in line steps in. */
export const OUT_FOR = 3 * 24 * 3_600_000;
/**
 * What this device uses: the list, plus one from `next` for each that has been gone for days. The missing one stays in
 * use, so nothing changes for friends whose app sees it differently: the others still get every message.
 */
export function withStandIns(list: RelayList, gaps: Gaps, stoodIn: RelayList['read'], now = Date.now()) {
  const out = list.use.filter((name) => gaps[name] && now - gaps[name] >= OUT_FOR);
  const standIns = list.next.slice(0, out.length);
  const use = [...list.use, ...standIns];
  // What was sent to one that stepped in is read for as long as to one that was removed.
  const stood = [...standIns.map((name) => ({ name, until: now + READ_ON })), ...stoodIn.filter((r) => !standIns.includes(r.name) && r.until > now)];
  const read = [...list.read, ...stood].filter((r, i, all) => r.until > now && !use.includes(r.name) && all.findIndex((o) => o.name === r.name) === i);
  return { use, standIns, read, stoodIn: stood };
}

export function signList(list: RelayList, key: Uint8Array, admin = RELAY_ADMIN): Event {
  if (getPublicKey(key) !== admin) throw new Error('wrong key');
  if (list.use.length < MIN_RELAYS || list.pictures.use.length < MIN_RELAYS) throw new Error('too few');
  return finalizeEvent({ kind: KIND, created_at: list.at, tags: [['d', TAG]], content: JSON.stringify({ use: list.use, next: list.next, pictures: list.pictures, read: list.read, copyAt: list.copyAt }) }, key);
}

/** Leaves it with all of these; says how many took it. */
export async function publishList(event: Event, urls: string[]) {
  const pool = new SimplePool();
  try {
    return (await Promise.allSettled(pool.publish(urls, event))).filter((r) => r.status === 'fulfilled').length;
  } finally {
    pool.close(urls);
  }
}

/** The newest signed list these relays have, as signed. */
export async function fetchList(urls: string[], admin = RELAY_ADMIN): Promise<Event | undefined> {
  const pool = new SimplePool();
  try {
    const events = await pool.querySync(urls, { kinds: [KIND], authors: [admin], '#d': [TAG] }, { maxWait: 5000 });
    return events.filter((e) => readList(e, admin)).sort((a, b) => b.created_at - a.created_at)[0];
  } finally {
    pool.close(urls);
  }
}

/** How long it takes to reach a relay and get an answer, or nothing when it does not. */
export async function probe(url: string): Promise<number | undefined> {
  const pool = new SimplePool();
  const from = Date.now();
  try {
    const relay = await pool.ensureRelay(url, { connectionTimeout: 5000 });
    return await new Promise((done) => {
      const late = setTimeout(() => done(undefined), 5000);
      relay.subscribe([{ kinds: [KIND], authors: [RELAY_ADMIN], limit: 1 }], { onevent: () => {}, eoseTimeout: 10_000, oneose: () => { clearTimeout(late); done(Date.now() - from); } });
    });
  } catch {
    return undefined;
  } finally {
    pool.close([url]);
  }
}

/** Tries out a relay with a sealed message of the usual kind from a key made for it: whether it takes and keeps it, also for others to fetch. */
export async function keeps(url: string): Promise<boolean> {
  const to = getPublicKey(generateSecretKey());
  const at = Math.floor(Date.now() / 1000);
  // As long as a big one of ours.
  const event = finalizeEvent({ kind: 1059, created_at: at - 3600, tags: [['p', to], ['expiration', String(at + 3600)]], content: btoa('durst'.repeat(6000)) }, generateSecretKey());
  if (!(await publishList(event, [url]))) return false;
  const pool = new SimplePool();
  try {
    return (await pool.querySync([url], { kinds: [1059], '#p': [to] }, { maxWait: 5000 })).some((e) => e.id === event.id);
  } finally {
    pool.close([url]);
  }
}
