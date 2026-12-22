// SPDX-License-Identifier: GPL-3.0-or-later
// No server of our own: every message is encrypted for one recipient and parked on Nostr relays.
// The state (friends, check-ins) lives only on the device and is rebuilt from those messages.
import { t } from '../lib/i18n.ts';
import { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent, type Event } from 'nostr-tools/pure';
import * as nip19 from 'nostr-tools/nip19';
import * as nip44 from 'nostr-tools/nip44';
import { SimplePool } from 'nostr-tools/pool';

import { BADGE_ICONS, wornIcons as icons } from '../lib/badges.ts';
import { clean, isRude } from '../lib/badwords.ts';
import { familyOf } from '../lib/drinks.ts';
import { beersThisMonth, monthOf } from '../lib/stats.ts';
import { linkTogether } from '../lib/together.ts';
import type { PushNote } from './push';
import { whatsappNumber } from '../lib/whatsapp.ts';
import { checkPicture } from '../lib/blossom.ts';
import { groupOf, NOTIFY_GROUPS, type Meetup, type Picture, type Post, type RsvpKind, type Api, type Checkin, type Friend, type LogEntry, type Position, type Profile, type ResponseKind, type NotifyWishes } from './types.ts';

export type Store = { get(): Promise<string | null>; set(v: string): Promise<void> };

type Body =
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
  | { t: 'scold'; to?: string }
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
  | { t: 'sync'; log?: LogEntry[]; removed?: string[]; phones?: Record<string, string>; extras?: string }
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
/** What friends get to see of an entry. Who else was there is nobody's business to pass on. */
type Shared = Pick<LogEntry, 'key' | 'drink' | 'place' | 'position' | 'at' | 'until'>;
/** `at` orders messages. */
type Message = Body & { at: number };
/** What this version can read. Anything else comes from a newer one and is left unread on the relays
 * for when this device has updated, instead of being thrown away. */
const KNOWN: Record<Body['t'], true> = {
  request: true, accept: true, remove: true, checkin: true, end: true, response: true, mood: true, scold: true, scoldsSeen: true, goneSeen: true, zimmermann: true, gone: true, ungone: true,
  meetup: true, meetupEnd: true, rsvp: true, signout: true, hosted: true, notify: true, decision: true, sync: true, link: true,
  invite: true, backup: true, avatar: true, post: true, posts: true, unpost: true, badges: true, unlocked: true, history: true, push: true,
};

type Contact = { name: string; nickname?: string; state: Friend['state'] };
type Backup = { name: string; ageOk: boolean; secret: string; friends: Record<string, Contact>; avatar?: string; avatarBig?: Picture; hideHistory?: boolean; badges?: string[]; keepCode?: boolean; tokens?: Record<string, string | string[]>; myTokens?: string[] };
type State = Backup & {
  checkins: Record<string, Checkin>; seen: string[]; backupAt: number; myToken?: string; log: LogEntry[]; phones: Record<string, string>;
  /** Wrapped messages that still have to reach a mailbox. */
  outbox?: Event[];
  avatars: Record<string, string>; avatarsBig?: Record<string, Picture>; worn: Record<string, string[]>;
  /** The feed by `author:id`, yours included; kept until taken back. */
  posts?: Record<string, { id: string; from: string; picture: Picture; caption?: string; at: number; test?: boolean }>; postsRead?: boolean; unlocked?: string[]; unlockedBy?: Record<string, string[]>;
  mood?: { emoji: string; until: number }; moods?: Record<string, { emoji: string; until: number }>;
  /** `day|friend` for every day you scolded them, or they you. */
  scoldsGiven?: string[]; scoldsGot?: string[];
  /** `day|friend` for every time a friend said you had left without a word. */
  zimmermann?: string[];
  /** Who has lately left without a word, by their key. */
  gone?: Record<string, { name: string; at: number; /** The friends who said so. */ by?: string[]; /** You said so yourself. */ mine?: boolean }>;
  /** When each friend last told you off, and up to when you have taken note. */
  scoldedAt?: Record<string, number>; scoldsSeen?: number;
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
  /** The diary as your other devices last got it, to send only what changed. */
  synced?: Record<string, string>; snapshotAt?: number; extrasAt?: number;
  /** When a mailbox last answered (seconds): what is newer is asked for first. */
  mailAt?: number;
  /** The relays that between them were last seen to hold the whole mailbox. */
  spreadOver?: string;
  /** When all of them were last asked for that. */
  spreadTried?: number;
  /** Since when nothing is left on a relay no longer in use that the others lack (ms). */
  readOut?: Record<string, number>;
};

const HOUR = 3_600_000;
const MAX_HOURS = 12;
const MAX_INCOMING = 50;
/** The backup expires on the relays after a year, so it is written again long before. */
const BACKUP_EVERY = 30 * 24 * HOUR;
/** How often the whole mailbox is looked through, for what a friend wrote offline and sent much later. */
const FULL_EVERY = HOUR / 6;
/** Clocks differ, and a message may take a while to be sent. */
const OVERLAP = 3600;
/** Changes between your devices only have to outlast the next full copy. */
const CHANGES_TTL = 60 * 24 * 3600;
/** Entries per message: one message must stay below 64 KB. */
/** More than this never waits; the oldest give way. */
const OUTBOX = 300;
/** So many relays must have taken a message before it leaves the outbox: one alone may lose it. */
const COPIES = 2;
/** So many messages at most are copied from relay to relay at a time. */
const SPREAD = 200;
/** So many times 500 messages are looked through at most. */
const PAGES = 10;
/** Must be more than that, or old messages would be taken for new ones. */
const SEEN = 6000;
/** What a relay answers when trying again is no use. */
const FOR_GOOD = /^(blocked|invalid|pow|restricted|auth-required):|too (old|early)/i;
/** What it answers when a message is too old for it: then all older ones are as well. */
const TOO_OLD = /too (old|early)/i;
/** So long a relay no longer in use is still read after everything on it was copied: a friend's app may be late to notice. */
const READ_OUT = 14 * 24 * HOUR;
const shortName = (url: string) => url.replace(/^wss?:\/\//, '');
/** So many times in a row a relay may hang up or keep silent while copying, before it is left alone until the next time. */
const STRIKES = 4;
const CHUNK = 80;
const MAX_DEVICES = 5;
const LINK = 'durstradar-link:';
const INVITE_TTL = 14 * 24 * 3600;
const WRAP = 1059; // NIP-59 gift wrap
const SEAL = 13;
const RUMOR = 14;

const random = (n: number) => {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => alphabet[b % 32]).join('');
};
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
const now = () => Math.floor(Date.now() / 1000);
const empty = (): State => ({
  name: '', ageOk: false, secret: random(10), friends: {}, checkins: {}, seen: [], backupAt: 0, log: [], phones: {}, avatars: {}, worn: {}, histories: {},
});
/**
 * Asking to join ("do you always drink alone?") only shows interest. It counts as drinking together once
 * whoever asked has logged a drink of their own while the other check-in is running.
 */
function countJoined(s: State, me: string) {
  const running = Object.values(s.checkins).filter((c) => Date.parse(c.expiresAt) > Date.now());
  for (const c of running)
    for (const r of c.responses) {
      if (r.kind !== 'coming' || (c.userId !== me && r.userId !== me)) continue;
      const own = running.find((o) => o.userId === r.userId && o.id !== c.id);
      if (!own) continue;
      // Yours: they turned up. Theirs: your own drink is the one you had as their guest.
      const hosting = c.userId === me;
      const entry = s.log.find((e) => e.key === (hosting ? c.id : own.id));
      const other = hosting ? r.userId : c.userId;
      if (!entry) continue;
      if (!hosting) entry.mine = false;
      if (!entry.with.includes(other)) entry.with.push(other);
    }
}

// Entries can be added for the past, so the oldest ones go first, not the ones added first.
function trim(s: State) {
  s.log = s.log.sort((a, b) => a.at - b.at).slice(-500);
}

/** A yes makes them one of the party, a no stays visible to them only. */
function decided(s: State, c: Checkin | undefined, user: string, name: string, ok: boolean, at: number) {
  if (c) c.responses = [...c.responses.filter((r) => r.userId !== user), { userId: user, name, kind: ok ? 'coming' : 'declined', at }];
}

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const wishes = (v: Partial<NotifyWishes>): NotifyWishes => ({
  noFree: v.noFree === true, everyMinutes: Math.min(Math.max(Number(v.everyMinutes) || 0, 0), 24 * 60), oncePerPlace: v.oncePerPlace === true,
  noMood: !!v.noMood,
  off: Array.isArray(v.off) ? [...new Set(v.off.filter((g): g is string => NOTIFY_GROUPS.some((n) => n[0] === g)))] : [],
});
const MAX_MEETUPS = 40;
const KINDS = ['yes', 'maybe', 'no'];
/** Takes a plan from a message, or nothing if it makes no sense. */
function takeMeetup(s: State, host: string, hostName: string, m: { id: string; title: string; place?: string; position?: Position; startsAt: number }, mine = false) {
  const startsAt = Number(m.startsAt);
  const title = clean(text(m.title, 60)).trim();
  if (!title || !(startsAt > Date.now() - 6 * HOUR) || startsAt > Date.now() + 366 * 24 * HOUR) return;
  const key = `${host}:${text(m.id, 40)}`;
  const known = s.meetups?.[key];
  (s.meetups ??= {})[key] = { id: text(m.id, 40), host, hostName, title, place: m.place ? clean(text(m.place, 60)) : undefined, position: place(m.position), startsAt, rsvps: known?.rsvps ?? {}, ...(mine && { mine }), ...(known?.test && { test: true }) };
  const keys = Object.keys(s.meetups).sort((a, b) => s.meetups![a].startsAt - s.meetups![b].startsAt);
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_MEETUPS))) delete s.meetups[old];
}
function takeRsvp(s: State, from: string, m: { id: string; host: string; kind: RsvpKind | 'none'; name: string }, mine = false) {
  const meetup = s.meetups?.[`${m.host}:${m.id}`];
  if (!meetup) return;
  if (m.kind === 'none') delete meetup.rsvps[from];
  else if (KINDS.includes(m.kind)) meetup.rsvps[from] = { name: clean(text(m.name, 40)) || t('Neuer Kontakt'), kind: m.kind, ...(mine && { mine }) };
}
const feeling = (m: { emoji: unknown; until: unknown }) =>
  ({ emoji: text(m.emoji, 16), until: Math.min(Number(m.until) || 0, Date.now() + 24 * HOUR) });

/** How long it is shown that somebody left. */
const GONE_FOR = HOUR;
/** `by` is the friend who says so; without one it is you. */
function left(s: State, who: string, name: string, at: number, by?: string) {
  const was = s.gone?.[who];
  const entry = { name, at: Math.min(at, Date.now()), by: [...new Set([...(was?.by ?? []), ...(by ? [by] : [])])], mine: was?.mine || !by };
  const list = Object.entries({ ...s.gone, [who]: entry });
  s.gone = Object.fromEntries(list.filter(([, g]) => g.at > Date.now() - GONE_FOR).slice(-20));
}
/** Takes back what `by` said, or you. It stays while somebody else still says so. */
function unleft(s: State, who: string, by?: string) {
  const g = s.gone?.[who];
  if (!g) return;
  if (by) g.by = g.by?.filter((pk) => pk !== by);
  else g.mine = false;
  if (!g.mine && !g.by?.length) delete s.gone![who];
}

const emojiOf = (m: { emoji?: unknown }) => (text(m.emoji, 16) ? { emoji: text(m.emoji, 16) } : {});

