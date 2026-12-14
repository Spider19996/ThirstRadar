// SPDX-License-Identifier: GPL-3.0-or-later
// No server of our own: every message is encrypted for one recipient and parked on Nostr relays.
// The state (friends, check-ins) lives only on the device and is rebuilt from those messages.
import { t } from '../lib/i18n.ts';
import { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent, type Event } from 'nostr-tools/pure';
import * as nip19 from 'nostr-tools/nip19';
import * as nip44 from 'nostr-tools/nip44';
import { SimplePool } from 'nostr-tools/pool';

import { BADGE_ICONS, MAX_WORN } from '../lib/badges.ts';
import type { PushKind } from './push';
import { whatsappNumber } from '../lib/whatsapp.ts';
import type { Api, Checkin, Friend, LogEntry, Position, Profile, ResponseKind } from './types';

export type Store = { get(): Promise<string | null>; set(v: string): Promise<void> };

type Body =
  | { t: 'request'; name: string; secret: string }
  | { t: 'accept'; name: string }
  | { t: 'remove' }
  | { t: 'checkin'; id: string; drink: string; place?: string; position?: Position; createdAt: number; hours?: number }
  | { t: 'end'; id: string }
  | { t: 'response'; id: string; kind: ResponseKind; name: string }
  | { t: 'backup'; data: Backup }
  | { t: 'avatar'; data: string | null }
  | { t: 'badges'; icons: string[] }
  | { t: 'history'; entries: Shared[] }
  | { t: 'push'; token: string };
/** What friends get to see of an entry. Who else was there is nobody's business to pass on. */
type Shared = Pick<LogEntry, 'key' | 'drink' | 'place' | 'position' | 'at' | 'until'>;
/** `at` orders messages; `relays` are the sender's own additional mailboxes. */
type Message = Body & { at: number; relays?: string[] };

type Contact = { name: string; nickname?: string; state: Friend['state']; relays: string[] };
type Backup = { name: string; ageOk: boolean; secret: string; friends: Record<string, Contact>; blocked: string[]; relays: string[]; avatar?: string; hideHistory?: boolean; badges?: string[]; keepCode?: boolean; tokens?: Record<string, string> };
type State = Backup & {
  checkins: Record<string, Checkin>; seen: string[]; backupAt: number; myToken?: string; log: LogEntry[]; phones: Record<string, string>;
  avatars: Record<string, string>; worn: Record<string, string[]>; histories: Record<string, { at: number; entries: LogEntry[] }>;
};

const HOUR = 3_600_000;
const MAX_HOURS = 12;
const MAX_INCOMING = 50;
/** The backup expires on the relays after a year, so it is written again long before. */
const BACKUP_EVERY = 30 * 24 * HOUR;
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
const empty = (prefix = ''): State => ({
  name: '', ageOk: false, secret: prefix + random(10), friends: {}, blocked: [], relays: [], checkins: {}, seen: [], backupAt: 0, log: [], phones: {}, avatars: {}, worn: {}, histories: {},
});
/** Keeps the diary current: who turned up, or stayed away after all. */
function meet(s: State, c: Checkin, mine: boolean, friend: string, coming: boolean) {
  let entry = s.log.find((e) => e.key === c.id);
  if (!entry) {
    if (!coming) return;
    entry = { key: c.id, mine, drink: c.drink, place: c.place, position: c.position, at: Date.parse(c.createdAt), until: Date.parse(c.expiresAt), with: [] };
    s.log.push(entry);
  }
  entry.with = entry.with.filter((id) => id !== friend);
  if (coming) entry.with.push(friend);
  else if (!entry.mine && !entry.with.length) s.log = s.log.filter((e) => e !== entry);
  trim(s);
}

// Entries can be added for the past, so the oldest ones go first, not the ones added first.
function trim(s: State) {
  s.log = s.log.sort((a, b) => a.at - b.at).slice(-500);
}

const lifetime = (hours: unknown) => (Math.min(Math.max(Number(hours) || 0, 0), MAX_HOURS) || 4) * HOUR;
const icons = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((i) => BADGE_ICONS.has(i)))].slice(0, MAX_WORN) : []) as string[];
const picture = (v: unknown) => (typeof v === 'string' && v.length <= 20_000 && /^[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);
const place = (p?: Position) => {
  const lat = Number(p?.lat);
  const lng = Number(p?.lng);
  return p && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
};

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export const isRelayUrl = (url: string) => /^wss:\/\/[^\s/]+\S*$|^ws:\/\/localhost(:\d+)?\/?$/.test(url);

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
      tags: [['p', to], ['expiration', String(now() + ttl)]],
      content: nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(once, to)),
    },
    once,
  );
}

