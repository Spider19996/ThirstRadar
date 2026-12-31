// SPDX-License-Identifier: GPL-3.0-or-later
// What is sent between devices and what each of them stores.
import type { Wearing } from '../../lib/refine.ts';
import type { Packed } from './pack.ts';
import type { Picture, RsvpKind, Checkin, Friend, LogEntry, Position, ResponseKind, NotifyWishes } from '../types.ts';
import type { Event } from 'nostr-tools/pure';

export type Store = { get(): Promise<string | null>; set(v: string): Promise<void> };

export type Body =
  | { t: 'request'; name: string; secret: string }
  | { t: 'accept'; name: string }
  | { t: 'remove' }
  | { t: 'checkin'; id: string; drink: string; place?: string; position?: Position; createdAt: number; hours?: number }
  /** `retract`: it never happened, so it leaves the diary too. */
  | { t: 'end'; id: string; retract?: boolean }
  /** `to` is set in the copies for your own devices and your friends: whose check-in you answered. */
  | { t: 'response'; id: string; kind: ResponseKind | 'none'; name: string; to?: string; /** With a cheers: sent instead of the mugs. */ emoji?: string }
  | { t: 'mood'; emoji: string; until: number }
  /** `to` is set in the copy for your own devices. */
  | { t: 'scold'; to?: string; why?: string }
  | { t: 'scoldsSeen' }
  /** Between your own devices: you have seen who left. */
  | { t: 'goneSeen' }
  /** A friend says you left without a word. `to` is set in the copy for your own devices. */
  | { t: 'zimmermann'; to?: string }
  /** Tells everybody else that `who` did that. A type of its own: nobody may take it for theirs. */
  | { t: 'gone'; who: string; name: string }
  /** Whoever said so takes it back; `of` is when they said it. */
  | { t: 'ungone'; who: string; of: number }
  /** A plan; `end` takes it back. Answers go to the host and your own devices. */
  | { t: 'meetup'; id: string; title: string; place?: string; position?: Position; startsAt: number }
  | { t: 'meetupEnd'; id: string }
  | { t: 'rsvp'; id: string; host: string; kind: RsvpKind | 'none'; name: string }
  /** Only between your own devices: every device that signed in before this moment signs out. */
  | { t: 'signout' }
  | { t: 'hosted'; mark: string }
  | { t: 'notify'; noFree: boolean; everyMinutes: number; oncePerPlace: boolean; off?: string[]; /** Only between your own devices. */ mutes?: Record<string, string[]> }
  /** The drinker's answer to somebody who asked to join. */
  | { t: 'decision'; id: string; user: string; name: string; ok: boolean }
  /** Only between your own devices: what changed in the diary and the settings. */
  | { t: 'sync'; log?: LogEntry[]; removed?: string[]; /** You deleted these. Without it they may only have been too old for a version that kept 500. */ meant?: true; phones?: Record<string, string>; extras?: string }
  /** Only between your own devices: the diary as a whole, in several parts, the badges you have and when you wore which. */
  | { t: 'diary'; log?: Packed; kept?: [icon: string, ...Kept][]; wore?: Wearing }
  /** The secret key, for a device that shows its sign-in code. */
  | { t: 'link'; key: string; /** Six digits that the signed-in phone shows and the new device asks for. */ pin?: string }
  /** The full invite code, left where whoever knows the short one finds it. */
  | { t: 'invite'; code: string }
  | { t: 'backup'; data: Backup }
  /** `big`: the same picture large, on Blossom servers. */
  | { t: 'avatar'; data: string | null; big?: Picture }
  /** A picture for the feed; `unpost` takes it back. */
  | { t: 'post'; id: string; picture: Picture; caption?: string }
  /** Your earlier pictures, for a new friend. */
  | { t: 'posts'; posts: { id: string; picture: Picture; caption?: string; at: number }[] }
  | { t: 'unpost'; id: string }
  | { t: 'badges'; icons: string[] }
  | { t: 'unlocked'; icons: string[] }
  | { t: 'history'; name?: string; entries: Shared[]; beers?: { month: string; n: number } }
  | { t: 'push'; token: string; off?: boolean };
/**
 * What friends get to see of an entry. Who else was there is only a tag (see `tagOf`), and only for those who share
 * their own history: whoever is not friends with them too learns nothing about them.
 */
