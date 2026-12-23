// SPDX-License-Identifier: GPL-3.0-or-later
import * as nip19 from 'nostr-tools/nip19';
import { INVITE_TTL } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { shortCode, mailbox, findShortCode, codeOf } from '../core/invite.ts';
import { rude, sharesHistory } from '../core/state.ts';
import type { State } from '../core/types.ts';
import { wrap } from '../core/wire.ts';
import type { Api, Friend } from '../types.ts';
import { isRude } from '../../lib/badwords.ts';
import { t } from '../../lib/i18n.ts';
import { beersThisMonth, monthOf } from '../../lib/stats.ts';
import { linkTogether } from '../../lib/together.ts';
import { whatsappNumber } from '../../lib/whatsapp.ts';
import { getPublicKey } from 'nostr-tools/pure';

export function friendsApi(o: Core) {
  const { defaultRelays, pool, queued, secretKey, load, send, toMyDevices, backUp, introduce, drop, lookUp, act, read } = o;
  /** What they counted for this month; older apps send no count, so their shared entries have to do. */
  const beersOf = (h?: State['histories'][string]) => {
    if (h?.beers) return h.beers.month === monthOf(Date.now()) ? h.beers.n : 0;
    return h?.entries.length ? beersThisMonth(h.entries) : undefined;
  };

  return {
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
    // Who else was there: whoever the friend names, and whoever shares a drink of their own at that spot and time.
    friendHistory: async (id) => {
      const sk = await secretKey();
      const me = sk ? getPublicKey(sk) : '';
      return read((s) => {
        const { [id]: theirs, ...others } = s.histories;
        const entries = (theirs?.entries ?? []).map((e) => ({ ...e, with: e.with.filter((pk) => pk === me || sharesHistory(s, pk)) }));
        linkTogether(entries, { ...others, [me]: { entries: s.log } });
        return entries.sort((a, b) => b.at - a.at);
      });
    },
  } satisfies Partial<Api>;
}