const lifetime = (hours: unknown) => (Math.min(Math.max(Number(hours) || 0, 0), MAX_HOURS) || 4) * HOUR;
const every = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((i) => BADGE_ICONS.has(i)))] : []) as string[];
const picture = (v: unknown) => (typeof v === 'string' && v.length <= 28_000 && /^[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);
/** At most this many posts are kept; the oldest give way. */
const MAX_POSTS = 1000;
const POST_TTL = 30 * 24 * 3600;
/** One message must stay below 64 KB. */
const POSTS_PER_MESSAGE = 30;
function takePost(s: State, from: string, m: { id: string; picture: Picture; caption?: string; at: number }) {
  const picture = checkPicture(m.picture);
  const id = text(m.id, 40);
  if (!picture || !id) return;
  const caption = clean(text(m.caption, 300)).trim() || undefined;
  (s.posts ??= {})[`${from}:${id}`] = { id, from, picture, caption, at: Math.min(Number(m.at) || Date.now(), Date.now()) };
  const keys = Object.keys(s.posts);
  if (keys.length > MAX_POSTS) for (const key of keys.sort((a, b) => s.posts![a].at - s.posts![b].at).slice(0, keys.length - MAX_POSTS)) delete s.posts[key];
}
const place = (p?: Position) => {
  const lat = Number(p?.lat);
  const lng = Number(p?.lng);
  return p && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
};

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
/** Eight characters that stand for a full invite code, as long as that code is valid. */
const shortCode = async (full: string) => Array.from((await digest(`invite:${full}`)).slice(0, 8), (b) => ALPHABET[b % 32]).join('');
/** Both sides derive the same mailbox from the short code; slow on purpose, against guessing. */
async function mailbox(short: string) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(short), 'PBKDF2', false, ['deriveBits']);
  const salt = new TextEncoder().encode('durstradar-invite');
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200_000 }, material, 256));
}
/** The short code in what somebody typed or pasted, such as a whole invitation message. */
export const findShortCode = (input: string) => {
  const found = input.toUpperCase().match(/\b[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}\b/)?.[0] ?? input.toUpperCase().replace(/[\s-]/g, '');
  return /^[2-9A-HJ-NP-Z]{8}$/.test(found.replace('-', '')) ? found.replace('-', '') : undefined;
};

/** Encrypt for `to` so that relays learn neither content nor sender. */
function wrap(message: Message, from: Uint8Array, to: string, ttl: number): Event {
  const me = getPublicKey(from);
  const rumor = { pubkey: me, kind: RUMOR, created_at: now(), tags: [['p', to]], content: JSON.stringify(message) };
  const seal = finalizeEvent(
    { kind: SEAL, created_at: now(), tags: [], content: nip44.encrypt(JSON.stringify(rumor), nip44.getConversationKey(from, to)) },
    from,
  );
  const once = generateSecretKey();
  return finalizeEvent(
    {
      kind: WRAP,
      created_at: now(),
      tags: [['p', to], ['expiration', String(now() + Math.ceil(ttl))]],
      content: nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(once, to)),
    },
    once,
  );
}

/** Returns the authenticated sender and message, or null for anything forged or foreign. */
function unwrap(event: Event, me: Uint8Array, keys = new Map<string, Uint8Array>()): { from: string; message: Message } | null {
  try {
    const seal = JSON.parse(nip44.decrypt(event.content, nip44.getConversationKey(me, event.pubkey)));
    if (seal.kind !== SEAL || !verifyEvent(seal)) return null;
    // Working out the key takes longer than reading the message, and a friend's is always the same.
    const key = keys.get(seal.pubkey) ?? nip44.getConversationKey(me, seal.pubkey);
    keys.set(seal.pubkey, key);
    const rumor = JSON.parse(nip44.decrypt(seal.content, key));
    // Only the seal is signed: without this check anybody could claim to be anybody.
    if (rumor.pubkey !== seal.pubkey) return null;
    const message = JSON.parse(rumor.content) as Message;
    return typeof message?.at === 'number' ? { from: seal.pubkey, message } : null;
  } catch {
    return null;
  }
}

/** A push address as browsers hand it out. */
const sameDevice = (a: string, b: string) => a.split('#')[0] === b.split('#')[0];
const isToken = (v: unknown): v is string => typeof v === 'string' && v.length <= 1000 && /^https:\/\/[^\s]+$/.test(v);

