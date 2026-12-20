// SPDX-License-Identifier: GPL-3.0-or-later
// A friend who only exists on this device, for trying things out in test mode.
// You decide in the developer settings what they are doing; nothing about them is ever sent.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ringMyself } from '@/lib/webPush';
import type { Api, Checkin, Friend, ResponseKind } from './types';

export const TEST_ID = 'test';

export type TestFriend = {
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
  /** How many more test people are checked in with them, at the same spot as your own check-in (0 to 2). */
  mates?: number;
};

export const MATES = ['Lena Test', 'Tim Test'];

const EMPTY: TestFriend = { name: 'Max Muster', since: 0, drink: 'Bier', place: 'Stammkneipe', mood: '', asks: false, scolds: false, says: 'open' };

export const getTestFriend = async (): Promise<TestFriend> => ({ ...EMPTY, ...JSON.parse((await AsyncStorage.getItem('testFriend')) || '{}') });
export async function setTestFriend(change: Partial<TestFriend>) {
  const next = { ...(await getTestFriend()), ...change };
  await AsyncStorage.setItem('testFriend', JSON.stringify(next));
  return next;
}

const testing = async () => !!(await AsyncStorage.getItem('devQuiet'));
const HOUR = 3_600_000;

/** Their check-in runs out like a real one. */
export const checkedIn = (f: TestFriend) => !!f.since && Date.now() < f.since + 4 * HOUR;
const worn = (f: TestFriend) => (f.badge ? [f.badge] : []);
const shown = (f: TestFriend) => f.nickname || f.name;
const friend = (f: TestFriend): Friend => ({ id: TEST_ID, name: shown(f), ownName: f.nickname ? f.name : undefined, badges: worn(f), unlocked: worn(f), state: 'friend' });

const checkin = (f: TestFriend, me: { id: string; name: string }, who = { id: TEST_ID, name: shown(f) }): Checkin => ({
  id: who.id,
  userId: who.id,
  userName: who.name,
  badges: worn(f),
  drink: f.drink,
  place: f.place || undefined,
  createdAt: new Date(f.since).toISOString(),
  expiresAt: new Date(f.since + 4 * HOUR).toISOString(),
  responses: f.answer
    ? [{ userId: me.id, name: me.name, kind: f.answer === 'ask' && f.says !== 'open' ? (f.says === 'yes' ? 'coming' : 'declined') : f.answer, emoji: f.answerEmoji }]
    : [],
});

/** Mixes the test friend into what the screens ask for, and keeps their part away from the network. */
export function withTestFriend(real: Api, me: () => { id: string; name: string }): Partial<Api> {
  const on = async () => ((await testing()) ? getTestFriend() : undefined);
  return {
    friends: async () => {
      const [list, f] = await Promise.all([real.friends(), on()]);
      return f ? [...list, friend(f)] : list;
    },
    activeCheckins: async () => {
      const [list, f] = await Promise.all([real.activeCheckins(), on()]);
      if (!f) return list;
      const kind = f.asks ? (f.decided === undefined ? ('ask' as const) : f.decided ? ('coming' as const) : ('declined' as const)) : f.reacts;
      const mine = list.map((c) => (c.userId === me().id && kind ? { ...c, responses: [...c.responses, { userId: TEST_ID, name: shown(f), kind }] } : c));
      if (!checkedIn(f)) return mine;
      // Together with you: everybody stands where your own check-in is, so that they show up as one group.
      const spot = f.mates ? (list.find((c) => c.userId === me().id)?.position ?? { lat: 50.1109, lng: 8.6821 }) : undefined;
      const people = [checkin(f, me()), ...MATES.slice(0, f.mates ?? 0).map((name, i) => checkin(f, me(), { id: `${TEST_ID}${i + 2}`, name }))];
      return [...people.map((c) => (spot ? { ...c, position: spot } : c)), ...mine];
    },
    moods: async () => {
      const [list, f] = await Promise.all([real.moods(), on()]);
      return f?.mood ? [...list, { userId: TEST_ID, mine: false, name: shown(f), emoji: f.mood, until: Date.now() + HOUR }] : list;
    },
    scolds: async () => {
      const [state, f] = await Promise.all([real.scolds(), on()]);
      return f?.scolds ? { ...state, today: [...state.today, shown(f)] } : state;
    },
    gone: async () => {
      const [list, f] = await Promise.all([real.gone(), on()]);
      return f?.gone && Date.now() - f.gone < HOUR ? [{ userId: TEST_ID, name: shown(f), at: f.gone, mine: true }, ...list] : list;
    },
    respond: async (id, kind, emoji) => {
      if (id !== TEST_ID) return real.respond(id, kind, emoji);
      const f = await setTestFriend({ answer: kind ?? undefined, answerEmoji: emoji });
      // Their answer rings like a real one. Without permission it just shows in the list.
      if (kind === 'ask' && f.says !== 'open')
        await ringMyself({ kind: f.says === 'yes' ? 'accepted' : 'declined', from: TEST_ID, name: f.name, drink: f.drink, place: f.place, at: Date.now() });
    },
    decide: async (id, userId, ok) => {
      if (userId !== TEST_ID) return real.decide(id, userId, ok);
      await setTestFriend({ decided: ok });
    },
    report: async (id) => {
      if (!id.startsWith(TEST_ID)) return real.report(id);
      await setTestFriend({ since: 0 });
    },
    ungone: async () => {
      if (await on()) await setTestFriend({ gone: undefined });
      await real.ungone();
    },
    dismissGone: async () => {
      if (await on()) await setTestFriend({ gone: undefined });
      await real.dismissGone();
    },
    dismissScolds: async () => {
      if (await on()) await setTestFriend({ scolds: false });
      await real.dismissScolds();
    },
    scold: async (id) => {
      if (id !== TEST_ID) return real.scold(id);
    },
    zimmermann: async (id) => {
      if (id !== TEST_ID) return real.zimmermann(id);
      await setTestFriend({ gone: Date.now() });
    },
    friendHistory: async (id) => {
      if (id !== TEST_ID) return real.friendHistory(id);
      return [{ key: 'test:1', mine: true, drink: 'Bier', place: 'Stammkneipe', at: Date.now() - 24 * HOUR, with: [] }];
    },
    setNickname: async (id, nickname) => {
      if (id !== TEST_ID) return real.setNickname(id, nickname);
      await setTestFriend({ nickname: nickname.trim().slice(0, 40) || undefined });
    },
    setPhone: async (id, phone) => {
      if (id !== TEST_ID) return real.setPhone(id, phone);
    },
    removeFriend: async (id) => {
      if (id !== TEST_ID) return real.removeFriend(id);
    },
  };
}
