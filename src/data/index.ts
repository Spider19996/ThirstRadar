// SPDX-License-Identifier: GPL-3.0-or-later
import { mergeRefined } from '@/lib/refine';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createLink, createNostrApi, type Store } from './nostr';
import { strongOnes } from '@/lib/drinks';
import { getDrinks, getHome } from '@/lib/prefs';
import { loadTour, onTourChange } from '@/lib/tour';
import { sendPush } from './push';
import { currentServers, spreadPictures, type PictureReport } from '@/lib/blossom';
import { applyRelays, copyWanted, lookForRelays, noteRelays, relayChoice, relaysChanged, testRelay } from './relayChoice';
import { urlOf } from './relays';
import { withTestFriend } from './testFriend';
import type { Api } from './types';

// Which relays are used is decided once, when the app starts. Everything goes to all of them, and whoever
// answers first is read first, so a slow or missing one is no harm.
export { relayChoice } from './relayChoice';

const local = (name: string): Store => ({
  get: async () => AsyncStorage.getItem(name),
  set: (v) => AsyncStorage.setItem(name, v),
});

// Home, places, own drinks, glass sizes and body data, which your other devices should have too.
const SYNCED = ['home', 'drinks', 'spots', 'sizes', 'abvs', 'body', 'pinnedBadges', 'refined', 'tour', 'visitHours'];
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
    // Earlier versions kept the dates of the badges here; they are only needed until the account has its own.
    for (const name of [...SYNCED, 'earned']) if (values[name]) await AsyncStorage.setItem(name, values[name]);
    // The tutorial is shown once per account, so its progress comes along.
    if (values.tour) await loadTour();
  },
};

const DEFAULT_RELAYS = relayChoice.use.map(urlOf);
const OLD_RELAYS = relayChoice.read.map((r) => urlOf(r.name));

export const startLink = () => createLink(DEFAULT_RELAYS);

/** How often open screens refresh. */
export const refreshMs = testRelay ? 4_000 : 15_000;

// Every account has its own key and state; the first one has no suffix.
const accounts = new Map<string, Api>();
const account = (id: string) => {
  let a = accounts.get(id);
  if (!a) accounts.set(id, (a = createNostrApi({ keyStore: local(`key${id}`), data: local(`state${id}`), defaultRelays: DEFAULT_RELAYS, oldRelays: OLD_RELAYS, reuseMs: testRelay ? 2_000 : 5_000, quiet: async () => !!(await AsyncStorage.getItem('devQuiet')), // The developer setting keeps friends' phones quiet while testing.
    push: async (tokens, note) => { if (!(await AsyncStorage.getItem('devQuiet'))) await sendPush(tokens, note); }, extras,
    badgeFacts: async () => ({ home: await getHome(), strong: strongOnes(await getDrinks()) }) })));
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

const REPORT = 'pictureReport';
/** What came of the last comparison, and how many pictures of yours there are now. */
export async function pictureReport(): Promise<{ mine: number; last?: PictureReport }> {
  return { mine: (await active.myPictures()).length, last: JSON.parse((await AsyncStorage.getItem(`${REPORT}${activeId}`)) ?? 'null') ?? undefined };
}
/** Compares your own pictures on all servers and copies what one lacks. */
export async function checkPictures() {
  const id = activeId;
  const report = await spreadPictures(await active.myPictures());
  await AsyncStorage.setItem(`${REPORT}${id}`, JSON.stringify(report));
  return report;
}
/** The same by itself: when the servers changed, one missed a picture, or the operator asked for it. */
async function followPictures() {
  const { use } = currentServers();
  const mine = await active.myPictures();
  if (!mine.length) return;
  const thin = mine.filter((p) => p.urls.length < use.length);
  const wanted = [use.join(), copyWanted(), thin.length, thin[0]?.x].join(' ');
  const done = `picturesOver${activeId}`;
  if ((await AsyncStorage.getItem(done)) === wanted) return;
  const report = await checkPictures();
  // With one down it is tried again next time.
  if (!Object.values(report.servers).some((s) => s.down)) await AsyncStorage.setItem(done, wanted);
}

/** A newer list of relays, and what the operator asked everybody to do. */
async function followOperator() {
  await lookForRelays();
  noteRelays(active.relays());
  await followPictures();
  const done = `copied${activeId}`;
  if (copyWanted() <= Number((await AsyncStorage.getItem(done)) ?? 0)) return;
  // The changed relays first: after the next start it is copied to those as well.
  if (relaysChanged()) return;
  const at = copyWanted();
  await active.checkRelays();
  await AsyncStorage.setItem(done, String(at));
}

// A phone cuts the connections of an app it has put aside, and the app is not told.
if (typeof document !== 'undefined') {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt) {
      const away = Date.now() - hiddenAt;
      // After a long break nothing is half done, so a changed list of relays can take over.
      if (away > 10 * 60_000 && applyRelays()) return;
      if (away > 30_000) active.resume().catch(console.warn);
      followOperator().catch(console.warn);
    }
  });
  setInterval(() => noteRelays(active.relays()), 60_000);
  // Not while the first screen loads.
  setTimeout(() => followOperator().catch(console.warn), 8000);
  window.addEventListener('online', () => active.resume().catch(console.warn));
}