/** For a device that is not signed in yet: show `code`, and `offer` resolves once another device answers it. */
export function createLink(relays: string[]) {
  const me = generateSecretKey();
  const pool = new SimplePool();
  let stopped = false;
  const offer = (async () => {
    while (!stopped) {
      const events = await pool.querySync(relays, { kinds: [WRAP], '#p': [getPublicKey(me)] }, { maxWait: 3000 });
      for (const e of events) {
        const message = unwrap(e, me)?.message;
        if (message?.t === 'link' && typeof message.pin === 'string' && /^\d{6}$/.test(message.pin)) return { key: message.key, pin: message.pin };
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    return null;
  })();
  return { code: LINK + nip19.npubEncode(getPublicKey(me)), offer, stop: () => void (stopped = true) };
}

/** A notification is put into words by the other phone, which cannot filter: swear words stay here. */
const polite = (note: PushNote): PushNote => ({
  ...note, name: clean(note.name), place: note.place && clean(note.place),
  drink: note.drink && (clean(note.drink) || '…'),
});

const rude = () => t('Bitte wähle einen anderen Namen, dieser enthält ein Schimpfwort.');

export function createNostrApi({ keyStore, data, defaultRelays, oldRelays = [], push, extras, quiet, reuseMs }: {
  keyStore: Store; data: Store; defaultRelays: string[];
  /** No longer written to, but still read, so that nothing left there is lost. */
  oldRelays?: string[];
  /** Settings kept outside the account's state that your other devices should have too. */
  extras?: Store;
  /** Test mode: check-ins, moods and entries stay on your own devices. */
  quiet?: () => Promise<boolean>;
  /**
   * Screens are answered from what is stored, and the relays are asked behind their back at most
   * this often. Without it every question waits for the relays.
   */
  reuseMs?: number;
  push?: (tokens: string[], note: PushNote) => Promise<void>;
}): Api {
  const pool = new SimplePool();
  let readFrom = [...defaultRelays, ...oldRelays];
  /** Those no longer in use drop out once everything on them has been on the others for a while. */
  const stillRead = (s: State) => [...defaultRelays, ...oldRelays.filter((url) => !s.readOut?.[url] || Date.now() - s.readOut[url] < READ_OUT)];
  const listeners = new Set<(p: Profile | null) => void>();

  // One operation at a time, so parallel screens cannot overwrite each other's state.
  let tail: Promise<unknown> = Promise.resolve();
  const queued = <T>(fn: () => Promise<T>): Promise<T> => {
    const result = tail.then(fn);
    tail = result.catch(() => {});
    return result;
  };

  const secretKey = async () => {
    const hex = await keyStore.get();
    return hex ? fromHex(hex) : null;
  };
  /** Stored names are checked on every read, so that older ones disappear too. */
  const load = async (): Promise<State> => {
    const stored = await data.get();
    const s: State = { ...empty(), ...JSON.parse(stored || '{}') };
    if (!stored) s.since = Date.now();
    s.name = clean(s.name);
    for (const f of Object.values(s.friends)) {
      f.name = clean(f.name);
      if (f.nickname && isRude(f.nickname)) delete f.nickname;
    }
    for (const c of Object.values(s.checkins)) {
      c.userName = clean(c.userName) || t('Neuer Kontakt');
      for (const r of c.responses) r.name = clean(r.name) || t('Neuer Kontakt');
    }
    return s;
  };
  const save = (s: State) => data.set(JSON.stringify(s));

  const codeOf = (sk: Uint8Array, s: State) => `${nip19.npubEncode(getPublicKey(sk))}.${s.secret}`;
  const publishProfile = async () => {
    const sk = await secretKey();
    let profile: Profile | null = null;
    if (sk) {
      const s = await load();
      if (!(await data.get())) await save(s); // keeps the invite secret stable
      profile = { id: getPublicKey(sk), name: s.name, ageOk: s.ageOk, friendCode: codeOf(sk, s), avatar: s.avatar, avatarBig: s.avatarBig, shareHistory: !s.hideHistory, badges: icons(s.badges), keepCode: !!s.keepCode };
    }
    listeners.forEach((l) => l(profile));
  };

  /** Who took a message that is still in the outbox, by its id. */
  const taken = new Map<string, Set<string>>();
  /** `relay id` for what a relay will never take. */
  const refused = new Set<string>();
  /** What each relay last gave as the reason for not taking one. */
  const reasons = new Map<string, string>();
  /** From when on back a relay finds messages too old (seconds). */
  const tooOld = new Map<string, number>();
  const hand = async (url: string, event: Event) => {
    try {
      await pool.publish([url], event)[0];
      return true;
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      reasons.set(url, reason.slice(0, 120));
      if (FOR_GOOD.test(reason)) refused.add(`${url} ${event.id}`);
      if (TOO_OLD.test(reason)) tooOld.set(url, Math.max(tooOld.get(url) ?? 0, event.created_at));
      return false;
    }
  };
  /** To every relay that does not have it yet. True once enough have it, false while only one does; fails when none does. */
  async function publish(event: Event): Promise<boolean> {
    const have = taken.get(event.id) ?? new Set<string>();
    taken.set(event.id, have);
    const enough = () => have.size >= Math.min(COPIES, defaultRelays.length);
    const open = () => defaultRelays.filter((url) => !have.has(url) && !refused.has(`${url} ${event.id}`));
    await new Promise<void>((done) => {
      const urls = open();
      let left = urls.length;
      if (!left || enough()) return done();
      for (const url of urls)
        hand(url, event).then((ok) => {
          if (ok) have.add(url);
          // The second one gets a moment; the others go on by themselves.
          if (ok && have.size === 1) setTimeout(done, 1500);
          if (enough() || !--left) done();
        });
    });
    if (!have.size) {
      taken.delete(event.id);
      throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
    }
    const over = enough() || !open().length;
    if (over) taken.delete(event.id);
    return over;
  }
  // In the app messages wait in the outbox, so that nobody waits for a mailbox. What has to have
  // arrived before going on, such as before an account is deleted, is sent at once.
  let atOnce = !reuseMs;
  async function send(sk: Uint8Array, s: State, to: string, body: Body, ttl = 14 * 24 * 3600) {
    const event = wrap({ ...body, at: Date.now() }, sk, to, ttl);
    if (atOnce) await publish(event);
    else s.outbox = [...(s.outbox ?? []), event].slice(-OUTBOX);
    // A device must not apply its own messages to itself later on.
    s.seen.push(event.id);
  }

  /** Rings that wait until what they announce is in the mailbox. */
  let rings: (() => unknown)[] = [];
  let pumping = false;
  /** Empties the outbox, in order. What too few mailboxes take stays for the next time. */
  async function pump() {
    if (pumping || !reuseMs) return;
    pumping = true;
    try {
      for (;;) {
        const waiting = (await load()).outbox ?? [];
        const done = new Set<string>();
        // One that no mailbox takes must not hold back the rest; three in a row means offline.
        let failed = 0;
        for (const event of waiting) {
          const expires = Number(event.tags.find((tag) => tag[0] === 'expiration')?.[1]);
          // A fractional expiration (older versions sent plans so) is refused by every relay and would block the outbox for good.
          if (expires && (expires < now() || !Number.isInteger(expires))) done.add(event.id);
          else {
            const over = await publish(event).catch(() => undefined);
            if (over) done.add(event.id);
            if (over !== undefined) failed = 0;
            else if (++failed === 3) break;
          }
        }
        if (done.size)
          await queued(async () => {
            const s = await load();
            s.outbox = s.outbox?.filter((event) => !done.has(event.id));
            await save(s);
          });
        // One copy is enough for the friend to find it; it stays here only to get a second one.
        if (waiting.some((event) => !done.has(event.id) && !taken.has(event.id))) return;
        if (done.size < waiting.length) break;
        if (!waiting.length) break;
      }
      rings.splice(0).forEach((ring) => ring());
    } finally {
      pumping = false;
    }
  }

  /** Best effort: a copy for your other devices. */
  const toMyDevices = (sk: Uint8Array, s: State, body: Body, ttl = CHANGES_TTL) =>
    send(sk, s, getPublicKey(sk), body, ttl);

  async function sendLog(sk: Uint8Array, s: State, entries: LogEntry[], ttl?: number) {
    for (let i = 0; i < entries.length; i += CHUNK) await toMyDevices(sk, s, { t: 'sync', log: entries.slice(i, i + CHUNK) }, ttl);
  }

  /** Sends what changed in the diary since last time. */
  async function syncLog(sk: Uint8Array, s: State) {
    const before = s.synced ?? {};
    const after = Object.fromEntries(s.log.map((e) => [e.key, JSON.stringify(e)]));
    const changed = s.log.filter((e) => before[e.key] !== after[e.key]);
    const removed = Object.keys(before).filter((key) => !(key in after));
    if (!changed.length && !removed.length) return;
    await sendLog(sk, s, changed);
    if (removed.length) await toMyDevices(sk, s, { t: 'sync', removed });
    s.synced = after;
  }

  /** Everything at once, for a device that joins later. */
  async function snapshot(sk: Uint8Array, s: State) {
    const year = 365 * 24 * 3600;
    await sendLog(sk, s, s.log, year);
    const own = (await extras?.get()) || undefined;
    await toMyDevices(sk, s, { t: 'sync', phones: s.phones, extras: own }, year);
    s.snapshotAt = Date.now();
  }

  /** Own encrypted copy of the friend list, so a restored account gets its friends back. */
  async function backUp(sk: Uint8Array, s: State) {
    const { name, ageOk, secret, friends, avatar, hideHistory, badges, keepCode, tokens, myTokens } = s;
    s.backupAt = Date.now();
    await send(sk, s, getPublicKey(sk), { t: 'backup', data: { name, ageOk, secret, friends, avatar, hideHistory, badges, keepCode, tokens, myTokens } }, 365 * 24 * 3600);
  }

  /** What they counted for this month; older apps send no count, so their shared entries have to do. */
  const beersOf = (h?: State['histories'][string]) => {
    if (h?.beers) return h.beers.month === monthOf(Date.now()) ? h.beers.n : 0;
    return h?.entries.length ? beersThisMonth(h.entries) : undefined;
  };

  const sharedHistory = (s: State): Shared[] =>
    s.hideHistory ? [] : s.log.filter((e) => !e.test).slice(-50).map(({ key, drink, place, position, at, until }) => ({ key, drink, place, position, at, until }));

  /** Best effort: a mailbox that is down must not fail what the user just did. */
  async function tell(sk: Uint8Array, s: State, body: Body, targets = friendPubkeys(s)) {
    await Promise.allSettled(targets.map((pk) => send(sk, s, pk, body)));
  }
  const shareHistory = (sk: Uint8Array, s: State, targets?: string[]) =>
    tell(sk, s, {
      // With the name, so that renaming reaches friends.
      t: 'history', name: s.name, entries: sharedHistory(s),
      // Counted here: the shared list ends after 50 entries.
      ...(!s.hideHistory && { beers: { month: monthOf(Date.now()), n: beersThisMonth(s.log) } }),
    }, targets);
  /** A push service that is down must not fail what the user just did. */
  const wake = (s: State, targets: string[], note: PushNote, spot = '') => {
    const ring = targets.filter((pk) => {
      const want = s.notifyOf?.[pk];
      const last = s.rung?.[pk];
      if (want?.off?.includes(groupOf(note.kind) ?? '')) return false;
      // Taking back only makes sense for somebody who heard of it.
      if (note.kind === 'retract') return !want || (last?.drink === note.drink && note.at - last.at < MAX_HOURS * HOUR);
      if (note.kind === 'mood' && want?.noMood) return false;
      if (note.kind === 'checkin') {
        if (want?.noFree && familyOf(note.drink) === 'Alkoholfrei') return false;
        if (want?.oncePerPlace && spot && last?.place === spot && note.at - last.at < 12 * HOUR) return false;
      }
      // The limit counts each kind of notification on its own: a check-in does not hold back a scolding.
      const group = `${pk}|${groupOf(note.kind) ?? note.kind}`;
      const before = s.rungAt?.[group];
      if (want?.everyMinutes && before && note.at - before < want.everyMinutes * 60_000) return false;
      (s.rungAt ??= {})[group] = note.at;
      if (note.kind === 'checkin') (s.rung ??= {})[pk] = { at: note.at, place: spot, drink: note.drink };
      return true;
    });
    const tokens = ring.flatMap((pk) => s.tokens?.[pk] ?? []).flat();
    const call = () => push?.(tokens, polite(note)).catch(() => {});
    if (atOnce) return call();
    rings.push(call);
  };

  /** A reminder an hour before a plan, to your own devices; held by the forwarder until it is due. Best effort. */
  const remind = (s: State, key: string, on: boolean) => {
    const m = s.meetups?.[key];
    const tokens = s.myTokens ?? [];
    if (!m || !tokens.length) return;
    const deliverAt = m.startsAt - HOUR;
    if (on && deliverAt < Date.now() + 60_000) return;
    const note = { kind: 'reminder' as const, from: m.host, name: m.mine ? s.name : m.hostName, drink: m.title, place: m.place, at: m.startsAt, key, deliverAt, ...(!on && { cancel: true }) };
    push?.(tokens, polite(note))?.catch?.(() => {});
  };

  /** What this friend is told: your wishes for everybody plus what you switched off for them alone. */
  const wishesFor = (s: State, pk: string) => ({ t: 'notify' as const, ...(s.notify ?? wishes({})), off: [...new Set([...(s.notify?.off ?? []), ...(s.mutes?.[pk] ?? [])])] });
  const tellWishes = (sk: Uint8Array, s: State, targets = friendPubkeys(s)) => Promise.allSettled(targets.map((pk) => tell(sk, s, wishesFor(s, pk), [pk])));

  /** What a new friend gets right away: everything of yours that friends can still see. */
  async function introduce(sk: Uint8Array, s: State, to: string) {
    if (s.avatar) await tell(sk, s, { t: 'avatar', data: s.avatar, big: s.avatarBig }, [to]);
    if (s.badges?.length) await tell(sk, s, { t: 'badges', icons: s.badges }, [to]);
    if (s.unlocked?.length) await tell(sk, s, { t: 'unlocked', icons: s.unlocked }, [to]);
    if (s.log.length) await shareHistory(sk, s, [to]);
    if (s.mood && s.mood.until > Date.now()) await tell(sk, s, { t: 'mood', ...s.mood }, [to]);
    if (s.notify || s.mutes?.[to]) await tellWishes(sk, s, [to]);
    for (const token of s.myTokens ?? []) await tell(sk, s, { t: 'push', token }, [to]);
    await catchUp(sk, s, to);
  }

  /** What friends were told before this one was there: pictures, plans, answers and who is out right now. */
  async function catchUp(sk: Uint8Array, s: State, to: string) {
    const me = getPublicKey(sk);
    const pass = (body: Body, ttl?: number) => send(sk, s, to, body, ttl).catch(() => {});

    const pictures = Object.values(s.posts ?? {}).filter((p) => p.from === me && !p.test).map(({ id, picture, caption, at }) => ({ id, picture, caption, at }));
    for (let i = 0; i < pictures.length; i += POSTS_PER_MESSAGE) await pass({ t: 'posts', posts: pictures.slice(i, i + POSTS_PER_MESSAGE) }, POST_TTL);

    for (const [key, m] of Object.entries(s.meetups ?? {})) {
      if (m.startsAt <= Date.now() - 6 * HOUR) continue;
      const ttl = Math.max(3600, Math.ceil((m.startsAt + 6 * HOUR - Date.now()) / 1000));
      if (m.mine && !m.test) await pass({ t: 'meetup', id: m.id, title: m.title, place: m.place, position: m.position, startsAt: m.startsAt }, ttl);
      // Only of use to somebody who is a friend of the host too.
      const answer = !m.mine && m.rsvps[me];
      if (answer) await pass({ t: 'rsvp', id: key.split(':')[1], host: m.host, kind: answer.kind, name: s.name }, ttl);
    }

    if (await quiet?.()) return;
    for (const [key, c] of Object.entries(s.checkins)) {
      const left = Date.parse(c.expiresAt) - Date.now();
      if (left <= 0) continue;
      const [owner, id] = key.split(':');
      const ttl = Math.ceil(left / 1000);
      if (owner !== me) {
        const answer = c.responses.find((r) => r.userId === me);
        if (answer && answer.kind !== 'ask' && answer.kind !== 'declined') await pass({ t: 'response', id, kind: answer.kind, name: s.name, to: owner, ...emojiOf(answer) }, ttl);
        continue;
      }
      if (s.log.find((e) => e.key === key)?.test) continue;
      const createdAt = Date.parse(c.createdAt);
      await pass({ t: 'checkin', id, drink: c.drink, place: c.place, position: c.position, createdAt, hours: (Date.parse(c.expiresAt) - createdAt) / HOUR }, ttl);
      for (const r of c.responses) if (r.kind === 'coming') await pass({ t: 'decision', id, user: r.userId, name: r.name, ok: true }, ttl);
    }
  }

  /** The full code behind a short one. */
  async function lookUp(short: string) {
    const key = await mailbox(short);
    const events = await pool.querySync(readFrom, { kinds: [WRAP], '#p': [getPublicKey(key)] }, { maxWait: 4000 });
    for (const event of events) {
      const opened = unwrap(event, key);
      if (opened?.from === getPublicKey(key) && opened.message.t === 'invite') return text(opened.message.code, 200);
    }
    throw new Error(t('Diesen Code gibt es nicht oder er ist abgelaufen. Lass dir den aktuellen schicken.'));
  }

  /** What another of your devices did. */
  async function applyOwn(s: State, me: string, m: Message) {
    if (m.t === 'signout') {
      if ((s.since ?? 0) < m.at) s.signedOut = true;
      return;
    }
    if (m.t === 'sync') {
      const incoming = new Map((m.log ?? []).map((e) => [e.key, e]));
      const gone = new Set(m.removed ?? []);
      s.log = [...s.log.filter((e) => !gone.has(e.key) && !incoming.has(e.key)), ...incoming.values()];
      trim(s);
      // They have these already.
      s.synced ??= {};
      for (const e of incoming.values()) s.synced[e.key] = JSON.stringify(e);
      for (const key of gone) delete s.synced[key];
      if (m.phones) s.phones = m.phones;
      if (m.extras && m.at > (s.extrasAt ?? 0)) {
        await extras?.set(m.extras);
        s.extrasAt = m.at;
      }
    }
    if (m.t === 'checkin') {
      const id = `${me}:${m.id}`;
      s.checkins[id] ??= {
        id, userId: me, userName: s.name, drink: m.drink, place: m.place, position: m.position,
        createdAt: new Date(m.createdAt).toISOString(), expiresAt: new Date(m.createdAt + lifetime(m.hours)).toISOString(), responses: [],
      };
    }
    if (m.t === 'end') delete s.checkins[`${me}:${m.id}`];
    if (m.t === 'post') takePost(s, me, m);
    if (m.t === 'unpost') delete s.posts?.[`${me}:${text(m.id, 40)}`];
    if (m.t === 'avatar') {
      s.avatar = picture(m.data);
      s.avatarBig = s.avatar ? checkPicture(m.big) : undefined;
    }
    if (m.t === 'mood') s.mood = feeling(m);
    if (m.t === 'meetup') takeMeetup(s, me, s.name, m, true);
    if (m.t === 'meetupEnd') delete s.meetups?.[`${me}:${m.id}`];
    if (m.t === 'rsvp') takeRsvp(s, me, { ...m, name: s.name }, true);
    if (m.t === 'hosted') s.hosted = [...new Set([...(s.hosted ?? []), text(m.mark, 120)])].slice(-500);
    if (m.t === 'scold' && m.to) s.scoldsGiven = [...new Set([...(s.scoldsGiven ?? []), `${dayOf(m.at)}|${m.to}`])];
    if (m.t === 'notify') {
      s.notify = wishes(m);
      if (m.mutes && typeof m.mutes === 'object') s.mutes = Object.fromEntries(Object.entries(m.mutes).map(([id, off]) => [id, wishes({ off }).off ?? []]).filter(([, off]) => off.length));
    }
    if (m.t === 'gone') left(s, m.who, m.name, m.at);
    if (m.t === 'ungone') unleft(s, m.who);
    // Only what was there when it was tapped away: somebody may have left since.
    if (m.t === 'goneSeen') s.gone = Object.fromEntries(Object.entries(s.gone ?? {}).filter(([, g]) => g.at > m.at));
    if (m.t === 'scoldsSeen') s.scoldsSeen = Math.max(s.scoldsSeen ?? 0, Math.min(m.at, Date.now()));
    if (m.t === 'decision') decided(s, s.checkins[`${me}:${m.id}`], m.user, m.name, m.ok, m.at);
    if (m.t === 'response') {
      const c = s.checkins[`${m.to}:${m.id}`];
      if (c) c.responses = [...c.responses.filter((r) => r.userId !== me), ...(m.kind === 'none' ? [] : [{ userId: me, name: s.name, kind: m.kind, at: m.at, ...emojiOf(m) }])];
    }
  }

  async function apply(sk: Uint8Array, s: State, from: string, m: Message) {
    const me = getPublicKey(sk);
    if (m.t === 'backup') {
      if (from === me && m.at > s.backupAt) Object.assign(s, m.data, { backupAt: m.at });
      return;
    }
    if (from === me) return applyOwn(s, me, m);
    const contact = s.friends[from];

    if (m.t === 'request') {
      // The secret is part of the invite code; a new code locks out whoever only has the old one.
      if (m.secret !== s.secret) return;
      const name = clean(text(m.name, 40));
      if (!contact) {
        if (Object.values(s.friends).filter((f) => f.state === 'incoming').length >= MAX_INCOMING) return;
        s.friends[from] = { name, state: 'incoming' };
        // A code is good for one request, unless the owner wants to keep it.
        if (!s.keepCode) s.secret = random(10);
      } else if (contact.state !== 'incoming') {
        Object.assign(contact, { name, state: 'friend' });
        await send(sk, s, from, { t: 'accept', name: s.name });
        await introduce(sk, s, from);
      }
      return;
    }
    if (!contact) return;
    if (m.t === 'accept' && contact.state === 'outgoing') {
      Object.assign(contact, { name: clean(text(m.name, 40)), state: 'friend' });
      await introduce(sk, s, from);
    }
    if (m.t === 'remove') {
      delete s.friends[from];
      delete s.avatars[from];
      delete s.avatarsBig?.[from];
      for (const key of Object.keys(s.posts ?? {})) if (s.posts?.[key].from === from) delete s.posts[key];
      delete s.worn[from];
      delete s.unlockedBy?.[from];
      delete s.moods?.[from];
      delete s.notifyOf?.[from];
      delete s.histories[from];
      delete s.tokens?.[from];
      for (const key of Object.keys(s.checkins)) if (s.checkins[key].userId === from) delete s.checkins[key];
    }
    if (contact.state !== 'friend') return;
    if (m.t === 'avatar') {
      const data = picture(m.data);
      const big = data ? checkPicture(m.big) : undefined;
      if (data) s.avatars[from] = data;
      else delete s.avatars[from];
      if (big) (s.avatarsBig ??= {})[from] = big;
      else delete s.avatarsBig?.[from];
    }
    if (m.t === 'post') takePost(s, from, m);
    if (m.t === 'posts' && Array.isArray(m.posts)) for (const p of m.posts.slice(0, POSTS_PER_MESSAGE)) if (p) takePost(s, from, p);
    if (m.t === 'unpost') delete s.posts?.[`${from}:${text(m.id, 40)}`];
    if (m.t === 'push' && isToken(m.token)) {
      // One address per device of this friend.
      const others = [s.tokens?.[from] ?? []].flat().filter((known) => !sameDevice(known, m.token));
      (s.tokens ??= {})[from] = (m.off ? others : [...others, m.token]).slice(-MAX_DEVICES);
    }
    if (m.t === 'badges') s.worn[from] = icons(m.icons);
    if (m.t === 'mood') (s.moods ??= {})[from] = feeling(m);
    if (m.t === 'meetup') {
      const fresh = !s.meetups?.[`${from}:${text(m.id, 40)}`];
      const before = s.meetups?.[`${from}:${text(m.id, 40)}`];
      // A new time makes the old reminder wrong.
      if (before && before.startsAt !== Number(m.startsAt)) remind(s, `${from}:${text(m.id, 40)}`, false);
      takeMeetup(s, from, contact?.nickname || contact?.name || '', m);
      // Also an invitation not yet answered is worth a reminder; a "no" withdraws it.
      const now_ = s.meetups?.[`${from}:${text(m.id, 40)}`];
      if (now_ && (fresh || before?.startsAt !== now_.startsAt)) remind(s, `${from}:${text(m.id, 40)}`, true);
    }
    if (m.t === 'meetupEnd') {
      remind(s, `${from}:${m.id}`, false);
      delete s.meetups?.[`${from}:${m.id}`];
    }
    if (m.t === 'rsvp') takeRsvp(s, from, m);
    if (m.t === 'scold') (s.scoldedAt ??= {})[from] = Math.max(s.scoldedAt[from] ?? 0, Math.min(m.at, Date.now()));
    if (m.t === 'scold') s.scoldsGot = [...new Set([...(s.scoldsGot ?? []), `${dayOf(Math.min(m.at, Date.now()))}|${from}`])].slice(-500);
    if (m.t === 'notify') (s.notifyOf ??= {})[from] = wishes(m);
    if (m.t === 'zimmermann') {
      s.zimmermann = [...new Set([...(s.zimmermann ?? []), `${dayOf(Math.min(m.at, Date.now()))}|${from}`])].slice(-500);
      left(s, me, s.name, m.at, from);
    }
    if (m.t === 'gone' && text(m.who, 64) !== me) left(s, text(m.who, 64), clean(text(m.name, 40)) || t('Neuer Kontakt'), m.at, from);
    if (m.t === 'ungone') {
      const who = text(m.who, 64);
      // About you: it no longer counts for the badges either.
      if (who === me) s.zimmermann = s.zimmermann?.filter((mark) => mark !== `${dayOf(Math.min(Number(m.of) || 0, Date.now()))}|${from}`);
      unleft(s, who, from);
    }
    if (m.t === 'unlocked') (s.unlockedBy ??= {})[from] = every(m.icons);
    // Always the whole list, so that deleting and switching off reach the friend too.
    if (m.t === 'history' && Array.isArray(m.entries) && m.at >= (s.histories[from]?.at ?? 0)) {
      const name = clean(text(m.name, 40));
      if (name && name !== contact.name) {
        contact.name = name;
        for (const c of Object.values(s.checkins)) {
          if (c.userId === from) c.userName = name;
          for (const r of c.responses) if (r.userId === from) r.name = name;
        }
      }
      s.histories[from] = {
        at: m.at,
        beers: m.beers && { month: text(m.beers.month, 7), n: Math.min(Math.max(Math.floor(Number(m.beers.n)) || 0, 0), 9999) },
        entries: m.entries.slice(-50).map((e) => ({
          key: text(e?.key, 100), drink: text(e?.drink, 30), place: text(e?.place, 60) || undefined,
          position: place(e?.position), at: Number(e?.at) || 0, until: Number(e?.until) || undefined, mine: false, with: [],
        })),
      };
    }
    if (m.t === 'checkin') {
      const createdAt = Math.min(Number(m.createdAt) || 0, Date.now());
      const id = `${from}:${text(m.id, 20)}`;
      s.checkins[id] = {
        id, userId: from, userName: contact.name,
        drink: text(m.drink, 30), place: text(m.place, 60) || undefined,
        position: place(m.position),
        createdAt: new Date(createdAt).toISOString(), expiresAt: new Date(createdAt + lifetime(m.hours)).toISOString(),
        responses: [],
      };
    }
    if (m.t === 'end' && m.retract) s.log = s.log.filter((e) => e.key !== `${from}:${m.id}`);
    if (m.t === 'end') {
      const entry = s.log.find((e) => e.key === `${from}:${m.id}`);
      if (entry) entry.until = Math.min(entry.until ?? Date.now(), Math.max(m.at, entry.at));
      delete s.checkins[`${from}:${m.id}`];
    }
    // A friend answered somebody else's check-in that you can see too.
    if (m.t === 'response' && m.to && m.to !== me) {
      const c = s.checkins[`${m.to}:${text(m.id, 20)}`];
      if (c && m.kind === 'none') c.responses = c.responses.filter((r) => r.userId !== from);
      else if (c && (m.kind === 'coming' || m.kind === 'cheers'))
        c.responses = [...c.responses.filter((r) => r.userId !== from), { userId: from, name: contact.name, kind: m.kind, at: m.at, ...emojiOf(m) }];
      return;
    }
    if (m.t === 'decision') {
      const c = s.checkins[`${from}:${text(m.id, 20)}`];
      if (!c) return;
      decided(s, c, text(m.user, 64), clean(text(m.name, 40)) || t('Neuer Kontakt'), m.ok === true, m.at);
    }
    if (m.t === 'response') {
      const c = s.checkins[`${me}:${m.id}`];
      if (c && m.kind === 'ask') c.responses = [...c.responses.filter((r) => r.userId !== from), { userId: from, name: contact.name, kind: 'ask', at: m.at }];
      if (c && m.kind === 'none') c.responses = c.responses.filter((r) => r.userId !== from);
      if (c && (m.kind === 'coming' || m.kind === 'cheers'))
        c.responses = [...c.responses.filter((r) => r.userId !== from), { userId: from, name: contact.name, kind: m.kind, at: m.at, ...emojiOf(m) }];
    }
  }

  let syncedAt = 0;
  const synced = new Set<() => void>();
  let again = false;
  /** The look into the mailboxes that is under way; settles once its news is in. */
  let looking: Promise<void> | undefined;
  /** Whether the mailboxes have been looked into since the app was opened or came back. */
  let looked = false;
  /** How long each relay took to answer last time, in ms. */
  const speed = new Map<string, number>();
  /** Relays that did not answer the last time they were asked. */
  const down = new Map<string, { since: number; times: number }>();
  /** Relays that did, since the app was opened or came back. */
  const up = new Set<string>();
  /** Goes up when the app comes back: what was asked before no longer counts as looked. */
  let round = 0;
  let fullAt = 0;
  /** Whose turn it is for the next whole look. */
  let turn = Math.floor(Math.random() * readFrom.length);
  /** What each relay holds of your mailbox, as last listed in full. */
  const holds = new Map<string, { ids: Set<string>; at: number; whole: boolean }>();
  let askedAll = false;
  /** Old messages that were listed but not acted on; from now on they count as seen. */
  const skipped = new Set<string>();
  /** The copying that is under way. */
  let spreading: Promise<unknown> | undefined;
  /** Messages that need no copying: run out, or not for you. */
  const spent = new Set<string>();
  /** Too fresh when last seen to say that a relay lacks them. */
  const young = new Set<string>();
  /** Which relays in use lack a message that some relay has, and who has it. */
  function lacking() {
    const found = new Map<string, { from: string[]; to: string[] }>();
    for (const { ids } of holds.values())
      for (const id of ids) {
        if (found.has(id) || spent.has(id)) continue;
        const to = defaultRelays.filter((url) => holds.get(url)?.whole && !holds.get(url)!.ids.has(id) && !refused.has(`${url} ${id}`));
        if (to.length) found.set(id, { from: [...holds].filter(([, held]) => held.ids.has(id)).map(([url]) => url), to });
      }
    return found;
  }
  /** The messages themselves. A relay that hangs up or gives only some is asked again after a moment, or another that has them. */
  async function collect(wanted: [string, { from: string[] }][]) {
    const events = new Map<string, Event>();
    for (let tries = 0; tries < 3 && events.size < wanted.length; tries++) {
      if (tries) await new Promise((done) => setTimeout(done, 1000 * tries));
      const groups = new Map<string, string[]>();
      for (const [id, { from }] of wanted) if (!events.has(id)) groups.set(from[tries % from.length], [...(groups.get(from[tries % from.length]) ?? []), id]);
      await Promise.all([...groups].map(async ([url, ids]) => {
        for (const event of await pool.querySync([url], { ids, limit: ids.length }, { maxWait: 8000 })) events.set(event.id, event);
      }));
    }
    return events;
  }
  /**
   * Copies between the relays what one has and another lacks, so that nothing hangs on a single one.
   * The messages are sealed and signed, so they are passed on as they are. True when there is more to copy.
   * `tired`: relays that gave out. `tried`: how often each message was, so that one that will not go does not hold up the others.
   */
  async function spreadSome(me: string, mine: number, tired: Set<string>, tried: Map<string, number>): Promise<boolean> {
    const open = () => [...lacking()].map(([id, { from, to }]) => [id, { from, to: to.filter((url) => !tired.has(url)) }] as const).filter(([id, { to }]) => to.length && (tried.get(id) ?? 0) < 2);
    const some = open().sort(([a], [b]) => (tried.get(a) ?? 0) - (tried.get(b) ?? 0)).slice(0, SPREAD);
    for (let i = 0; i < some.length && mine === round; i += 50) {
      const part = some.slice(i, i + 50);
      const events = await collect(part.map(([id, { from }]) => [id, { from }]));
      const queues = new Map<string, Event[]>();
      for (const [id, { to }] of part) {
        tried.set(id, (tried.get(id) ?? 0) + 1);
        const event = events.get(id);
        if (!event) continue;
        const expires = Number(event.tags.find((tag) => tag[0] === 'expiration')?.[1]);
        if (event.kind !== WRAP || !event.tags.some((tag) => tag[0] === 'p' && tag[1] === me) || (expires && expires < now() + 60)) {
          spent.add(id);
          continue;
        }
        for (const url of to) {
          // Newer than the list: it may well be there by now.
          if (event.created_at > holds.get(url)!.at - 60) young.add(id);
          else if (event.created_at <= (tooOld.get(url) ?? 0)) refused.add(`${url} ${id}`);
          else queues.set(url, [...(queues.get(url) ?? []), event]);
        }
      }
      // Each relay at its own pace, a few at a time, so that it does not take it for a flood.
      await Promise.all([...queues].map(async ([url, queue]) => {
        let strikes = 0;
        let rest = 0;
        const work = async () => {
          for (let event = queue.shift(); event && mine === round; event = queue.shift()) {
            if (rest > Date.now()) await new Promise((done) => setTimeout(done, rest - Date.now()));
            // Signed out or another account: this is no longer ours to do.
            if (mine !== round || tired.has(url)) return;
            if (event.created_at <= (tooOld.get(url) ?? 0)) {
              refused.add(`${url} ${event.id}`);
              continue;
            }
            const start = Date.now();
            if (await hand(url, event)) {
              holds.get(url)?.ids.add(event.id);
              strikes = 0;
            } else if (!refused.has(`${url} ${event.id}`)) {
              // It hung up or kept silent: a pause, and on with a new connection. What was under way together counts once.
              queue.push(event);
              if (start < rest) continue;
              if (++strikes >= STRIKES) tired.add(url);
              rest = Date.now() + 1000 * strikes;
            }
          }
        };
        await Promise.all([work(), work(), work()]);
      }));
    }
    return open().length > 0;
  }
  /** In portions, until nothing is left that would go. One after the other: whoever asks meanwhile waits and then looks again. */
  async function spread(me: string, mine: number) {
    while (spreading) await spreading;
    const go = (async () => {
      const [tired, tried] = [new Set<string>(), new Map<string, number>()];
      while (mine === round && (await spreadSome(me, mine, tired, tried)));
      if (mine === round) await settle(mine);
    })();
    spreading = go.catch(() => {});
    try {
      await go;
    } finally {
      spreading = undefined;
    }
  }
  /** What of a relay no longer in use too few of the others have. */
  const leftOn = (url: string) =>
    [...(holds.get(url)?.ids ?? [])].filter((id) => {
      if (spent.has(id)) return false;
      const have = defaultRelays.filter((other) => holds.get(other)?.ids.has(id)).length;
      const no = defaultRelays.filter((other) => refused.has(`${other} ${id}`)).length;
      return !have || (have < COPIES && have + no < defaultRelays.length);
    });
  /** Notes whether everything is everywhere now, and which relays no longer in use have nothing left to give. */
  const settle = (mine: number) =>
    queued(async () => {
      const s = await load();
      if (mine !== round) return;
      const before = JSON.stringify([s.spreadOver, s.readOut]);
      if (readFrom.every((url) => holds.has(url)) && [...lacking().keys()].every((id) => young.has(id))) s.spreadOver = readFrom.join();
      const out = Object.fromEntries(Object.entries(s.readOut ?? {}).filter(([url]) => oldRelays.includes(url)));
      for (const url of oldRelays) {
        if (!holds.get(url)?.whole) continue;
        const left = leftOn(url);
        if (!left.length) out[url] ??= Date.now();
        else if (left.some((id) => !young.has(id))) delete out[url];
      }
      s.readOut = out;
      if (JSON.stringify([s.spreadOver, s.readOut]) !== before) await save(s);
    });

  function refresh(sk: Uint8Array): Promise<void> {
    if (looking) {
      again = true;
      return looking;
    }
    const mine = round;
    const me = getPublicKey(sk);
    /** Fetched outside the queue: whatever you do meanwhile does not wait for the mailboxes. */
    const look = async (full: boolean) => {
      const s = await load();
      const since = full ? undefined : s.mailAt;
      const at = now();
      readFrom = stillRead(s);
      for (const url of oldRelays) if (!readFrom.includes(url)) holds.delete(url);
      // Once after the relays changed all of them are asked, to bring the new ones what they lack.
      const everyone = full && !askedAll && (s.spreadOver !== readFrom.join() || readFrom.some((url) => oldRelays.includes(url) && !s.readOut?.[url])) && Date.now() - (s.spreadTried ?? 0) > 4 * HOUR;
      if (everyone || !(full || since)) askedAll = true;
      const { events, answered, all } = await fetchMail(me, new Set(s.postsRead ? s.seen : []), since, full, everyone, !s.seen.length);
      if (!since) all.then(() => spread(me, mine)).catch(console.warn);
      await queued(async () => {
        // Signed out or switched in the meantime: nothing to fetch for.
        if ((await keyStore.get()) !== toHex(sk)) return;
        await sync(sk, [...events, ...take()], answered ? at : undefined);
        if (everyone) {
          // One that is gone for good must not make every start a long one.
          const after = await load();
          after.spreadTried = Date.now();
          await save(after);
        }
        if (!since && answered) fullAt = Date.now();
      });
      if (mine === round) looked = true;
      synced.forEach((l) => l());
    };
    looking = look(false).catch(console.warn).then(() => void (looking = undefined));
    const first = looking;
    first
      .then(pump)
      // The rest of the mailbox, once the news is on the screen.
      .then(() => (Date.now() - fullAt >= FULL_EVERY && !looking ? (looking = look(true).catch(console.warn).then(() => void (looking = undefined))) : undefined))
      .catch(console.warn)
      .finally(() => {
        listen().catch(console.warn);
        // News arrived while the answer was on its way.
        if (again) {
          again = false;
          refresh(sk);
        } else deliver(sk);
      });
    return first;
  }

  // Relays tell at once when something new arrives, so nobody waits for the next look.
  const live = new Map<string, { close: () => void }>();
  const arrived = new Map<string, Event>();
  let soon: ReturnType<typeof setTimeout> | undefined;
  const take = () => {
    const events = [...arrived.values()];
    arrived.clear();
    return events;
  };
  let liveFor = '';
  /** What arrived by itself is there already: no need to ask for it again. */
  function deliver(sk: Uint8Array) {
    clearTimeout(soon);
    // During a look it is taken along at the end, so that everything stays in order.
    if (!arrived.size || looking) return;
    soon = setTimeout(() => {
      if (looking) return;
      if (!syncedAt) return void refresh(sk);
      queued(async () => {
        if ((await keyStore.get()) !== toHex(sk)) return;
        await sync(sk, take());
        synced.forEach((l) => l());
      }).then(pump).catch(console.warn);
    }, 200);
  }
  /** Also called after every look, because a relay that hung up tells nothing any more. */
  async function listen() {
    const sk = await secretKey();
    if (!sk || !reuseMs || !synced.size) return;
    const me = getPublicKey(sk);
    if (liveFor !== me) hangUp();
    liveFor = me;
    for (const url of readFrom) {
      if (live.has(url)) continue;
      let sub: { close: () => void } | undefined;
      let ended = false;
      const entry = { close: () => { ended = true; sub?.close(); } };
      const over = () => { if (live.get(url) === entry) live.delete(url); };
      live.set(url, entry);
      pool.ensureRelay(url, { connectionTimeout: 4000 }).then((relay) => {
        if (ended) return;
        sub = relay.subscribe([{ kinds: [WRAP], '#p': [me], limit: 0 }], {
          alreadyHaveEvent: (id) => arrived.has(id),
          onevent: (event) => {
            arrived.set(event.id, event);
            deliver(sk);
          },
          onclose: over,
        });
      }).catch(over);
    }
  }
  const hangUp = () => {
    const open = [...live.values()];
    live.clear();
    open.forEach((sub) => sub.close());
  };

  /**
   * The stored mail that is not in `have`: known messages are neither checked nor read again.
   * With `since` only what is newer. Takes what the first relay has and what others add shortly after.
   * `again`: the whole mailbox is large, so two relays do for one more look, others the next time.
   */
  async function fetchMail(me: string, have = new Set<string>(), since?: number, again = false, everyone = false, first = false): Promise<{ events: Event[]; answered: boolean; all: Promise<unknown> }> {
    const filter = { kinds: [WRAP], '#p': [me], limit: 500, ...(since && { since: since - OVERLAP }) };
    if (!reuseMs) return { events: await pool.querySync(readFrom, filter, { maxWait: 4000 }), answered: true, all: Promise.resolve() };
    const mine = round;
    let all: Promise<unknown> = Promise.resolve();
    const found = new Map<string, Event>();
    let answered = false;
    const asked = again && !everyone ? [...new Set([0, 1].map(() => readFrom[turn++ % readFrom.length]))] : readFrom;
    await new Promise<void>((done) => {
      let open = asked.length;
      let grace: ReturnType<typeof setTimeout> | undefined;
      const ask = async (url: string) => {
        const relay = await pool.ensureRelay(url, { connectionTimeout: 4000 });
        const ids = new Set<string>();
        const at = now();
        const asked = Date.now();
        let until: number | undefined;
        let whole = false;
        // A relay hands out 500 at most, the newest first. For the whole mailbox the older ones are asked for in turn.
        for (let page = 0; page < PAGES && !whole; page++) {
          let ok = false;
          let count = 0;
          let news = 0;
          let oldest = until ?? Infinity;
          // On a device already in use, what is older than the first page is listed but not acted on:
          // a "friend removed" from long ago must not undo what came after it.
          const listOnly = page > 0 && !first;
          await new Promise<void>((end) => {
            const silent = setTimeout(() => sub.close(), 4000);
            const sub = relay.subscribe([{ ...filter, ...(until && { until }) }], {
              alreadyHaveEvent: (id) => {
                count++;
                if (!ids.has(id)) news++;
                ids.add(id);
                if (listOnly && !have.has(id) && !found.has(id)) skipped.add(id);
                // Now and then one is read all the same, to know how far back this page goes.
                return (listOnly || have.has(id) || found.has(id)) && (!!since || count % 20 > 0);
              },
              onevent: (event) => {
                oldest = Math.min(oldest, event.created_at);
                if (!listOnly && !have.has(event.id)) found.set(event.id, event);
              },
              oneose: () => {
                ok = true;
                sub.close();
              },
              onclose: () => {
                clearTimeout(silent);
                end();
              },
              // Longer than `silent`: running out of time is not an answer.
              eoseTimeout: 10_000,
            });
          });
          if (!ok) throw new Error('no answer');
          if (!page) speed.set(url, Date.now() - asked);
          whole = !!since || count < 100 || !news || oldest === until;
          until = oldest;
        }
        answered = true;
        if (!since && mine === round) holds.set(url, { ids, at, whole });
        // The very first look needs everything there is: one relay alone may have lost or refused some.
        if (since || (again && ids.size)) grace ??= setTimeout(done, since ? 250 : 500);
      };
      all = Promise.all(asked.map((url) =>
        ask(url).then(() => { down.delete(url); up.add(url); }, () => {
          up.delete(url);
          // Counted from the first failure on; the interval between looks makes several of them.
          const before = down.get(url);
          down.set(url, { since: before?.since ?? Date.now(), times: (before?.times ?? 0) + 1 });
        }).then(() => {
          if (--open) return;
          clearTimeout(grace);
          done();
        })));
    });
    return { events: [...found.values()], answered, all };
  }

  /** `at`: when the mailboxes were asked for all this, if one answered. */
  async function sync(sk: Uint8Array, fetched?: Event[], at?: number) {
    const me = getPublicKey(sk);
    if (!fetched) {
      const stored = await load();
      at = now();
      const mail = await fetchMail(me, new Set(stored.postsRead ? stored.seen : []), undefined, false, false, !stored.seen.length);
      fetched = mail.events;
      if (!mail.answered) at = undefined;
    }
    const events = fetched;
    const s = await load();
    if (at) s.mailAt = at;
    const keys = new Map<string, Uint8Array>();
    const seen = new Set(s.seen);
    // Older than everything else, so they are the first to be forgotten.
    const old = [...skipped].filter((id) => !seen.has(id));
    skipped.clear();
    for (const id of old) seen.add(id);
    s.seen = [...old, ...s.seen];
    const fresh = events
      .filter((e) => !seen.has(e.id))
      .map((e) => ({ id: e.id, opened: unwrap(e, sk, keys) }))
      // Backups first (they bring the friend list), then in the order of sending.
      .sort((a, b) =>
        Number(b.opened?.message.t === 'backup') - Number(a.opened?.message.t === 'backup') ||
        (a.opened?.message.at ?? 0) - (b.opened?.message.at ?? 0) ||
        Number(b.opened?.message.t === 'accept') - Number(a.opened?.message.t === 'accept'));
    let contactsChanged = false;
    const code = s.secret;
    // Versions before the feed read pictures as nothing and marked them read; once, they are read again.
    if (!s.postsRead) {
      const again = events
        .filter((e) => seen.has(e.id))
        .map((e) => unwrap(e, sk))
        .filter((o) => o?.message.t === 'post' || o?.message.t === 'unpost')
        .sort((a, b) => a!.message.at - b!.message.at);
      for (const o of again) await apply(sk, s, o!.from, o!.message);
      s.postsRead = true;
    }
    for (const { id, opened } of fresh) {
      if (opened && !(opened.message.t in KNOWN)) continue;
      if (opened) {
        await apply(sk, s, opened.from, opened.message);
        contactsChanged ||= ['request', 'accept', 'remove'].includes(opened.message.t);
      }
      s.seen.push(id);
    }
    s.seen = s.seen.slice(-SEEN);
    for (const [key, m] of Object.entries(s.meetups ?? {})) if (m.startsAt < Date.now() - 6 * HOUR) delete s.meetups![key];
    for (const [key, c] of Object.entries(s.checkins)) if (Date.parse(c.expiresAt) <= Date.now()) delete s.checkins[key];
    if (contactsChanged) await backUp(sk, s);
    // A missed refresh is made up for next time.
    else if (s.name && Date.now() - s.backupAt > BACKUP_EVERY) await backUp(sk, s).catch(() => {});
    if (s.name && Date.now() - (s.snapshotAt ?? 0) > BACKUP_EVERY) await snapshot(sk, s).catch(() => {});
    if (s.signedOut) {
      // Another of your devices signed this one out.
      await keyStore.set('');
      await data.set('');
      await publishProfile();
      return empty();
    }
    countJoined(s, me);
    linkTogether(s.log, s.histories);
    await syncLog(sk, s).catch(() => {});
    await save(s);
    syncedAt = Date.now();
    if (s.secret !== code) await publishProfile();
    return s;
  }

  /**
   * Changes and persists. In the app it works on what is stored, once that has been brought up to date
   * after starting; the mailboxes are written to and read behind its back. With `direct` everything has
   * been fetched and sent when it returns.
   */
  const act = async (fn: (sk: Uint8Array, s: State) => Promise<void> | void, direct = false) => {
    if (reuseMs && !direct && !syncedAt) {
      // Waited for here and not in the queue: the screens show what is stored in the meantime.
      const sk = await secretKey();
      if (sk) await refresh(sk);
    }
    await queued(async () => {
      const sk = await secretKey();
      if (!sk) throw new Error(t('Nicht angemeldet'));
      const s = !direct && reuseMs && syncedAt ? await load() : await sync(sk);
      atOnce = direct || !reuseMs;
      try {
        await fn(sk, s);
        await syncLog(sk, s).catch(() => {});
      } finally {
        atOnce = !reuseMs;
      }
      await save(s);
    });
    if (!reuseMs) return;
    pump().catch(console.warn);
    const sk = await secretKey();
    if (sk && Date.now() - syncedAt >= reuseMs) refresh(sk);
  };
  // Signed out there is simply nothing to see: a screen may still be refreshing at that moment.
  const read = <T>(fn: (s: State) => T) =>
    queued(async () => {
      const sk = await secretKey();
      if (!sk) return fn(empty());
      if (!reuseMs) return fn(await sync(sk));
      if (Date.now() - syncedAt >= reuseMs) refresh(sk);
      return fn(await load());
    });

  const friendPubkeys = (s: State) => Object.keys(s.friends).filter((pk) => s.friends[pk].state === 'friend');
  const forget = () =>
    queued(async () => {
      await keyStore.set('');
      await data.set('');
      await publishProfile();
    });

  return {
    onSynced(cb) {
      synced.add(cb);
      listen().catch(console.warn);
      return () => {
        synced.delete(cb);
        if (!synced.size) hangUp();
      };
    },
    looked: () => looked || !reuseMs,
    relays: () =>
      defaultRelays.map((url) => {
        const failing = down.get(url);
        return { name: url.replace(/^wss?:\/\//, ''), downFor: failing && failing.times > 1 ? Date.now() - failing.since : 0, answers: up.has(url) };
      }),
    async myPictures() {
      const s = await load();
      return [...Object.values(s.posts ?? {}).filter((p) => !(p.from in s.friends)).sort((a, b) => b.at - a.at).map((p) => p.picture), ...(s.avatarBig ? [s.avatarBig] : [])];
    },
    async relayReport() {
      const all = new Set([...holds.values()].flatMap(({ ids }) => [...ids]));
      const listed = defaultRelays.flatMap((url) => holds.get(url) ?? []).filter(({ whole }) => whole);
      const { readOut } = await load();
      return {
        messages: all.size,
        single: listed.length < 2 ? 0 : [...all].filter((id) => !spent.has(id) && listed.filter(({ ids }) => ids.has(id)).length < 2).length,
        waiting: (await load()).outbox?.length ?? 0,
        dropped: oldRelays.filter((url) => !readFrom.includes(url)).map(shortName),
        relays: readFrom.map((url) => {
          const list = holds.get(url);
          const no = [...refused].filter((r) => r.startsWith(`${url} `)).map((r) => r.slice(url.length + 1));
          return {
            name: shortName(url),
            readOnly: !defaultRelays.includes(url),
            connected: !!live.get(url) && !down.has(url),
            ms: speed.get(url),
            downSince: down.get(url)?.since,
            held: list?.ids.size,
            missing: list && [...all].filter((id) => !list.ids.has(id) && !spent.has(id) && !no.includes(id)).length,
            listedAt: list && list.at * 1000,
            refused: no.length,
            reason: reasons.get(url),
            left: !defaultRelays.includes(url) && list?.whole ? leftOn(url).length : undefined,
            until: !defaultRelays.includes(url) && readOut?.[url] ? readOut[url] + READ_OUT : undefined,
          };
        }),
      };
    },
    async checkRelays() {
      const sk = await secretKey();
      if (!sk) return;
      const me = getPublicKey(sk);
      // Looking at something else for a moment starts all connections anew, so it begins again.
      for (let tries = 0; tries < 3; tries++) {
        const mine = round;
        const { all } = await fetchMail(me, new Set((await load()).seen), undefined, true, true);
        await all;
        await spread(me, mine);
        if (mine === round || !(await secretKey())) break;
      }
      // What was new among it is shown the usual way.
      await refresh(sk);
    },
    dropRelay: (name) =>
      queued(async () => {
        const url = oldRelays.find((u) => shortName(u) === name);
        const s = await load();
        if (!url || !s.readOut?.[url] || leftOn(url).length) return false;
        s.readOut[url] = Date.now() - READ_OUT;
        await save(s);
        readFrom = stillRead(s);
        holds.delete(url);
        live.get(url)?.close();
        live.delete(url);
        return true;
      }),
    readRelay: (name) =>
      queued(async () => {
        const url = oldRelays.find((u) => shortName(u) === name);
        const s = await load();
        if (!url || readFrom.includes(url)) return;
        delete s.readOut?.[url];
        await save(s);
        readFrom = stillRead(s);
      }),
    async resume() {
      round++;
      looked = false;
      down.clear();
      up.clear();
      fullAt = 0;
      holds.clear();
      young.clear();
      skipped.clear();
      askedAll = false;
      // While the app was away its connections died without anybody noticing.
      hangUp();
      pool.close(readFrom);
      synced.forEach((l) => l());
      const sk = await secretKey();
      if (sk) await refresh(sk);
    },
    watchSession(cb) {
      listeners.add(cb);
      publishProfile().catch(() => cb(null));
      return () => void listeners.delete(cb);
    },
    createAccount: () =>
      queued(async () => {
        await data.set('');
        await keyStore.set(toHex(generateSecretKey()));
        // A new key has no mail to wait for.
        syncedAt = Date.now();
        looked = true;
        await publishProfile();
      }),
    restoreAccount: (key, keepData) =>
      queued(async () => {
        let sk: Uint8Array;
        try {
          const decoded = nip19.decode(key.trim());
          if (decoded.type !== 'nsec') throw new Error();
          sk = decoded.data;
        } catch {
          throw new Error(t('Das ist kein gültiger Sicherungsschlüssel (er beginnt mit „nsec1“).'));
        }
        // After a system backup was restored, the state on the device belongs to this key.
        if (!keepData) await data.set('');
        await keyStore.set(toHex(sk));
        await sync(sk);
        looked = true;
        await publishProfile();
      }),
    async backupKey() {
      const sk = await secretKey();
      return sk ? nip19.nsecEncode(sk) : null;
    },
    async signOut() {
      // Friends stop ringing this device; offline that has to wait for the service to drop it.
      await act(async (sk, s) => {
        const token = s.myToken;
        if (!token) return;
        s.myTokens = s.myTokens?.filter((known) => known !== token);
        await tell(sk, s, { t: 'push', token, off: true });
        await backUp(sk, s);
      }, true).catch(() => {});
      await forget();
    },
    signOutOthers: () =>
      act(async (sk, s) => {
        // Their push messages stop first, then they are told to sign out when they next look.
        const own = s.myToken;
        for (const token of (s.myTokens ?? []).filter((known) => !own || !sameDevice(known, own))) await tell(sk, s, { t: 'push', token, off: true });
        s.myTokens = own ? s.myTokens?.filter((known) => sameDevice(known, own)) : [];
        await backUp(sk, s);
        await toMyDevices(sk, s, { t: 'signout' }, 30 * 24 * 3600);
      }, true),
    linkDevice: (code, pin) =>
      act(async (sk, s) => {
        let to: string;
        try {
          const decoded = nip19.decode(code.trim().slice(LINK.length));
          if (!code.trim().startsWith(LINK) || decoded.type !== 'npub') throw new Error();
          to = decoded.data;
        } catch {
          throw new Error(t('Das ist kein Anmelde-Code.'));
        }
        await snapshot(sk, s);
        await backUp(sk, s);
        await send(sk, s, to, { t: 'link', key: nip19.nsecEncode(sk), pin }, 300);
      }, true),
    syncSettings: () =>
      act(async (sk, s) => {
        const own = await extras?.get();
        if (!own) return;
        s.extrasAt = Date.now();
        await toMyDevices(sk, s, { t: 'sync', extras: own });
      }),
    async deleteAccount() {
      await act(async (sk, s) => {
        for (const pk of friendPubkeys(s)) await send(sk, s, pk, { t: 'remove' });
      }, true);
      await forget();
    },
    async saveProfile(name) {
      if (isRude(name)) throw new Error(rude());
      await act(async (sk, s) => {
        s.name = name.trim().slice(0, 40);
        s.ageOk = true;
        await backUp(sk, s);
        await shareHistory(sk, s);
      });
      await publishProfile();
    },
    async renewCode() {
      await act(async (sk, s) => {
        s.secret = random(10);
        await backUp(sk, s);
      });
      await publishProfile();
    },
    async setKeepCode(keep) {
      await act(async (sk, s) => {
        s.keepCode = keep;
        await backUp(sk, s);
      });
      await publishProfile();
    },
    friends: () =>
      read((s) =>
        Object.entries(s.friends).map(([id, f]): Friend => ({
          id, name: f.nickname || f.name || t('Neuer Kontakt'), ownName: f.nickname ? f.name : undefined, state: f.state,
          phone: s.phones[id], avatar: s.avatars[id], avatarBig: s.avatarsBig?.[id], badges: s.worn[id], unlocked: s.unlockedBy?.[id], beers: beersOf(s.histories[id]),
        }))),
    // Never sent to the friend: it only ends up in the encrypted backup addressed to yourself.
    setNickname: (id, nickname) =>
      act(async (sk, s) => {
        if (isRude(nickname)) throw new Error(rude());
        if (!s.friends[id]) return;
        s.friends[id].nickname = nickname.trim().slice(0, 40) || undefined;
        await backUp(sk, s);
      }),
    // Somebody else's phone number: only ever sent to your own devices.
    setPhone: (id, phone) =>
      act(async (sk, s) => {
        const number = whatsappNumber(phone);
        if (phone.trim() && !number) throw new Error(t('Das sieht nicht nach einer Handynummer aus.'));
        if (!phone.trim()) delete s.phones[id];
        else if (number && s.friends[id]) s.phones[id] = number;
        await toMyDevices(sk, s, { t: 'sync', phones: s.phones });
      }),
    shareCode: () =>
      queued(async () => {
        const sk = await secretKey();
        if (!sk) throw new Error(t('Nicht angemeldet'));
        const full = codeOf(sk, await load());
        const short = await shortCode(full);
        const key = await mailbox(short);
        await Promise.any(pool.publish(defaultRelays, wrap({ t: 'invite', code: full, at: Date.now() }, key, getPublicKey(key), INVITE_TTL))).catch(() => {
          throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
        });
        return `${short.slice(0, 4)}-${short.slice(4)}`;
      }),
    requestFriend: (input) =>
      act(async (sk, s) => {
        const short = input.includes('npub1') ? undefined : findShortCode(input);
        const code = short ? await lookUp(short) : input;
        const [npub, secret] = code.trim().replace(/^[\s\S]*\/add\//, '').split('.');
        let to: string;
        try {
          const decoded = nip19.decode(npub);
          if (decoded.type !== 'npub' || !secret) throw new Error();
          to = decoded.data;
        } catch {
          throw new Error(t('Code unbekannt'));
        }
        if (to === getPublicKey(sk)) throw new Error(t('Das ist dein eigener Code.'));
        if (s.friends[to]?.state === 'friend') return;
        await send(sk, s, to, { t: 'request', name: s.name, secret });
        s.friends[to] = { name: '', state: 'outgoing' };
        await backUp(sk, s);
      }),
    acceptFriend: (id) =>
      act(async (sk, s) => {
        if (s.friends[id]?.state !== 'incoming') return;
        await send(sk, s, id, { t: 'accept', name: s.name });
        s.friends[id].state = 'friend';
        await backUp(sk, s);
        await introduce(sk, s, id);
      }),
    removeFriend: (id) => act((sk, s) => drop(sk, s, id)),
    history: () => read((s) => s.log),
    addEntry: (entry) =>
      act(async (sk, s) => {
        s.log.push({ ...entry, key: `manual:${random(12)}`, mine: true, ...((await quiet?.()) && { test: true }) });
        trim(s);
        return shareHistory(sk, s);
      }),
    editEntry: (key, entry) =>
      act(async (sk, s) => {
        const found = s.log.find((e) => e.key === key);
        if (!found) throw new Error(t('Diesen Eintrag gibt es nicht mehr.'));
        Object.assign(found, { drink: text(entry.drink, 30), at: entry.at, until: entry.until, place: entry.place, position: entry.position });
        trim(s);
        await shareHistory(sk, s);
      }),
    deleteEntry: (key) =>
      act(async (sk, s) => {
        s.log = s.log.filter((e) => e.key !== key);
        await shareHistory(sk, s);
      }),
    friendHistory: (id) => read((s) => [...(s.histories[id]?.entries ?? [])].sort((a, b) => b.at - a.at)),
    async setShareHistory(share) {
      await act(async (sk, s) => {
        s.hideHistory = !share;
        await backUp(sk, s);
        await shareHistory(sk, s);
      });
      await publishProfile();
    },
    async setUnlocked(chosen) {
      await act(async (sk, s) => {
        const next = every(chosen).sort();
        if (JSON.stringify(next) === JSON.stringify([...(s.unlocked ?? [])].sort())) return;
        s.unlocked = next;
        await tell(sk, s, { t: 'unlocked', icons: next });
      });
    },
    async setBadges(chosen) {
      await act(async (sk, s) => {
        s.badges = icons(chosen);
        await backUp(sk, s);
        await tell(sk, s, { t: 'badges', icons: s.badges });
      });
      await publishProfile();
    },
    async setAvatar(data, big) {
      if (data && !picture(data)) throw new Error(t('Das Bild ist zu groß.'));
      await act(async (sk, s) => {
        s.avatar = data ?? undefined;
        s.avatarBig = data ? checkPicture(big) : undefined;
        await backUp(sk, s);
        await tell(sk, s, { t: 'avatar', data, big: s.avatarBig });
      });
      await publishProfile();
    },
    feed: () =>
      read((s): Post[] =>
        // Only friends' posts are ever taken in, and theirs go when they do: whatever else there is, is yours.
        Object.entries(s.posts ?? {})
          .filter(([, p]) => !(p.from in s.friends) || s.friends[p.from].state === 'friend')
          .map(([key, p]) => {
            const mine = !(p.from in s.friends);
            const friend = s.friends[p.from];
            return { key, id: p.id, userId: p.from, mine, name: mine ? s.name : friend?.nickname || friend?.name || '', avatar: mine ? s.avatar : s.avatars[p.from], picture: p.picture, caption: p.caption, at: p.at };
          })
          .sort((a, b) => b.at - a.at)),
    post: (picture, caption) =>
      act(async (sk, s) => {
        const checked = checkPicture(picture);
        if (!checked) throw new Error(t('Das Bild konnte nicht hochgeladen werden.'));
        const me = getPublicKey(sk);
        const body = { t: 'post' as const, id: random(12), picture: checked, caption: clean(text(caption, 300)).trim() || undefined };
        const testing = !!(await quiet?.());
        const audience = testing ? [] : friendPubkeys(s);
        // A month on the relays: time enough for a friend who is away to collect it.
        await Promise.allSettled(audience.map((pk) => send(sk, s, pk, body, POST_TTL)));
        await toMyDevices(sk, s, body, POST_TTL).catch(() => {});
        takePost(s, me, { ...body, at: Date.now() });
        const kept = s.posts?.[`${me}:${body.id}`];
        if (testing && kept) kept.test = true;
        await wake(s, audience, { kind: 'post', from: me, name: s.name, drink: body.caption ?? '', at: Date.now() });
      }),
    deletePost: (key) =>
      act(async (sk, s) => {
        const me = getPublicKey(sk);
        const post = s.posts?.[key];
        if (!post || post.from !== me) throw new Error(t('Nur wer es gepostet hat, kann es löschen.'));
        await tell(sk, s, { t: 'unpost', id: post.id }, [...friendPubkeys(s), me]);
        delete s.posts?.[key];
      }),
    activeCheckins: () =>
      read((s) => {
        const nick = (id: string, name: string) => s.friends[id]?.nickname || name;
        return Object.values(s.checkins)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((c) => ({
            ...c,
            mine: !(c.userId in s.friends),
            userName: nick(c.userId, c.userName),
            avatar: c.userId in s.friends ? s.avatars[c.userId] : s.avatar,
            avatarBig: c.userId in s.friends ? s.avatarsBig?.[c.userId] : s.avatarBig,
            badges: c.userId in s.friends ? s.worn[c.userId] : s.badges,
            responses: c.responses.map((r) => ({ ...r, name: nick(r.userId, r.name) })),
          }));
      }),
    checkIn: ({ drink, place, position, hours }) =>
      act(async (sk, s) => {
        const me = getPublicKey(sk);
        const id = random(12);
        const createdAt = Date.now();
        const length = lifetime(hours);
        const testing = !!(await quiet?.());
        const audience = testing ? [] : friendPubkeys(s);
        const results = await Promise.allSettled(
          audience.map((pk) => send(sk, s, pk, { t: 'checkin', id, drink, place, position, createdAt, hours }, length / 1000)),
        );
        if (results.length && results.every((r) => r.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason;
        await toMyDevices(sk, s, { t: 'checkin', id, drink, place, position, createdAt, hours }, length / 1000).catch(() => {});
        s.log.push({ key: `${me}:${id}`, mine: true, drink, place, position, at: createdAt, until: createdAt + length, with: [], ...(testing && { test: true }) });
        trim(s);
        s.checkins[`${me}:${id}`] = {
          id: `${me}:${id}`, userId: me, userName: s.name, drink, place, position,
          createdAt: new Date(createdAt).toISOString(), expiresAt: new Date(createdAt + length).toISOString(), responses: [],
        };
        countJoined(s, me);
        await shareHistory(sk, s);
        await wake(s, audience, { kind: 'checkin', from: me, name: s.name, drink, place, spot: !!position, at: createdAt },
          place ?? (position ? `${position.lat.toFixed(3)},${position.lng.toFixed(3)}` : ''));
      }),
    endCheckin: (key) =>
      act(async (sk, s) => {
        const id = key.split(':')[1];
        await tell(sk, s, { t: 'end', id }, [...friendPubkeys(s), getPublicKey(sk)]);
        delete s.checkins[key];
        const entry = s.log.find((e) => e.key === key);
        if (entry) entry.until = Date.now();
        await shareHistory(sk, s);
      }),
    retractCheckin: (key) =>
      act(async (sk, s) => {
        const me = getPublicKey(sk);
        const id = key.split(':')[1];
        const c = s.checkins[key];
        await tell(sk, s, { t: 'end', id, retract: true }, [...friendPubkeys(s), me]);
        delete s.checkins[key];
        s.log = s.log.filter((e) => e.key !== key);
        await shareHistory(sk, s);
        // Replaces the notification that is on their screen by now.
        if (c) await wake(s, friendPubkeys(s), { kind: 'retract', from: me, name: s.name, drink: c.drink, at: Date.now() });
      }),
    respond: (key, kind, emoji) =>
      act(async (sk, s) => {
        const c = s.checkins[key];
        if (!c) return;
        const me = getPublicKey(sk);
        const extra = emojiOf({ emoji: kind === 'cheers' ? emoji : '' });
        await send(sk, s, c.userId, { t: 'response', id: key.split(':')[1], kind: kind ?? 'none', name: s.name, ...extra }, MAX_HOURS * 3600);
        c.responses = [...c.responses.filter((r) => r.userId !== me), ...(kind ? [{ userId: me, name: s.name, kind, at: Date.now(), ...extra }] : [])];
        await toMyDevices(sk, s, { t: 'response', id: key.split(':')[1], kind: kind ?? 'none', name: s.name, to: c.userId, ...extra }, MAX_HOURS * 3600).catch(() => {});
        // Your friends see where you are now, if they can see that check-in.
        const others = friendPubkeys(s).filter((pk) => pk !== c.userId);
        await tell(sk, s, { t: 'response', id: key.split(':')[1], kind: kind ?? 'none', name: s.name, to: c.userId, ...extra }, others);
        await shareHistory(sk, s);
        if (kind) await wake(s, [c.userId], { kind, from: me, name: s.name, drink: c.drink, place: c.place, at: Date.now(), ...extra });
      }),
    decide: (key, userId, ok) =>
      act(async (sk, s) => {
        const c = s.checkins[key];
        const asked = c?.responses.find((r) => r.userId === userId && r.kind === 'ask');
        if (!c || !asked) return;
        const me = getPublicKey(sk);
        const note = { t: 'decision' as const, id: key.split(':')[1], user: userId, name: asked.name, ok };
        await send(sk, s, userId, note, MAX_HOURS * 3600);
        if (ok) {
          // Once a day for each friend, so that announcing again and again earns nothing.
          const mark = `${dayOf(Date.now())}|${userId}`;
          s.hosted = [...new Set([...(s.hosted ?? []), mark])].slice(-500);
          await toMyDevices(sk, s, { t: 'hosted', mark }, 30 * 24 * 3600).catch(() => {});
        }
        await toMyDevices(sk, s, note, MAX_HOURS * 3600).catch(() => {});
        await tell(sk, s, note, friendPubkeys(s).filter((pk) => pk !== userId));
        decided(s, c, userId, asked.name, ok, Date.now());
        countJoined(s, me);
        await shareHistory(sk, s);
        await wake(s, [userId], { kind: ok ? 'accepted' : 'declined', from: me, name: s.name, drink: c.drink, place: c.place, at: Date.now() });
      }),
    scold: (id) =>
      act(async (sk, s) => {
        if (s.friends[id]?.state !== 'friend') return;
        const mark = `${dayOf(Date.now())}|${id}`;
        if (await quiet?.()) throw new Error(t('Im Testmodus wird nichts an Freunde geschickt.'));
        await send(sk, s, id, { t: 'scold' }, MAX_HOURS * 3600);
        // As often as you like; for the badges it counts once a day.
        s.scoldsGiven = [...new Set([...(s.scoldsGiven ?? []), mark])].slice(-500);
        await toMyDevices(sk, s, { t: 'scold', to: id }, 30 * 24 * 3600).catch(() => {});
        await wake(s, [id], { kind: 'scold', from: getPublicKey(sk), name: s.name, drink: '', at: Date.now() });
      }),
    zimmermann: (id) =>
      act(async (sk, s) => {
        if (s.friends[id]?.state !== 'friend') return;
        if (await quiet?.()) throw new Error(t('Im Testmodus wird nichts an Freunde geschickt.'));
        // Kept long on the relays: somebody who just left may not look for a while.
        await send(sk, s, id, { t: 'zimmermann' });
        // Everybody else hears of it too, by the name they chose: a nickname is only for you.
        const note = { t: 'gone' as const, who: id, name: s.friends[id].name };
        await tell(sk, s, note, friendPubkeys(s).filter((pk) => pk !== id));
        await toMyDevices(sk, s, note, MAX_HOURS * 3600).catch(() => {});
        left(s, id, note.name, Date.now());
        await wake(s, [id], { kind: 'zimmermann', from: getPublicKey(sk), name: s.name, drink: '', at: Date.now() });
      }),
    gone: () =>
      read((s) => {
        return Object.entries(s.gone ?? {})
          .filter(([, g]) => g.at > Date.now() - GONE_FOR)
          .map(([userId, g]) => ({ userId, name: s.friends[userId]?.nickname || s.friends[userId]?.name || g.name, at: g.at, mine: !!g.mine }))
          .sort((a, b) => b.at - a.at);
      }),
    ungone: () =>
      act(async (sk, s) => {
        for (const [who, g] of Object.entries(s.gone ?? {})) {
          if (!g.mine) continue;
          const note = { t: 'ungone' as const, who, of: g.at };
          await tell(sk, s, note, friendPubkeys(s));
          await toMyDevices(sk, s, note, MAX_HOURS * 3600).catch(() => {});
          unleft(s, who);
        }
      }),
    dismissGone: () =>
      act(async (sk, s) => {
        s.gone = {};
        await toMyDevices(sk, s, { t: 'goneSeen' }, 24 * 3600).catch(() => {});
      }),
    dismissScolds: () =>
      act(async (sk, s) => {
        s.scoldsSeen = Date.now();
        await toMyDevices(sk, s, { t: 'scoldsSeen' }, 24 * 3600).catch(() => {});
      }),
    hosted: () => read((s) => s.hosted?.length ?? 0),
    scolds: () =>
      read((s) => ({
        given: s.scoldsGiven?.length ?? 0,
        zimmermann: new Set(s.zimmermann?.map((mark) => mark.split('|')[0])).size,
        got: s.scoldsGot?.length ?? 0,
        today: (s.scoldsGot ?? []).flatMap((mark) => {
          const [day, id] = mark.split('|');
          return day === dayOf(Date.now()) && s.friends[id] && (s.scoldedAt?.[id] ?? 1) > (s.scoldsSeen ?? 0) ? [s.friends[id].nickname || s.friends[id].name] : [];
        }),
      })),
    meetups: () =>
      read((s): Meetup[] =>
        Object.entries(s.meetups ?? {})
          .filter(([, m]) => m.startsAt > Date.now() - 6 * HOUR && (m.mine || s.friends[m.host]))
          .map(([key, m]) => ({
            key, id: m.id, host: m.host, hostName: m.mine ? s.name : s.friends[m.host]?.nickname || s.friends[m.host]?.name || m.hostName, mine: !!m.mine, title: m.title, place: m.place, position: m.position, startsAt: m.startsAt,
            rsvps: Object.entries(m.rsvps).map(([userId, r]) => ({ userId, name: s.friends[userId]?.nickname || s.friends[userId]?.name || r.name, kind: r.kind, mine: !!r.mine })),
          }))
          .sort((a, b) => a.startsAt - b.startsAt)),
    createMeetup: (m) =>
      act(async (sk, s) => {
        const me = getPublicKey(sk);
        const id = random(12);
        const body = { t: 'meetup' as const, id, title: clean(text(m.title, 60)).trim(), place: m.place ? text(m.place, 60) : undefined, position: place(m.position), startsAt: Number(m.startsAt) };
        if (!body.title || !(body.startsAt > Date.now() - HOUR)) throw new Error(t('Bitte einen Titel und eine Zeit in der Zukunft angeben.'));
        const testing = !!(await quiet?.());
        const audience = testing ? [] : friendPubkeys(s);
        // Whole seconds: the relays refuse a fractional expiration, and nobody got the plan.
        const ttl = Math.max(3600, Math.ceil((body.startsAt + 6 * HOUR - Date.now()) / 1000));
        await Promise.allSettled(audience.map((pk) => send(sk, s, pk, body, ttl)));
        await toMyDevices(sk, s, body, ttl).catch(() => {});
        takeMeetup(s, me, s.name, body, true);
        const kept = s.meetups?.[`${me}:${id}`];
        if (testing && kept) kept.test = true;
        remind(s, `${me}:${id}`, true);
        await wake(s, audience, { kind: 'meetup', from: me, name: s.name, drink: body.title, place: body.place, at: body.startsAt });
      }),
    editMeetup: (key, m) =>
      act(async (sk, s) => {
        const me = getPublicKey(sk);
        const old = s.meetups?.[key];
        if (!old || !key.startsWith(`${me}:`)) throw new Error(t('Nur wer eingeladen hat, kann ändern.'));
        const body = { t: 'meetup' as const, id: old.id, title: clean(text(m.title, 60)).trim(), place: m.place ? text(m.place, 60) : undefined, position: place(m.position), startsAt: Number(m.startsAt) };
        if (!body.title || !(body.startsAt > Date.now() - HOUR)) throw new Error(t('Bitte einen Titel und eine Zeit in der Zukunft angeben.'));
        const testing = !!(await quiet?.());
        const audience = testing ? [] : friendPubkeys(s);
        const ttl = Math.max(3600, Math.ceil((body.startsAt + 6 * HOUR - Date.now()) / 1000));
        await Promise.allSettled(audience.map((pk) => send(sk, s, pk, body, ttl)));
        await toMyDevices(sk, s, body, ttl).catch(() => {});
        remind(s, key, false);
        takeMeetup(s, me, s.name, body, true);
        remind(s, key, true);
        await wake(s, audience, { kind: 'meetupEdit', from: me, name: s.name, drink: body.title, place: body.place, at: body.startsAt });
      }),
    cancelMeetup: (key) =>
      act(async (sk, s) => {
        const me = getPublicKey(sk);
        const id = key.split(':')[1];
        if (!key.startsWith(`${me}:`)) throw new Error(t('Nur wer eingeladen hat, kann absagen.'));
        const meetup = s.meetups?.[key];
        const testing = !!(await quiet?.());
        await tell(sk, s, { t: 'meetupEnd', id }, testing ? [me] : [...friendPubkeys(s), me]);
        remind(s, key, false);
        delete s.meetups?.[key];
        // Only a plan still ahead is worth a notification that it is off.
        if (!testing && meetup && meetup.startsAt > Date.now()) await wake(s, friendPubkeys(s), { kind: 'meetupEnd', from: me, name: s.name, drink: meetup.title, place: meetup.place, at: meetup.startsAt });
      }),
    rsvp: (key, kind) =>
      act(async (sk, s) => {
        const me = getPublicKey(sk);
        const meetup = s.meetups?.[key];
        if (!meetup) return;
        const body = { t: 'rsvp' as const, id: meetup.id, host: meetup.host, kind: kind ?? ('none' as const), name: s.name };
        const testing = !!(await quiet?.());
        // Everybody who may know the plan hears of the answer; the host gets a notification.
        if (!testing) await tell(sk, s, body, friendPubkeys(s));
        await toMyDevices(sk, s, body).catch(() => {});
        takeRsvp(s, me, body, true);
        remind(s, key, kind === 'yes' || kind === 'maybe');
        if (!testing && kind && meetup.host !== me) await wake(s, [meetup.host].filter((pk) => s.friends[pk]), { kind: 'rsvp', from: me, name: s.name, drink: kind, place: meetup.title, at: Date.now() });
      }),
    moods: () =>
      read((s) => {
        const now = Date.now();
        const list = Object.entries(s.moods ?? {}).flatMap(([id, m]) =>
          s.friends[id] && m.until > now && m.emoji ? [{ userId: id, mine: false, name: s.friends[id].nickname || s.friends[id].name, ...m }] : []);
        return s.mood && s.mood.until > now && s.mood.emoji ? [{ userId: 'me', mine: true, name: s.name, ...s.mood }, ...list] : list;
      }),
    setMood: (emoji, hours) =>
      act(async (sk, s) => {
        s.mood = feeling({ emoji: emoji ?? '', until: emoji ? Date.now() + hours * HOUR : 0 });
        const note = { t: 'mood' as const, ...s.mood };
        const silent = await quiet?.();
        if (!silent) await tell(sk, s, note);
        await toMyDevices(sk, s, note, 24 * 3600).catch(() => {});
        if (!silent && emoji) await wake(s, friendPubkeys(s), { kind: 'mood', from: getPublicKey(sk), name: s.name, drink: s.mood.emoji, at: Date.now() });
      }),
    notifyWishes: () => read((s) => s.notify ?? wishes({})),
    setNotifyWishes: (next) =>
      act(async (sk, s) => {
        s.notify = wishes(next);
        await tellWishes(sk, s);
        await toMyDevices(sk, s, { t: 'notify' as const, ...s.notify, mutes: s.mutes ?? {} }, 365 * 24 * 3600).catch(() => {});
      }),
    friendOff: () => read((s) => s.mutes ?? {}),
    setFriendOff: (id, off) =>
      act(async (sk, s) => {
        if (!s.friends[id]) return;
        const clean = wishes({ off }).off ?? [];
        if (clean.length) (s.mutes ??= {})[id] = clean;
        else delete s.mutes?.[id];
        await tellWishes(sk, s, [id]);
        await toMyDevices(sk, s, { t: 'notify' as const, ...(s.notify ?? wishes({})), mutes: s.mutes ?? {} }, 365 * 24 * 3600).catch(() => {});
      }),
    // Nobody moderates relays, so reporting can only mean: hide it here.
    report: (key) => act((_, s) => void delete s.checkins[key]),
    async registerPushToken(token) {
      const known = await load();
      if (!isToken(token) || (known.myToken === token && known.myTokens?.includes(token))) return;
      await act(async (sk, s) => {
        s.myToken = token;
        s.myTokens = [...(s.myTokens ?? []).filter((other) => !sameDevice(other, token)), token].slice(-MAX_DEVICES);
        await backUp(sk, s);
        await tell(sk, s, { t: 'push', token });
      });
    },
  };

  async function drop(sk: Uint8Array, s: State, id: string) {
    if (s.friends[id]) await send(sk, s, id, { t: 'remove' });
    delete s.friends[id];
    delete s.phones[id];
    delete s.avatars[id];
    delete s.avatarsBig?.[id];
    for (const key of Object.keys(s.posts ?? {})) if (s.posts?.[key].from === id) delete s.posts[key];
    delete s.worn[id];
    delete s.unlockedBy?.[id];
    delete s.moods?.[id];
    delete s.notifyOf?.[id];
    delete s.histories[id];
    delete s.tokens?.[id];
    for (const key of Object.keys(s.checkins)) if (s.checkins[key].userId === id) delete s.checkins[key];
    await backUp(sk, s);
  }
}