/** Returns the authenticated sender and message, or null for anything forged or foreign. */
function unwrap(event: Event, me: Uint8Array): { from: string; message: Message } | null {
  try {
    const open = (e: { content: string; pubkey: string }) =>
      JSON.parse(nip44.decrypt(e.content, nip44.getConversationKey(me, e.pubkey)));
    const seal = open(event);
    if (seal.kind !== SEAL || !verifyEvent(seal)) return null;
    const rumor = open(seal);
    // Only the seal is signed: without this check anybody could claim to be anybody.
    if (rumor.pubkey !== seal.pubkey) return null;
    const message = JSON.parse(rumor.content) as Message;
    return typeof message?.at === 'number' ? { from: seal.pubkey, message } : null;
  } catch {
    return null;
  }
}

const DEMO_PREFIX = 'DEMO-';
/** A push address as browsers hand it out. */
const isToken = (v: unknown): v is string => typeof v === 'string' && v.length <= 1000 && /^https:\/\/[^\s]+$/.test(v);

/** `demo` makes a separate, short-lived instance whose invite codes only work among demo accounts. */
export function createNostrApi({ keyStore, data, defaultRelays, demo = false, push }: {
  keyStore: Store; data: Store; defaultRelays: string[]; demo?: boolean;
  push?: (tokens: string[], kind: PushKind) => Promise<void>;
}): Api {
  const prefix = demo ? DEMO_PREFIX : '';
  const pool = new SimplePool();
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
  const load = async (): Promise<State> => ({ ...empty(prefix), ...JSON.parse((await data.get()) || '{}') });
  const save = (s: State) => data.set(JSON.stringify(s));

  const codeOf = (sk: Uint8Array, s: State) => `${nip19.npubEncode(getPublicKey(sk))}.${s.secret}`;
  const publishProfile = async () => {
    const sk = await secretKey();
    let profile: Profile | null = null;
    if (sk) {
      const s = await load();
      if (!(await data.get())) await save(s); // keeps the invite secret stable
      profile = { id: getPublicKey(sk), name: s.name, ageOk: s.ageOk, friendCode: codeOf(sk, s), avatar: s.avatar, shareHistory: !s.hideHistory, badges: icons(s.badges), keepCode: !!s.keepCode };
    }
    listeners.forEach((l) => l(profile));
  };

  async function send(sk: Uint8Array, s: State, to: string, body: Body, ttl = 14 * 24 * 3600) {
    // Demo leftovers disappear from the relays after a day.
    const event = wrap({ ...body, at: Date.now(), relays: s.relays }, sk, to, demo ? Math.min(ttl, 24 * 3600) : ttl);
    const relays = [...new Set([...defaultRelays, ...s.relays, ...(s.friends[to]?.relays ?? [])])];
    await Promise.any(pool.publish(relays, event)).catch(() => {
      throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
    });
  }

  /** Own encrypted copy of the friend list, so a restored account gets its friends back. */
  async function backUp(sk: Uint8Array, s: State) {
    const { name, ageOk, secret, friends, blocked, relays, avatar, hideHistory, badges, keepCode, tokens } = s;
    s.backupAt = Date.now();
    await send(sk, s, getPublicKey(sk), { t: 'backup', data: { name, ageOk, secret, friends, blocked, relays, avatar, hideHistory, badges, keepCode, tokens } }, 365 * 24 * 3600);
  }

  const sharedHistory = (s: State): Shared[] =>
    s.hideHistory ? [] : s.log.slice(-50).map(({ key, drink, place, position, at, until }) => ({ key, drink, place, position, at, until }));

  /** Best effort: a mailbox that is down must not fail what the user just did. */
  async function tell(sk: Uint8Array, s: State, body: Body, targets = friendPubkeys(s)) {
    await Promise.allSettled(targets.map((pk) => send(sk, s, pk, body)));
  }
  const shareHistory = (sk: Uint8Array, s: State, targets?: string[]) =>
    tell(sk, s, { t: 'history', entries: sharedHistory(s) }, targets);
  /** A push service that is down must not fail what the user just did. */
  const wake = (s: State, targets: string[], kind: PushKind) =>
    push?.(targets.flatMap((pk) => s.tokens?.[pk] ?? []), kind).catch(() => {});

  /** What a new friend gets right away. */
  async function introduce(sk: Uint8Array, s: State, to: string) {
    if (s.avatar) await tell(sk, s, { t: 'avatar', data: s.avatar }, [to]);
    if (s.badges?.length) await tell(sk, s, { t: 'badges', icons: s.badges }, [to]);
    if (s.log.length) await shareHistory(sk, s, [to]);
    if (s.myToken) await tell(sk, s, { t: 'push', token: s.myToken }, [to]);
  }

  async function apply(sk: Uint8Array, s: State, from: string, m: Message) {
    const me = getPublicKey(sk);
    if (m.t === 'backup') {
      if (from === me && m.at > s.backupAt) Object.assign(s, m.data, { backupAt: m.at });
      return;
    }
    if (from === me || s.blocked.includes(from)) return;
    const contact = s.friends[from];
    const relays = (Array.isArray(m.relays) ? m.relays : []).filter(isRelayUrl).slice(0, 3);
    if (contact) contact.relays = relays;

    if (m.t === 'request') {
      // The secret is part of the invite code; a new code locks out whoever only has the old one.
      if (m.secret !== s.secret) return;
      const name = text(m.name, 40);
      if (!contact) {
        if (Object.values(s.friends).filter((f) => f.state === 'incoming').length >= MAX_INCOMING) return;
        s.friends[from] = { name, state: 'incoming', relays };
        // A code is good for one request, unless the owner wants to keep it.
        if (!s.keepCode) s.secret = prefix + random(10);
      } else if (contact.state !== 'incoming') {
        Object.assign(contact, { name, state: 'friend' });
        await send(sk, s, from, { t: 'accept', name: s.name });
        await introduce(sk, s, from);
      }
      return;
    }
    if (!contact) return;
    if (m.t === 'accept' && contact.state === 'outgoing') {
      Object.assign(contact, { name: text(m.name, 40), state: 'friend' });
      await introduce(sk, s, from);
    }
    if (m.t === 'remove') {
      delete s.friends[from];
      delete s.avatars[from];
      delete s.worn[from];
      delete s.histories[from];
      delete s.tokens?.[from];
      for (const key of Object.keys(s.checkins)) if (s.checkins[key].userId === from) delete s.checkins[key];
    }
    if (contact.state !== 'friend') return;
    if (m.t === 'avatar') {
      const data = picture(m.data);
      if (data) s.avatars[from] = data;
      else delete s.avatars[from];
    }
    if (m.t === 'push' && isToken(m.token)) (s.tokens ??= {})[from] = m.token;
    if (m.t === 'badges') s.worn[from] = icons(m.icons);
    // Always the whole list, so that deleting and switching off reach the friend too.
    if (m.t === 'history' && Array.isArray(m.entries) && m.at >= (s.histories[from]?.at ?? 0)) {
      s.histories[from] = {
        at: m.at,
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
    if (m.t === 'end') {
      const entry = s.log.find((e) => e.key === `${from}:${m.id}`);
      if (entry) entry.until = Math.min(entry.until ?? Date.now(), Math.max(m.at, entry.at));
      delete s.checkins[`${from}:${m.id}`];
    }
    if (m.t === 'response') {
      const c = s.checkins[`${me}:${m.id}`];
      if (c && (m.kind === 'coming' || m.kind === 'cheers')) meet(s, c, true, from, m.kind === 'coming');
      if (c && (m.kind === 'coming' || m.kind === 'cheers'))
        c.responses = [...c.responses.filter((r) => r.userId !== from), { userId: from, name: contact.name, kind: m.kind }];
    }
  }

  async function sync(sk: Uint8Array) {
    const s = await load();
    const me = getPublicKey(sk);
    const events = await pool.querySync(
      [...new Set([...defaultRelays, ...s.relays])],
      { kinds: [WRAP], '#p': [me], limit: 500 },
      { maxWait: 4000 },
    );
    const seen = new Set(s.seen);
    const fresh = events
      .filter((e) => !seen.has(e.id))
      .map((e) => ({ id: e.id, opened: unwrap(e, sk) }))
      // Backups first (they bring the friend list), then in the order of sending.
      .sort((a, b) =>
        Number(b.opened?.message.t === 'backup') - Number(a.opened?.message.t === 'backup') ||
        (a.opened?.message.at ?? 0) - (b.opened?.message.at ?? 0));
    let contactsChanged = false;
    const code = s.secret;
    for (const { id, opened } of fresh) {
      if (opened) {
        await apply(sk, s, opened.from, opened.message);
        contactsChanged ||= ['request', 'accept', 'remove'].includes(opened.message.t);
      }
      s.seen.push(id);
    }
    s.seen = s.seen.slice(-2000);
    for (const [key, c] of Object.entries(s.checkins)) if (Date.parse(c.expiresAt) <= Date.now()) delete s.checkins[key];
    if (contactsChanged) await backUp(sk, s);
    // A missed refresh is made up for next time.
    else if (s.name && Date.now() - s.backupAt > BACKUP_EVERY) await backUp(sk, s).catch(() => {});
    await save(s);
    if (s.secret !== code) await publishProfile();
    return s;
  }

  /** Fetch first, then change and persist. */
  const act = (fn: (sk: Uint8Array, s: State) => Promise<void> | void) =>
    queued(async () => {
      const sk = await secretKey();
      if (!sk) throw new Error(t('Nicht angemeldet'));
      const s = await sync(sk);
      await fn(sk, s);
      await save(s);
    });
  // Signed out there is simply nothing to see: a screen may still be refreshing at that moment.
  const read = <T>(fn: (s: State) => T) =>
    queued(async () => {
      const sk = await secretKey();
      return fn(sk ? await sync(sk) : empty(prefix));
    });

  const friendPubkeys = (s: State) => Object.keys(s.friends).filter((pk) => s.friends[pk].state === 'friend');
  const forget = () =>
    queued(async () => {
      await keyStore.set('');
      await data.set('');
      await publishProfile();
    });

  return {
    demo,
    watchSession(cb) {
      listeners.add(cb);
      publishProfile().catch(() => cb(null));
      return () => void listeners.delete(cb);
    },
    createAccount: () =>
      queued(async () => {
        await data.set('');
        await keyStore.set(toHex(generateSecretKey()));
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
        await publishProfile();
      }),
    async backupKey() {
      const sk = await secretKey();
      return sk ? nip19.nsecEncode(sk) : null;
    },
    getRelays: async () => (await load()).relays,
    async setRelays(relays) {
      if (!relays.every(isRelayUrl)) throw new Error(t('Adressen müssen mit wss:// beginnen.'));
      await act(async (sk, s) => {
        s.relays = relays.slice(0, 3);
        await backUp(sk, s);
      });
    },
    signOut: forget,
    async deleteAccount() {
      await act(async (sk, s) => {
        for (const pk of friendPubkeys(s)) await send(sk, s, pk, { t: 'remove' });
      });
      await forget();
    },
    async saveProfile(name) {
      await act(async (sk, s) => {
        s.name = name.trim().slice(0, 40);
        s.ageOk = true;
        await backUp(sk, s);
      });
      await publishProfile();
    },
    async renewCode() {
      await act(async (sk, s) => {
        s.secret = prefix + random(10);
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
          phone: s.phones[id], avatar: s.avatars[id], badges: s.worn[id],
        }))),
    // Never sent to the friend: it only ends up in the encrypted backup addressed to yourself.
    setNickname: (id, nickname) =>
      act(async (sk, s) => {
        if (!s.friends[id]) return;
        s.friends[id].nickname = nickname.trim().slice(0, 40) || undefined;
        await backUp(sk, s);
      }),
    // Somebody else's phone number: not part of the backup, never leaves this device.
    setPhone: (id, phone) =>
      act((_, s) => {
        if (!phone.trim()) return void delete s.phones[id];
        const number = whatsappNumber(phone);
        if (!number) throw new Error(t('Das sieht nicht nach einer Handynummer aus.'));
        if (s.friends[id]) s.phones[id] = number;
      }),
    requestFriend: (code) =>
      act(async (sk, s) => {
        const [npub, secret] = code.trim().replace(/^.*\/add\//, '').split('.');
        let to: string;
        try {
          const decoded = nip19.decode(npub);
          if (decoded.type !== 'npub' || !secret) throw new Error();
          to = decoded.data;
        } catch {
          throw new Error(t('Code unbekannt'));
        }
        if (secret.startsWith(DEMO_PREFIX) !== demo)
          throw new Error(demo ? t('Das ist ein echter Code. In der Demo gehen nur Demo-Codes.') : t('Das ist ein Demo-Code. Starte zuerst „Demo zu zweit“.'));
        if (to === getPublicKey(sk)) throw new Error(t('Das ist dein eigener Code.'));
        s.blocked = s.blocked.filter((b) => b !== to);
        if (s.friends[to]?.state === 'friend') return;
        await send(sk, s, to, { t: 'request', name: s.name, secret });
        s.friends[to] = { name: '', state: 'outgoing', relays: [] };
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
    blockUser: (id) =>
      act(async (sk, s) => {
        s.blocked.push(id);
        await drop(sk, s, id);
      }),
    history: () => read((s) => s.log),
    addEntry: (entry) =>
      act((sk, s) => {
        s.log.push({ ...entry, key: `manual:${random(12)}`, mine: true });
        trim(s);
        return shareHistory(sk, s);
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
    async setBadges(chosen) {
      await act(async (sk, s) => {
        s.badges = icons(chosen);
        await backUp(sk, s);
        await tell(sk, s, { t: 'badges', icons: s.badges });
      });
      await publishProfile();
    },
    async setAvatar(data) {
      if (data && !picture(data)) throw new Error(t('Das Bild ist zu groß.'));
      await act(async (sk, s) => {
        s.avatar = data ?? undefined;
        await backUp(sk, s);
        await tell(sk, s, { t: 'avatar', data });
      });
      await publishProfile();
    },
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
        const results = await Promise.allSettled(
          friendPubkeys(s).map((pk) => send(sk, s, pk, { t: 'checkin', id, drink, place, position, createdAt, hours }, length / 1000)),
        );
        if (results.length && results.every((r) => r.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason;
        s.log.push({ key: `${me}:${id}`, mine: true, drink, place, position, at: createdAt, until: createdAt + length, with: [] });
        trim(s);
        s.checkins[`${me}:${id}`] = {
          id: `${me}:${id}`, userId: me, userName: s.name, drink, place, position,
          createdAt: new Date(createdAt).toISOString(), expiresAt: new Date(createdAt + length).toISOString(), responses: [],
        };
        await shareHistory(sk, s);
        await wake(s, friendPubkeys(s), 'checkin');
      }),
    endCheckin: (key) =>
      act(async (sk, s) => {
        const id = key.split(':')[1];
        await tell(sk, s, { t: 'end', id });
        delete s.checkins[key];
        const entry = s.log.find((e) => e.key === key);
        if (entry) entry.until = Date.now();
        await shareHistory(sk, s);
      }),
    respond: (key, kind) =>
      act(async (sk, s) => {
        const c = s.checkins[key];
        if (!c) return;
        const me = getPublicKey(sk);
        await send(sk, s, c.userId, { t: 'response', id: key.split(':')[1], kind, name: s.name }, MAX_HOURS * 3600);
        c.responses = [...c.responses.filter((r) => r.userId !== me), { userId: me, name: s.name, kind }];
        meet(s, c, false, c.userId, kind === 'coming');
        await shareHistory(sk, s);
        await wake(s, [c.userId], 'response');
      }),
    // Nobody moderates relays, so reporting can only mean: hide it here.
    report: (key) => act((_, s) => void delete s.checkins[key]),
    async registerPushToken(token) {
      if (!isToken(token) || (await load()).myToken === token) return;
      await act(async (sk, s) => {
        s.myToken = token;
        await tell(sk, s, { t: 'push', token });
      });
    },
  };

  async function drop(sk: Uint8Array, s: State, id: string) {
    if (s.friends[id]) await send(sk, s, id, { t: 'remove' });
    delete s.friends[id];
    delete s.phones[id];
    delete s.avatars[id];
    delete s.worn[id];
    delete s.histories[id];
    delete s.tokens?.[id];
    for (const key of Object.keys(s.checkins)) if (s.checkins[key].userId === id) delete s.checkins[key];
    await backUp(sk, s);
  }
}
