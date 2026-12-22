// SPDX-License-Identifier: GPL-3.0-or-later
// The list of relays on this device: the one built in, or a newer one signed by the operator (see relays.ts).
import * as nip19 from 'nostr-tools/nip19';
import { getPublicKey } from 'nostr-tools/pure';

import { BUILT_IN, fetchList, KNOWN_RELAYS, nextList, publishList, readList, RELAY_ADMIN, signList, urlOf, type RelayList } from './relays';

/** Development builds can point at local relays (tools/test-relay.mjs) instead: the ones in use, the spares, and an operator to try with. */
export const testRelay = process.env.EXPO_PUBLIC_TEST_RELAY;
const names = (urls = '') => urls.split(',').filter(Boolean).map((url) => url.replace(/^wss?:\/\//, ''));
const using = names(testRelay);
const known = testRelay ? [...using, ...names(process.env.EXPO_PUBLIC_TEST_SPARES)] : Object.keys(KNOWN_RELAYS);
const admin = (testRelay && process.env.EXPO_PUBLIC_TEST_ADMIN) || RELAY_ADMIN;
const builtIn: RelayList = testRelay ? { use: using, read: [], at: 0 } : BUILT_IN;

const STORE = 'relayList';
const LOOK_EVERY = 6 * 3_600_000;

/** Kept as signed and checked again on every start. */
function stored(): RelayList | undefined {
  try {
    return readList(JSON.parse(localStorage.getItem(STORE) ?? 'null'), admin, known);
  } catch {
    return;
  }
}
const start = (): RelayList => {
  const list = stored() ?? builtIn;
  return { ...list, read: list.read.filter((r) => r.until > Date.now()) };
};

export const relayChoice = {
  /** In use since the app started. */
  list: start(),
  /** All it may be changed to. */
  known: known.filter((name) => testRelay || name !== 'relay.primal.net'),
  admin,
};

/** A newer list has arrived and takes over with the next start. */
export const relaysChanged = () => {
  const next = stored();
  return !!next && next.at > relayChoice.list.at && next.use.join() !== relayChoice.list.use.join();
};

/** When everybody was last asked to copy their messages to all relays. */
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
  const event = await fetchList((everywhere ? known : relayChoice.list.use).map(urlOf), admin, known);
  const list = event && readList(event, admin, known);
  if (list && list.at > (stored()?.at ?? 0)) localStorage.setItem(STORE, JSON.stringify(event));
}

/**
 * Changes the relays for everybody, or without `use` asks everybody to copy their messages to all of them.
 * Says how many of all known ones took the list.
 */
export async function changeRelays(use: string[] | undefined, key: Uint8Array) {
  // Someone may have changed it from another device in the meantime.
  lookedAt = 0;
  await lookForRelays(true);
  const now = stored() ?? builtIn;
  const event = signList(use ? nextList(now, use) : nextList(now, now.use, Date.now()), key, admin);
  const taken = await publishList(event, known.map(urlOf));
  if (taken) localStorage.setItem(STORE, JSON.stringify(event));
  return taken;
}
