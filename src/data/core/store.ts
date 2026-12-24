// SPDX-License-Identifier: GPL-3.0-or-later
// The state and key on this device, one change at a time.
import { fromHex, PLAIN_LOG } from './consts.ts';
import { codeOf } from './invite.ts';
import { pack, unpack, type Packed } from './pack.ts';
import { empty, inOrder } from './state.ts';
import type { Store, State } from './types.ts';
import type { Profile } from '../types.ts';
import { wornIcons as icons } from '../../lib/badges.ts';
import { clean, isRude } from '../../lib/badwords.ts';
import { t } from '../../lib/i18n.ts';
import { getPublicKey } from 'nostr-tools/pure';

/**
 * So many entries are in the plain and in the packed part. A tab left open with a version that kept 500 entries only
 * knows the plain one and cuts it with every new entry; what it cuts is still in the other.
 */
const IN_BOTH = 100;

export function createStore({ keyStore, data }: { keyStore: Store; data: Store }) {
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
  /** Stored names and texts are checked on every read, so that older ones disappear too. */
  const load = async (): Promise<State> => {
    const stored = await data.get();
    const { older, ...rest }: Partial<State> & { older?: Packed } = JSON.parse(stored || '{}');
    const s: State = { ...empty(), ...rest };
    if (older) {
      const first = Math.min(...s.log.map((e) => e.at));
      const there = new Set(s.log.map((e) => e.key));
      s.log = [...unpack(older).filter((e) => e.at <= first && !there.has(e.key)), ...s.log];
    }
    if (!stored) s.since = Date.now();
    s.name = clean(s.name);
    for (const f of Object.values(s.friends)) {
      f.name = clean(f.name);
      if (f.nickname && isRude(f.nickname)) delete f.nickname;
    }
    for (const c of Object.values(s.checkins)) {
      c.userName = clean(c.userName) || t('Neuer Kontakt');
      for (const r of c.responses) r.name = clean(r.name) || t('Neuer Kontakt');
      c.drink = clean(c.drink) || '…';
      c.place &&= clean(c.place) || undefined;
    }
    for (const g of Object.values(s.gone ?? {})) g.name = clean(g.name) || t('Neuer Kontakt');
    for (const p of Object.values(s.posts ?? {})) p.caption &&= clean(p.caption) || undefined;
    for (const [key, m] of Object.entries(s.meetups ?? {})) {
      // A plan without a title is none.
      if (isRude(m.title)) delete s.meetups![key];
      m.hostName = clean(m.hostName) || t('Neuer Kontakt');
      m.place &&= clean(m.place) || undefined;
      for (const r of Object.values(m.rsvps)) r.name = clean(r.name) || t('Neuer Kontakt');
    }
    for (const e of [...s.log, ...Object.values(s.histories).flatMap((h) => h.entries)]) {
      e.drink = clean(e.drink) || '…';
      e.place &&= clean(e.place) || undefined;
    }
    return s;
  };
  const save = (s: State) => {
    inOrder(s);
    if (s.log.length <= PLAIN_LOG) return data.set(JSON.stringify(s));
    return data.set(JSON.stringify({ ...s, log: s.log.slice(-PLAIN_LOG), older: pack(s.log.slice(0, IN_BOTH - PLAIN_LOG)) }));
  };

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
  const forget = () =>
    queued(async () => {
      await keyStore.set('');
      await data.set('');
      await publishProfile();
    });

  return { listeners, queued, secretKey, load, save, publishProfile, forget };
}
