// SPDX-License-Identifier: GPL-3.0-or-later
import { mergeRefined } from '@/lib/refine';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createLink, createNostrApi, type Store } from './nostr';
import { loadTour, onTourChange } from '@/lib/tour';
import { sendPush } from './push';
import { withTestFriend } from './testFriend';
import type { Api } from './types';

/** Development builds can point at a local relay (tools/test-relay.mjs) instead. */
const testRelay = process.env.EXPO_PUBLIC_TEST_RELAY;
const DEFAULT_RELAYS = testRelay ? [testRelay] : ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];

const local = (name: string): Store => ({
  get: async () => AsyncStorage.getItem(name),
  set: (v) => AsyncStorage.setItem(name, v),
});

// Home, places, own drinks, glass sizes and body data, which your other devices should have too.
const SYNCED = ['home', 'drinks', 'spots', 'sizes', 'abvs', 'body', 'earned', 'pinnedBadges', 'refined', 'tour', 'visitHours'];
const extras: Store = {
  get: async () => {
    const values = await Promise.all(SYNCED.map(async (name) => [name, await AsyncStorage.getItem(name)]));
    const set = values.filter(([, value]) => value);
    return set.length ? JSON.stringify(Object.fromEntries(set)) : null;
  },
  set: async (v) => {
    const values = JSON.parse(v);
    // A device that is behind must not undo what was paid for elsewhere.
    const own = await AsyncStorage.getItem('refined');
    if (own && values.refined) values.refined = JSON.stringify(mergeRefined(JSON.parse(own), JSON.parse(values.refined)));
    for (const name of SYNCED) if (values[name]) await AsyncStorage.setItem(name, values[name]);
    // The tutorial is shown once per account, so its progress comes along.
    if (values.tour) await loadTour();
  },
};

export const startLink = () => createLink(DEFAULT_RELAYS);

/** How often open screens refresh. */
export const refreshMs = testRelay ? 4_000 : 15_000;

// Every account has its own key and state; the first one has no suffix.
const accounts = new Map<string, Api>();
const account = (id: string) => {
  let a = accounts.get(id);
  if (!a) accounts.set(id, (a = createNostrApi({ keyStore: local(`key${id}`), data: local(`state${id}`), defaultRelays: DEFAULT_RELAYS, reuseMs: testRelay ? 2_000 : 5_000, quiet: async () => !!(await AsyncStorage.getItem('devQuiet')), // The developer setting keeps friends' phones quiet while testing.
    push: async (tokens, note) => { if (!(await AsyncStorage.getItem('devQuiet'))) await sendPush(tokens, note); }, extras })));
  return a;
};

let activeId = '';
// Tutorial progress is part of the account's settings that its devices share.
onTourChange(() => active.syncSettings().catch(console.warn));
let active: Api = account('');
const switched = new Set<() => void>();

const activate = (next: Api) => {
  active = next;
  switched.forEach((l) => l());
};
const select = async (id: string) => {
  activeId = id;
  await AsyncStorage.setItem('account', id);
  activate(account(id));
};

const ids = async (): Promise<string[]> => JSON.parse((await AsyncStorage.getItem('accounts')) || '[""]');
const saveIds = (list: string[]) => AsyncStorage.setItem('accounts', JSON.stringify(list));

/** Resolves once it is clear which account is active. */
export const ready = AsyncStorage.getItem('account').then((id) => {
  activeId = id ?? '';
  activate(account(activeId));
});

export async function listAccounts() {
  return Promise.all(
    (await ids()).map(async (id) => ({
      id,
      name: JSON.parse((await AsyncStorage.getItem(`state${id}`)) || '{}').name as string | undefined,
      active: id === activeId,
    })),
  );
}

export const switchAccount = select;

/** An empty slot; the sign-in screen then creates or restores an account in it. */
export async function addAccount() {
  const list = await ids();
  const id = String(Math.max(1, ...list.map(Number)) + 1);
  await saveIds([...list, id]);
  await select(id);
}

/** Drops the active slot and returns to another account, if there is one. */
export async function removeSlot() {
  const rest = (await ids()).filter((id) => id !== activeId);
  await saveIds(rest.length ? rest : ['']);
  await select(rest[0] ?? '');
}

/** Back to the sign-in screen from an account that has no name yet. */
export const cancelSetup = () => active.signOut();

const leave = (method: 'signOut' | 'deleteAccount') => async () => {
  await active[method]();
  await removeSlot();
};

let me = { id: '', name: '' };
const track = (cb: Parameters<Api['watchSession']>[0]) => (profile: Parameters<typeof cb>[0]) => {
  me = { id: profile?.id ?? '', name: profile?.name ?? '' };
  cb(profile);
};

/** The account that is active right now. */
export const api: Api = new Proxy({} as Api, {
  get(_, key: keyof Api) {
    if (key === 'watchSession')
      return (cb: Parameters<Api['watchSession']>[0]) => {
        const tracked = track(cb);
        let stop = active.watchSession(tracked);
        const restart = () => {
          stop();
          stop = active.watchSession(tracked);
        };
        switched.add(restart);
        return () => {
          switched.delete(restart);
          stop();
        };
      };
    if (key === 'signOut' || key === 'deleteAccount') return leave(key);
    const value = withTestFriend(active, () => me)[key] ?? active[key];
    return typeof value === 'function' ? value.bind(active) : value;
  },
});