export type Shared = Pick<LogEntry, 'key' | 'drink' | 'place' | 'position' | 'at' | 'until'> & { with?: string[] };
/** `at` orders messages. */
export type Message = Body & { at: number };
/** What this version can read. Anything else comes from a newer one and is left unread on the relays
 * for when this device has updated, instead of being thrown away. */
export const KNOWN: Record<Body['t'], true> = {
  request: true, accept: true, remove: true, checkin: true, end: true, response: true, mood: true, scold: true, scoldsSeen: true, goneSeen: true, zimmermann: true, gone: true, ungone: true,
  meetup: true, meetupEnd: true, rsvp: true, signout: true, hosted: true, notify: true, decision: true, sync: true, diary: true, link: true,
  invite: true, backup: true, avatar: true, post: true, posts: true, unpost: true, badges: true, unlocked: true, history: true, push: true,
};

export type Contact = { name: string; nickname?: string; state: Friend['state'] };
export type Backup = { name: string; ageOk: boolean; secret: string; friends: Record<string, Contact>; avatar?: string; avatarBig?: Picture; hideHistory?: boolean; badges?: string[]; keepCode?: boolean; tokens?: Record<string, string | string[]>; myTokens?: string[] };
/** When this was noted (the later note counts) and since when the badge is yours: 0 if you deleted entries it needed. */
export type Kept = [noted: number, since: number];

export type State = Backup & {
  checkins: Record<string, Checkin>; seen: string[]; backupAt: number; myToken?: string; log: LogEntry[]; phones: Record<string, string>;
  /** Wrapped messages that still have to reach a mailbox. */
  outbox?: Event[];
  avatars: Record<string, string>; avatarsBig?: Record<string, Picture>; worn: Record<string, string[]>;
  /** The feed by `author:id`, yours included; kept until taken back. */
  posts?: Record<string, { id: string; from: string; picture: Picture; caption?: string; at: number; test?: boolean }>; postsRead?: boolean; unlocked?: string[]; unlockedBy?: Record<string, string[]>;
  mood?: { emoji: string; until: number }; moods?: Record<string, { emoji: string; until: number }>;
  /** `day|friend` for every day you scolded them, or they you. */
  scoldsGiven?: string[]; scoldsGot?: string[];
  /** `day|friend|reason`, for the badges of each reason. */
  whyGiven?: string[]; whyGot?: string[];
  /** `day|friend` for every time a friend said you had left without a word. */
  zimmermann?: string[];
  /** Who has lately left without a word, by their key. */
  gone?: Record<string, { name: string; at: number; /** The friends who said so. */ by?: string[]; /** You said so yourself. */ mine?: boolean }>;
  /** When each friend last told you off, and up to when you have taken note. */
  scoldedAt?: Record<string, number>; scoldsSeen?: number; scoldedWhy?: Record<string, string>;
  /** `checkin|friend` for everybody you said "come over" to. */
  hosted?: string[];
  notify?: NotifyWishes; notifyOf?: Record<string, NotifyWishes>;
  /** Per friend: kinds of notification you do not want from them. */
  mutes?: Record<string, string[]>;
  /** When this device first started; devices from before a `signout` obey it. Missing on devices older than the feature. */
  since?: number; signedOut?: boolean;
  /** Plans by `host:id`, with the answers known. */
  meetups?: Record<string, { id: string; host: string; hostName: string; title: string; place?: string; position?: Position; startsAt: number; rsvps: Record<string, { name: string; kind: RsvpKind; mine?: boolean }>; mine?: boolean; test?: boolean }>;
  /** When and about what each friend's phone last rang for a check-in of yours. */
  rung?: Record<string, { at: number; place: string; drink: string }>; /** When each friend last got a notification of each kind: `friend|kind`. */ rungAt?: Record<string, number>; histories: Record<string, { at: number; entries: LogEntry[]; beers?: { month: string; n: number } }>;
  /** Every badge you ever reached, by its icon. It is yours from then on, whatever happens to what it was given for. */
  kept?: Record<string, Kept>;
  /** When you put on which badge, the oldest first; '' for taking it off. */
  wearing?: Wearing;
  /** What earlier versions noted here to find what changed. */
  synced?: unknown; snapshotAt?: number; extrasAt?: number;
  /** When a mailbox last answered (seconds): what is newer is asked for first. */
  mailAt?: number;
  /** The relays that between them were last seen to hold the whole mailbox. */
  spreadOver?: string;
  /** When all of them were last asked for that. */
  spreadTried?: number;
  /** Since when nothing is left on a relay no longer in use that the others lack (ms). */
  readOut?: Record<string, number>;
};
