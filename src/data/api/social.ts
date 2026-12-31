// SPDX-License-Identifier: GPL-3.0-or-later
import { HOUR, MAX_HOURS } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { dayOf, wishes, feeling, GONE_FOR, left, unleft, friendPubkeys } from '../core/state.ts';
import { silenced, type Api } from '../types.ts';
import { t } from '../../lib/i18n.ts';
import { reason } from '../../lib/scolds.ts';
import { getPublicKey } from 'nostr-tools/pure';

/** How often each reason stands in `day|friend|reason` marks. */
const countReasons = (marks: string[] = []) => marks.reduce<Record<string, number>>((all, mark) => {
  const why = mark.split('|')[2];
  all[why] = (all[why] ?? 0) + 1;
  return all;
}, {});

export function socialApi(o: Core) {
  const { quiet, send, toMyDevices, tell, wake, remind, tellWishes, act, read } = o;
  return {
    scold: (id, why) =>
      act(async (sk, s) => {
        if (s.friends[id]?.state !== 'friend') return;
        const mark = `${dayOf(Date.now())}|${id}`;
        if (await quiet?.()) throw new Error(t('Im Testmodus wird nichts an Freunde geschickt.'));
        const what = reason(why).id;
        await send(sk, s, id, { t: 'scold', why: what }, MAX_HOURS * 3600);
        // As often as you like; for the badges it counts once a day.
        s.scoldsGiven = [...new Set([...(s.scoldsGiven ?? []), mark])].slice(-500);
        s.whyGiven = [...new Set([...(s.whyGiven ?? []), `${mark}|${what}`])].slice(-500);
        await toMyDevices(sk, s, { t: 'scold', to: id, why: what }, 30 * 24 * 3600).catch(() => {});
        await wake(s, [id], { kind: 'scold', from: getPublicKey(sk), name: s.name, drink: what, at: Date.now() });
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
        whyGot: countReasons(s.whyGot),
        reasonsGiven: Object.keys(countReasons(s.whyGiven)).length,
        today: (s.scoldsGot ?? []).flatMap((mark) => {
          const [day, id] = mark.split('|');
          return day === dayOf(Date.now()) && s.friends[id] && (s.scoldedAt?.[id] ?? 1) > (s.scoldsSeen ?? 0) ? [{ name: s.friends[id].nickname || s.friends[id].name, why: reason(s.scoldedWhy?.[id]).id }] : [];
        }),
      })),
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
    notifyWishes: () => read((s) => wishes(s.notify ?? {})),
    setNotifyWishes: (next) =>
      act(async (sk, s) => {
        const before = silenced(s.notify?.off, 'reminder');
        s.notify = wishes(next);
        // The reminders already waiting at the forwarder follow the switch.
        const now = silenced(s.notify.off, 'reminder');
        const me = getPublicKey(sk);
        if (now !== before) for (const [key, m] of Object.entries(s.meetups ?? {})) if (m.rsvps[me]?.kind !== 'no') remind(s, key, !now);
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
        await toMyDevices(sk, s, { t: 'notify' as const, ...wishes(s.notify ?? {}), mutes: s.mutes ?? {} }, 365 * 24 * 3600).catch(() => {});
      }),
  } satisfies Partial<Api>;
}
