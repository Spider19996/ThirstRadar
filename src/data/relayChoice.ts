// SPDX-License-Identifier: GPL-3.0-or-later
// The list of relays on this device: the one built in, or a newer one signed by the operator (see relays.ts).
import * as nip19 from 'nostr-tools/nip19';
import { getPublicKey } from 'nostr-tools/pure';

import { BUILT_IN_SERVERS, KNOWN_SERVERS, setServers, type Servers } from '@/lib/blossom';
import { BUILT_IN, fetchList, KNOWN_RELAYS, nextList, publishList, readList, RELAY_ADMIN, signList, urlOf, withStandIns, type Change, type Gaps, type RelayList } from './relays';

/** Development builds can point at local relays (tools/test-relay.mjs) and picture servers instead: the ones in use, the spares, and an operator to try with. */
export const testRelay = process.env.EXPO_PUBLIC_TEST_RELAY;
const names = (urls = '') => urls.split(',').filter(Boolean).map((url) => url.replace(/^\w+:\/\//, ''));
const using = names(testRelay);
const known = testRelay ? [...using, ...names(process.env.EXPO_PUBLIC_TEST_SPARES)] : Object.keys(KNOWN_RELAYS);
const testServers = testRelay ? names(process.env.EXPO_PUBLIC_TEST_PICTURES) : [];
const knownServers = testServers.length ? testServers : Object.keys(KNOWN_SERVERS);
const pictures: Servers = testServers.length ? { use: testServers.slice(0, 3), next: testServers.slice(3, 4) } : BUILT_IN_SERVERS;
const admin = (testRelay && process.env.EXPO_PUBLIC_TEST_ADMIN) || RELAY_ADMIN;
const builtIn: RelayList = testRelay ? { use: using, next: [], pictures, read: [], at: 0 } : BUILT_IN;

const STORE = 'relayList';
const GAPS = 'relayGaps';
const STOOD_IN = 'relayStandIns';
const LOOK_EVERY = 6 * 3_600_000;

function parsed<T>(name: string, otherwise: T): T {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null') ?? otherwise;
  } catch {
    return otherwise;
  }
}
/** Kept as signed and checked again on every start. */
const stored = () => readList(parsed(STORE, null), admin);
const latest = () => stored() ?? builtIn;
const inUse = () => withStandIns(latest(), parsed<Gaps>(GAPS, {}), parsed<RelayList['read']>(STOOD_IN, []));

const list = latest();
const started = inUse();
localStorage.setItem(STOOD_IN, JSON.stringify(started.stoodIn));
setServers(list.pictures);

export const relayChoice = {
  /** As the operator signed it, since the app started. */
  list,
  /** What this device really uses: with those that stepped in for missing ones. */
  use: started.use,
  read: started.read,
  standIns: started.standIns,
};
/** All that are known to work, with those the operator added. */
export const allRelays = () => {
  const { use, next, read } = latest();
  return [...new Set([...known, ...use, ...next, ...read.map((r) => r.name)])];
};

/** The same for the picture servers. */
export const allServers = () => {
  const { use, next, old = [] } = latest().pictures;
  return [...new Set([...knownServers, ...use, ...next, ...old])];
};

/** Notes which relays have been gone since when. Without any that answers it is the connection, not the relays. */
export function noteRelays(relays: { name: string; downFor: number; answers: boolean }[]) {
  if (relays.filter((r) => r.answers).length < 2) return;
  const before = parsed<Gaps>(GAPS, {});
  const gaps: Gaps = {};
  for (const { name, downFor, answers } of relays) if (!answers && (before[name] || downFor)) gaps[name] = before[name] ?? Date.now() - downFor;
  if (JSON.stringify(gaps) !== JSON.stringify(before)) localStorage.setItem(GAPS, JSON.stringify(gaps));
}

/** Other relays are to be used than since the start; they take over with the next one. */
export const relaysChanged = () => inUse().use.join() !== relayChoice.use.join();

/** When everybody was last asked to copy their messages and pictures to all servers. */
export const copyWanted = () => stored()?.copyAt ?? 0;

/** Starts anew with the newer list, if there is one. */
export function applyRelays() {
  if (!relaysChanged()) return false;
  location.reload();
  return true;
}

const KEY = 'relayAdminKey';
/** The operator's key, if this device has it and it is the right one. It never leaves the device. */
export function adminKey(text = localStorage.getItem(KEY) ?? '') {
  try {
    const decoded = nip19.decode(text.trim());
    return decoded.type === 'nsec' && getPublicKey(decoded.data) === admin ? decoded.data : undefined;
  } catch {
    return undefined;
  }
}
/** Keeps it on this device, or forgets it. */
export const keepAdminKey = (text?: string) => (text ? localStorage.setItem(KEY, text.trim()) : localStorage.removeItem(KEY));

let lookedAt = 0;
/** Asks the relays in use for a newer list, and all others too when `everywhere`, for when those in use are gone. */
export async function lookForRelays(everywhere = false) {
  if (Date.now() - lookedAt < (everywhere ? 60_000 : LOOK_EVERY)) return;
  lookedAt = Date.now();
  const event = await fetchList((everywhere ? allRelays() : relayChoice.use).map(urlOf), admin);
  const list = event && readList(event, admin);
  if (list && list.at > (stored()?.at ?? 0)) keep(event);
}
function keep(event: unknown) {
  localStorage.setItem(STORE, JSON.stringify(event));
  // Pictures can go to other servers at once; relays change with the next start.
  setServers(latest().pictures);
}

/** Changes the servers for everybody, or asks everybody to copy (`copyAt`). Says how many relays took the list. */
export async function changeRelays(change: Change, key: Uint8Array) {
  // Someone may have changed it from another device in the meantime.
  lookedAt = 0;
  await lookForRelays(true);
  const next = nextList(latest(), change);
  const event = signList(next, key, admin);
  const taken = await publishList(event, [...new Set([...allRelays(), ...next.use, ...next.next])].map(urlOf));
  if (taken) keep(event);
  return taken;
}
