// SPDX-License-Identifier: GPL-3.0-or-later
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ExpoCrypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { createNostrApi, type Store } from './nostr';
import { sendPush } from './push';
import type { Api } from './types';

// Hermes has no Web Crypto; keys and nonces need a secure random source.
const g = globalThis as { crypto?: { getRandomValues?: unknown } };
g.crypto ??= {};
g.crypto.getRandomValues ??= ExpoCrypto.getRandomValues;

/** Development builds can point at a local relay (tools/test-relay.mjs) instead. */
const testRelay = process.env.EXPO_PUBLIC_TEST_RELAY;
const DEFAULT_RELAYS = testRelay ? [testRelay] : ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];

const local = (name: string): Store => ({
  get: async () => AsyncStorage.getItem(name),
  set: (v) => AsyncStorage.setItem(name, v),
});

// The secret key belongs into the Android keystore; browsers only have local storage.
const keyStore = (name: string): Store =>
  Platform.OS === 'web'
    ? local(name)
    : { get: () => SecureStore.getItemAsync(name), set: (v) => SecureStore.setItemAsync(name, v) };

/** How often open screens refresh. */
export const refreshMs = testRelay ? 4_000 : 15_000;

// Every account has its own key and state; the first one has no suffix.
const accounts = new Map<string, Api>();
const account = (id: string) => {
  let a = accounts.get(id);
  if (!a) accounts.set(id, (a = createNostrApi({ keyStore: keyStore(`key${id}`), data: local(`state${id}`), defaultRelays: DEFAULT_RELAYS, push: sendPush })));
  return a;
};

/** Demo: the same app with throwaway accounts, apart from the real ones, so two people can try it out. */
const demo = createNostrApi({ keyStore: keyStore('demokey'), data: local('demostate'), defaultRelays: DEFAULT_RELAYS, demo: true });

let activeId = '';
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

// An invite link may restart the app, so the two-person demo has to survive that.
/** Resolves once it is clear which account is active. */
export const ready = AsyncStorage.multiGet(['account', 'mode']).then(([[, id], [, mode]]) => {
  activeId = id ?? '';
  activate(mode === 'demo' ? demo : account(activeId));
});

/** The id of the active account, also while the demo runs. */
export const accountId = () => activeId;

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

/** Every real account, for looking after all of them in the background. */
export const allAccounts = async () => (await ids()).map(account);

export async function startDemo() {
  await demo.createAccount();
  activate(demo);
  await AsyncStorage.setItem('mode', 'demo');
}

export const isDemo = () => active === demo;

async function leaveDemo() {
  // Tells the other person and removes the throwaway account; works offline too.
  await demo.deleteAccount().catch(() => demo.signOut());
  await AsyncStorage.setItem('mode', '');
  activate(account(activeId));
}

const leave = (method: 'signOut' | 'deleteAccount') => async () => {
  if (active === demo) return leaveDemo();
  await active[method]();
  await removeSlot();
};

/** Whatever is active right now. Signing out of a demo returns to the real app. */
export const api: Api = new Proxy({} as Api, {
  get(_, key: keyof Api) {
    if (key === 'watchSession')
      return (cb: Parameters<Api['watchSession']>[0]) => {
        let stop = active.watchSession(cb);
        const restart = () => {
          stop();
          stop = active.watchSession(cb);
        };
        switched.add(restart);
        return () => {
          switched.delete(restart);
          stop();
        };
      };
    if (key === 'signOut' || key === 'deleteAccount') return leave(key);
    const value = active[key];
    return typeof value === 'function' ? value.bind(active) : value;
  },
});
