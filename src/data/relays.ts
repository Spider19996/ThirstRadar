// SPDX-License-Identifier: GPL-3.0-or-later
// Which relays everybody uses. The list can be changed for all without a new version of the app: it is
// published on the relays themselves, signed with a key only the operator has. Each app checks the signature.
import { finalizeEvent, getPublicKey, verifyEvent, type Event } from 'nostr-tools/pure';
import { SimplePool } from 'nostr-tools/pool';

/** Public half of the operator's key. A lost key needs a new one here. */
export const RELAY_ADMIN = 'b03fee600287f8d78a1b8d07a051f4c74a58ba821c07df69268985a5e7175c29';
/**
 * Every relay the app may ever talk to, tried out beforehand, and where it stands as far as address and distance tell.
 * Listed in tools/csp.mjs too: the browser blocks all others. The first five are in use unless a signed list says otherwise.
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
  /** No longer written to, but read until then (ms). */
  read: { name: string; until: number }[];
  /** When it was signed, in seconds; the newest counts. */
  at: number;
  /** Every app that has not since then compares its mailbox on all relays and copies what one lacks (ms). */
  copyAt?: number;
}
export const BUILT_IN: RelayList = {
  use: ['nos.lol', 'nostr.culturanerd.it', 'relay.angor.io', 'cs-relay.nostrdev.com', 'freelay.sovbit.host'],
  read: [{ name: 'relay.primal.net', until: Date.UTC(2028, 0, 1) }],
  at: 0,
};
export const urlOf = (name: string) => (name.startsWith('localhost') ? `ws://${name}` : `wss://${name}`);

/** The list in a signed message, or nothing when anything about it is not right. */
export function readList(event: unknown, admin = RELAY_ADMIN, known = Object.keys(KNOWN_RELAYS)): RelayList | undefined {
  try {
    const e = event as Event;
    if (e.kind !== KIND || e.pubkey !== admin || !verifyEvent(e)) return;
    if (!e.tags.some((tag) => tag[0] === 'd' && tag[1] === TAG)) return;
    const { use, read, copyAt } = JSON.parse(e.content) as RelayList;
    // An older app may not know a newer spare; it goes on with the others, if they are enough.
    const good = [...new Set(use.filter((name) => known.includes(name)))];
    if (good.length < MIN_RELAYS) return;
    return { use: good, read: read.filter((r) => known.includes(r.name) && !good.includes(r.name) && Number.isFinite(r.until)), at: e.created_at, ...(Number.isFinite(copyAt) && { copyAt }) };
  } catch {
    return;
  }
}

/** The next list. What drops out is still read, so nothing left there is lost. */
export function nextList(now: RelayList, use: string[], copyAt = now.copyAt): RelayList {
  const until = Date.now() + READ_ON;
  const gone = now.use.filter((name) => !use.includes(name)).map((name) => ({ name, until }));
  const kept = now.read.filter((r) => !use.includes(r.name) && r.until > Date.now());
  return { use, read: [...gone, ...kept], at: Math.max(Math.floor(Date.now() / 1000), now.at + 1), ...(copyAt && { copyAt }) };
}

export function signList(list: RelayList, key: Uint8Array, admin = RELAY_ADMIN): Event {
  if (getPublicKey(key) !== admin) throw new Error('wrong key');
  if (list.use.length < MIN_RELAYS) throw new Error('too few');
  return finalizeEvent({ kind: KIND, created_at: list.at, tags: [['d', TAG]], content: JSON.stringify({ use: list.use, read: list.read, copyAt: list.copyAt }) }, key);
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
export async function fetchList(urls: string[], admin = RELAY_ADMIN, known?: string[]): Promise<Event | undefined> {
  const pool = new SimplePool();
  try {
    const events = await pool.querySync(urls, { kinds: [KIND], authors: [admin], '#d': [TAG] }, { maxWait: 5000 });
    return events.filter((e) => readList(e, admin, known)).sort((a, b) => b.created_at - a.created_at)[0];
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
      relay.subscribe([{ kinds: [KIND], authors: [RELAY_ADMIN], limit: 1 }], { eoseTimeout: 10_000, oneose: () => { clearTimeout(late); done(Date.now() - from); } });
    });
  } catch {
    return undefined;
  } finally {
    pool.close([url]);
  }
}
