// SPDX-License-Identifier: GPL-3.0-or-later
import type { Wearing } from '../lib/refine.ts';
/** A picture on Blossom servers (see lib/blossom.ts): the SHA-256 of its bytes, where it lies, and its size. */
import type { Why } from '../lib/scolds.ts';

export type Picture = { x: string; urls: string[]; w: number; h: number };
/** A picture a friend or you posted. Kept on the device as long as it is not taken back. */
export type Post = { id: string; key: string; userId: string; name: string; avatar?: string; mine: boolean; picture: Picture; caption?: string; at: number };
export type Profile = { id: string; name: string; friendCode: string; ageOk: boolean; avatar?: string; /** The same picture large. */ avatarBig?: Picture; shareHistory: boolean; badges: string[]; keepCode: boolean };
/** `name` is what you see; `ownName` is what they call themselves, set if you renamed them. */
/** One occasion, kept on this device only. `with` lists the friends you met there. */
export type LogEntry = { key: string; mine: boolean; drink: string; place?: string; position?: Position; at: number; until?: number; with: string[];
  /** Made in test mode: never shown to friends. */
  test?: boolean };

export type Friend = { id: string; name: string; ownName?: string; phone?: string; avatar?: string; avatarBig?: Picture; badges?: string[]; unlocked?: string[]; /** Beers this month, if they share their diary. */ beers?: number; state: 'friend' | 'incoming' | 'outgoing' };
/** `ask` waits for the drinker, who turns it into `coming` or `declined`. */
export type ResponseKind = 'ask' | 'coming' | 'cheers' | 'declined';
export type Mood = { userId: string; mine: boolean; name: string; emoji: string; until: number };
/**
 * Which notifications somebody wants; told to friends, whose app then holds back. `off` names what should not
 * ring: a whole group of `NOTIFY_GROUPS` (`meetup`) or one kind of it (`meetup.rsvp`).
 */
export type NotifyWishes = { noFree: boolean; everyMinutes: number; oncePerPlace: boolean; off?: string[] };

/** What can be switched off: groups, each with its push kinds. */
export const NOTIFY_GROUPS: readonly { id: string; icon: string; name: string; kinds: readonly (readonly [kind: string, name: string])[]; /** Comes from your own devices, not from a friend. */ own?: boolean }[] = [
  { id: 'checkin', icon: '🍻', name: 'Check-ins', kinds: [['checkin', 'Jemand trinkt etwas'], ['retract', 'Ein Check-in wird zurückgenommen']] },
  { id: 'ask', icon: '🥲', name: 'Anfragen mitzutrinken', kinds: [['ask', 'Anfragen mitzutrinken']] },
  { id: 'reply', icon: '🍺', name: 'Antworten und Prost', kinds: [['accepted', 'Zusage auf deine Anfrage'], ['declined', 'Absage auf deine Anfrage'], ['coming', 'Jemand ist bei dir dabei'], ['cheers', 'Jemand prostet dir zu']] },
  { id: 'meetup', icon: '📅', name: 'Verabredungen', kinds: [['meetup', 'Neue Einladung'], ['meetupEdit', 'Eine Verabredung ändert sich'], ['meetupEnd', 'Eine Verabredung wird abgesagt'], ['rsvp', 'Antwort auf deine Einladung']] },
  { id: 'reminder', icon: '⏰', name: 'Erinnerung vor Verabredungen', kinds: [['reminder', 'Erinnerung vor Verabredungen']], own: true },
  { id: 'mood', icon: '🙂', name: 'Stimmung', kinds: [['mood', 'Stimmung']] },
  { id: 'post', icon: '📷', name: 'Bilder', kinds: [['post', 'Bilder']] },
  { id: 'scold', icon: '👆', name: 'Tadel', kinds: [['scold', 'Tadel von Freunden'], ['zimmermann', 'Den Zimmermann gemacht']] },
];
type NotifyGroup = (typeof NOTIFY_GROUPS)[number];
export const groupOf = (kind: string) => NOTIFY_GROUPS.find((g) => g.kinds.some(([k]) => k === kind))?.id;
/** Whether this push kind should not ring. */
export const silenced = (off: string[] | undefined, kind: string) => {
  const group = groupOf(kind);
  return !!group && !!off && (off.includes(group) || off.includes(`${group}.${kind}`));
};
/** Only names that exist, each once; a group with every kind off is off itself, which earlier versions understand too. */
export const tidyOff = (off: unknown): string[] => {
  if (!Array.isArray(off)) return [];
  return NOTIFY_GROUPS.flatMap((g) => {
    const quiet = g.kinds.filter(([kind]) => silenced(off, kind));
    return quiet.length === g.kinds.length ? [g.id] : quiet.map(([kind]) => `${g.id}.${kind}`);
  });
};
/** `off` after switching a group, or one kind of it. */
export const switchOff = (off: string[] | undefined, group: NotifyGroup, on: boolean, only?: string) => {
  const quiet = group.kinds.filter(([kind]) => (only === undefined || only === kind ? !on : silenced(off, kind)));
  return tidyOff([...(off ?? []).filter((o) => o.split('.')[0] !== group.id), ...quiet.map(([kind]) => `${group.id}.${kind}`)]);
};
export type RsvpKind = 'yes' | 'maybe' | 'no';
/** A plan with a time. `rsvps` holds the answers you know of: your own and those of your friends. */
export type Meetup = {
  key: string; id: string; host: string; hostName: string; mine: boolean; title: string; place?: string; position?: Position; startsAt: number;
  rsvps: { userId: string; name: string; kind: RsvpKind; mine: boolean }[];
};
export type NewMeetup = { title: string; place?: string; position?: Position; startsAt: number };
export type Position = { lat: number; lng: number };
export type NewCheckin = { drink: string; place?: string; position?: Position; hours?: number };
export type Checkin = {
  id: string;
  /** Set for your own check-ins. */
  mine?: boolean;
  userId: string;
  userName: string; avatar?: string; avatarBig?: Picture; badges?: string[];
  drink: string;
  place?: string;
  position?: Position;
  createdAt: string;
  expiresAt: string;
  /** `at` is when they answered, in milliseconds. */
  responses: { userId: string; name: string; kind: ResponseKind; at?: number; emoji?: string }[];
};

