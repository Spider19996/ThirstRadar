// SPDX-License-Identifier: GPL-3.0-or-later
// Friends who only exist on this device, for trying things out in test mode.
// You decide in the developer settings what they are doing; nothing about them is ever sent.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ringMyself } from '@/lib/webPush';
import type { Refined } from '@/lib/refine';
import type { Api, Checkin, Friend, ResponseKind } from './types';

/** The first one's id; the others are 'test2', 'test3', … */
export const TEST_ID = 'test';

export type TestFriend = {
  id: string;
  name: string;
  /** What you call them; their own name stays beside it, as with a real friend. */
  nickname?: string;
  /** Since when they are checked in; 0 if not. */
  since: number;
  drink: string;
  place: string;
  mood: string;
  /** The badge they wear, by its icon. */
  badge?: string;
  /** Made-up circumstances of that badge, and what comes of them: how it is worn, and the levels they have. */
  refine?: { finished: boolean; months: number; always?: boolean; bonus: number; bought: Refined; worn: string[]; unlocked: string[] };
  /** Asks to join your check-in. */
  asks: boolean;
  scolds: boolean;
  /** How they reacted to your check-in. */
  reacts?: 'coming' | 'cheers';
  /** What they say when you ask to join them. */
  says: 'open' | 'yes' | 'no';
  /** Your answer to their check-in, and theirs to yours once you decided. */
  answer?: ResponseKind;
  answerEmoji?: string;
  /** When you said they had left without a word. */
  gone?: number;
  decided?: boolean;
  /** Checked in where your own check-in is, so that you show up as one group. */
  together?: boolean;
};

const EMPTY: TestFriend = { id: TEST_ID, name: 'Max Muster', since: 0, drink: 'Bier', place: 'Stammkneipe', mood: '', asks: false, scolds: false, says: 'open' };
const NAMES = [
  'Anna Stich', 'Bernd Zapfhahn', 'Claire Grube', 'Ernst Haft', 'Frank Reich', 'Rosa Schorle', 'Kai Pirinha', 'Johannes Beer', 'Marga Rita', 'Gin Toni',
  'Peter Silie', 'Wanda Promille', 'Hugo Sprizz', 'Theo Retisch', 'Ali Mente', 'Paul Aner', 'Weißbier Waldi', 'Rainer Wein', 'Susi Sorglos', 'Durst-Dieter',
];

export async function getTestFriends(): Promise<TestFriend[]> {
  const stored: TestFriend[] = JSON.parse((await AsyncStorage.getItem('testFriends')) || '[]');
  return stored.length ? stored : [EMPTY];
}
const save = async (list: TestFriend[]) => {
  await AsyncStorage.setItem('testFriends', JSON.stringify(list));
  return list;
};
export const setTestFriend = async (id: string, change: Partial<TestFriend>) => save((await getTestFriends()).map((f) => (f.id === id ? { ...f, ...change } : f)));
export async function addTestFriend() {
  const list = await getTestFriends();
  const n = Math.max(...list.map((f) => Number(f.id.slice(TEST_ID.length)) || 1)) + 1;
  // A name nobody in the list has yet, picked at random.
  const free = NAMES.filter((name) => !list.some((f) => f.name === name));
  const name = free[Math.floor(Math.random() * free.length)] ?? `Test ${n}`;
  return save([...list, { ...EMPTY, id: `${TEST_ID}${n}`, name }]);
}
export const removeTestFriend = async (id: string) => save((await getTestFriends()).filter((f) => f.id !== id));

const testing = async () => !!(await AsyncStorage.getItem('devQuiet'));
const HOUR = 3_600_000;

/** Their check-in runs out like a real one. */
export const checkedIn = (f: TestFriend) => !!f.since && Date.now() < f.since + 4 * HOUR;
const worn = (f: TestFriend) => (!f.badge ? [] : f.refine?.worn ?? [f.badge]);
const shown = (f: TestFriend) => f.nickname || f.name;
const friend = (f: TestFriend): Friend => ({ id: f.id, name: shown(f), ownName: f.nickname ? f.name : undefined, badges: worn(f), unlocked: !f.badge ? [] : f.refine?.unlocked ?? [f.badge], state: 'friend' });

const checkin = (f: TestFriend, me: { id: string; name: string }): Checkin => ({
  id: f.id,
  userId: f.id,
  userName: shown(f),
  badges: worn(f),
  drink: f.drink,
  place: f.place || undefined,
  createdAt: new Date(f.since).toISOString(),
  expiresAt: new Date(f.since + 4 * HOUR).toISOString(),
  responses: f.answer
    ? [{ userId: me.id, name: me.name, kind: f.answer === 'ask' && f.says !== 'open' ? (f.says === 'yes' ? 'coming' : 'declined') : f.answer, emoji: f.answerEmoji }]
    : [],
});

