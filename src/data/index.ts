// SPDX-License-Identifier: GPL-3.0-or-later
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ExpoCrypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { createNostrApi, type Store } from './nostr';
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

const main = createNostrApi({ keyStore: keyStore('key'), data: local('state'), defaultRelays: DEFAULT_RELAYS });

/** Demo: the same app with throwaway accounts, apart from the real one, so two people can try it out. */
const demo = createNostrApi({ keyStore: keyStore('demokey'), data: local('demostate'), defaultRelays: DEFAULT_RELAYS, demo: true });

let active: Api = main;
const switched = new Set<() => void>();

const activate = (next: Api) => {
  active = next;
  switched.forEach((l) => l());
};

// An invite link may restart the app, so the two-person demo has to survive that.
/** Resolves once it is clear whether the real account or the demo is active. */
export const ready = AsyncStorage.getItem('mode').then((m) => {
  if (m === 'demo') activate(demo);
});

export async function startDemo() {
  await demo.createAccount();
  activate(demo);
  await AsyncStorage.setItem('mode', 'demo');
}

export const isDemo = () => active === demo;

async function leaveDemo() {
  // Tells the other person and removes the throwaway account; works offline too.
  await active.deleteAccount().catch(() => active.signOut());
  await AsyncStorage.setItem('mode', '');
  activate(main);
}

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
    if ((key === 'signOut' || key === 'deleteAccount') && active !== main) return leaveDemo;
    const value = active[key];
    return typeof value === 'function' ? value.bind(active) : value;
  },
});