export interface RelayReport {
  /** Messages addressed to you that the relays hold between them. */
  messages: number;
  /** Of those, how many only one of the relays in use has. */
  single: number;
  /** Your own messages that still wait for enough relays to take them. */
  waiting: number;
  relays: {
    name: string;
    /** No longer written to. */
    readOnly: boolean;
    /** The live connection stands. */
    connected: boolean;
    /** How long the last answer took. */
    ms?: number;
    /** Since when it has not answered. */
    downSince?: number;
    /** How many messages it held when last asked for all of them, and when that was. */
    held?: number; missing?: number; listedAt?: number;
    /** Messages it does not take, for example because they are too old. */
    refused: number;
    /** What it last said, or what went wrong, when it did not take one. */
    reason?: string;
    /** No longer in use, and everything on it was copied: it is read until then (ms). */
    until?: number;
    /** No longer in use: so many messages on it are not safe on the others yet. */
    left?: number;
  }[];
  /** No longer in use and no longer read. */
  dropped: string[];
}

export interface Api {
  /** Calls back with the signed-in user's profile, or null. */
  watchSession(cb: (p: Profile | null) => void): () => void;
  createAccount(): Promise<void>;
  /** `keepData` keeps what is already stored on the device. */
  restoreAccount(key: string, keepData?: boolean): Promise<void>;
  /** Keep the invite code instead of renewing it after each request. */
  setKeepCode(keep: boolean): Promise<void>;
  /** Secret that brings the account back after a reinstall. */
  backupKey(): Promise<string | null>;
  /** Upcoming plans: yours and your friends'. */
  meetups(): Promise<Meetup[]>;
  createMeetup(m: NewMeetup): Promise<void>;
  /** Changes a plan of yours: friends see the new version and are told. */
  editMeetup(key: string, m: NewMeetup): Promise<void>;
  cancelMeetup(key: string): Promise<void>;
  /** Your answer to a plan; `null` takes it back. */
  rsvp(key: string, kind: RsvpKind | null): Promise<void>;
  signOut(): Promise<void>;
  /** Signs out every other device that has this account, as soon as it next looks. */
  signOutOthers(): Promise<void>;
  deleteAccount(): Promise<void>;
  saveProfile(name: string): Promise<void>;
  friends(): Promise<Friend[]>;
  requestFriend(code: string): Promise<void>;
  /** Makes the short form of your invite code usable and returns it. */
  shareCode(): Promise<string>;
  /** Invalidates the old friend code. */
  renewCode(): Promise<void>;
  acceptFriend(id: string): Promise<void>;
  removeFriend(id: string): Promise<void>;
  /** Only visible to you; an empty nickname restores their own name. */
  setNickname(id: string, nickname: string): Promise<void>;
  history(): Promise<LogEntry[]>;
  /** The badges you reached and since when, and those you lost by deleting entries. */
  keptBadges(): Promise<{ dates: Record<string, number>; lost: string[] }>;
  /** What you wore from when on, for how fast it gets its colours. */
  wearing(): Promise<Wearing>;
  /** Makes these yours for good, with the day each was reached. Only deleting entries they need takes them away. */
  keepBadges(dates: Record<string, number>): Promise<void>;
  /** What a friend lets you see of their history. */
  friendHistory(id: string): Promise<LogEntry[]>;
  setShareHistory(share: boolean): Promise<void>;
  /** A small JPEG in base64, or null for the standard picture. */
  /** The unlocked badge to show next to your name. */
  setBadges(icons: string[]): Promise<void>;
  /** All unlocked badges, so that friends can look at them. Only changes are sent. */
  setUnlocked(icons: string[]): Promise<void>;
  /** `big` is the same picture large, already uploaded. */
  setAvatar(data: string | null, big?: Picture): Promise<void>;
  /** Pictures of your friends and you, newest first. */
  feed(): Promise<Post[]>;
  /** Shares an uploaded picture with all friends. */
  post(picture: Picture, caption?: string): Promise<void>;
  /** Takes a post of yours back, also from your friends' devices. */
  deletePost(key: string): Promise<void>;
  addEntry(entry: Omit<LogEntry, 'key' | 'mine'>): Promise<void>;
  /** Changes drink, time, place or spot of an entry; who was there stays. */
  editEntry(key: string, entry: Pick<LogEntry, 'drink' | 'at' | 'until' | 'place' | 'position'>): Promise<void>;
  deleteEntry(key: string): Promise<void>;
  /** For the WhatsApp button; only your own devices get it. An empty value removes the number. */
  setPhone(id: string, phone: string): Promise<void>;
  activeCheckins(): Promise<Checkin[]>;
  checkIn(c: NewCheckin): Promise<void>;
  endCheckin(id: string): Promise<void>;
  /** Ends it and removes it from the diaries, as if it had not happened. */
  retractCheckin(id: string): Promise<void>;
  /** `null` takes the answer back. */
  respond(checkinId: string, kind: ResponseKind | null, emoji?: string): Promise<void>;
  /** Says yes or no to somebody who asked to join your check-in. */
  decide(checkinId: string, userId: string, ok: boolean): Promise<void>;
  /** Tells a friend off for one of the reasons; counts once a day for each friend. The reason is required, so that nothing in between can drop it unnoticed. */
  scold(id: string, why: Why): Promise<void>;
  /** Takes note of being told off; the notice goes away until somebody does it again. */
  dismissScolds(): Promise<void>;
  dismissGone(): Promise<void>;
  /** How often you said "come over". */
  hosted(): Promise<number>;
  /** Called after news was fetched from the relays. */
  onSynced(cb: () => void): () => void;
  /** Whether the relays have been asked since the app was opened or came back; until then "nobody" may be wrong. */
  looked(): boolean;
  /** The relays in use and for how long (ms) each has not answered; 0 when it does. A single miss does not count. */
  relays(): { name: string; downFor: number; answers: boolean }[];
  /** The large pictures you posted, and your profile picture. */
  myPictures(): Promise<Picture[]>;
  /** Everything known about the relays, for the developer settings. */
  relayReport(): Promise<RelayReport>;
  /** Asks every relay for the whole mailbox and copies what one lacks. */
  checkRelays(): Promise<void>;
  /** Stops reading one that is no longer in use at once, if everything on it was copied. Says whether it did. */
  dropRelay(name: string): Promise<boolean>;
  /** Takes that back: reads it again as if it had just been replaced. */
  readRelay(name: string): Promise<void>;
  /** The app is back from the background or online again: connects anew and looks at once. */
  resume(): Promise<void>;
  /** How often you scolded and were scolded, and who did today. */
  scolds(): Promise<{ given: number; got: number; zimmermann: number; whyGot: Record<string, number>; reasonsGiven: number; today: { name: string; why: Why }[] }>;
  /** Gives a friend who left without saying anything the badge for it. */
  zimmermann(id: string): Promise<void>;
  /** Who has left without a word within the last hours, you included. */
  gone(): Promise<{ userId: string; name: string; at: number; /** You said so, and can take it back. */ mine: boolean }[]>;
  ungone(): Promise<void>;
  moods(): Promise<Mood[]>;
  /** `null` takes it away. */
  setMood(emoji: string | null, hours: number): Promise<void>;
  notifyWishes(): Promise<NotifyWishes>;
  setNotifyWishes(wishes: NotifyWishes): Promise<void>;
  /** Per friend: the kinds of notification that should not ring from them. */
  friendOff(): Promise<Record<string, string[]>>;
  setFriendOff(id: string, off: string[]): Promise<void>;
  report(checkinId: string): Promise<void>;
  registerPushToken(token: string): Promise<void>;
  /** Signs in the device that shows this code with your account. */
  linkDevice(code: string, pin: string): Promise<void>;
  /** Brings home and own drinks to your other devices. */
  syncSettings(): Promise<void>;
}