/** Mixes the test friends into what the screens ask for, and keeps their part away from the network. */
export function withTestFriend(real: Api, me: () => { id: string; name: string }): Partial<Api> {
  const all = async () => ((await testing()) ? getTestFriends() : []);
  const one = async (id: string) => (await getTestFriends()).find((f) => f.id === id);
  const isTest = (id: string) => id.startsWith(TEST_ID);
  const clearGone = async () => {
    for (const f of await all()) if (f.gone) await setTestFriend(f.id, { gone: undefined });
  };
  return {
    friends: async () => {
      const [list, test] = await Promise.all([real.friends(), all()]);
      return [...list, ...test.map(friend)];
    },
    activeCheckins: async () => {
      const [list, test] = await Promise.all([real.activeCheckins(), all()]);
      const theirs = (f: TestFriend) => (f.asks ? (f.decided === undefined ? ('ask' as const) : f.decided ? ('coming' as const) : ('declined' as const)) : f.reacts);
      const mine = list.map((c) =>
        c.userId === me().id
          ? { ...c, responses: [...c.responses, ...test.flatMap((f) => { const kind = theirs(f); return kind ? [{ userId: f.id, name: shown(f), kind }] : []; })] }
          : c,
      );
      const spot = list.find((c) => c.userId === me().id)?.position ?? { lat: 50.1109, lng: 8.6821 };
      return [...test.filter(checkedIn).map((f) => (f.together ? { ...checkin(f, me()), position: spot } : checkin(f, me()))), ...mine];
    },
    moods: async () => {
      const [list, test] = await Promise.all([real.moods(), all()]);
      return [...list, ...test.filter((f) => f.mood).map((f) => ({ userId: f.id, mine: false, name: shown(f), emoji: f.mood, until: Date.now() + HOUR }))];
    },
    scolds: async () => {
      const [state, test] = await Promise.all([real.scolds(), all()]);
      return { ...state, today: [...state.today, ...test.filter((f) => f.scolds).map((f) => ({ name: shown(f), why: 'forgot' as const }))] };
    },
    gone: async () => {
      const [list, test] = await Promise.all([real.gone(), all()]);
      const left = test.filter((f) => f.gone && Date.now() - f.gone < HOUR);
      return [...left.map((f) => ({ userId: f.id, name: shown(f), at: f.gone!, mine: true })), ...list];
    },
    respond: async (id, kind, emoji) => {
      if (!isTest(id)) return real.respond(id, kind, emoji);
      await setTestFriend(id, { answer: kind ?? undefined, answerEmoji: emoji });
      const f = await one(id);
      // Their answer rings like a real one. Without permission it just shows in the list.
      if (f && kind === 'ask' && f.says !== 'open')
        await ringMyself({ kind: f.says === 'yes' ? 'accepted' : 'declined', from: id, name: f.name, drink: f.drink, place: f.place, at: Date.now() });
    },
    decide: async (id, userId, ok) => {
      if (!isTest(userId)) return real.decide(id, userId, ok);
      await setTestFriend(userId, { decided: ok });
    },
    report: async (id) => {
      if (!isTest(id)) return real.report(id);
      await setTestFriend(id, { since: 0 });
    },
    ungone: async () => {
      await clearGone();
      await real.ungone();
    },
    dismissGone: async () => {
      await clearGone();
      await real.dismissGone();
    },
    dismissScolds: async () => {
      for (const f of await all()) if (f.scolds) await setTestFriend(f.id, { scolds: false });
      await real.dismissScolds();
    },
    scold: async (id, why) => {
      if (!isTest(id)) return real.scold(id, why);
    },
    zimmermann: async (id) => {
      if (!isTest(id)) return real.zimmermann(id);
      await setTestFriend(id, { gone: Date.now() });
    },
    friendHistory: async (id) => {
      if (!isTest(id)) return real.friendHistory(id);
      return [{ key: `${id}:1`, mine: true, drink: 'Bier', place: 'Stammkneipe', at: Date.now() - 24 * HOUR, with: [] }];
    },
    setNickname: async (id, nickname) => {
      if (!isTest(id)) return real.setNickname(id, nickname);
      await setTestFriend(id, { nickname: nickname.trim().slice(0, 40) || undefined });
    },
    setPhone: async (id, phone) => {
      if (!isTest(id)) return real.setPhone(id, phone);
    },
    removeFriend: async (id) => {
      if (!isTest(id)) return real.removeFriend(id);
      await removeTestFriend(id);
    },
  };
}
