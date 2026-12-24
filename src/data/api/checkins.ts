// SPDX-License-Identifier: GPL-3.0-or-later
import { MAX_HOURS, random } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { countJoined, inOrder, decided, dayOf, emojiOf, lifetime, friendPubkeys } from '../core/state.ts';
import type { Api } from '../types.ts';
import { getPublicKey } from 'nostr-tools/pure';

export function checkinsApi(o: Core) {
  const { quiet, send, toMyDevices, tell, shareHistory, wake, act, read } = o;
  return {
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
        inOrder(s);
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
        decided(c, userId, asked.name, ok, Date.now());
        countJoined(s, me);
        await shareHistory(sk, s);
        await wake(s, [userId], { kind: ok ? 'accepted' : 'declined', from: me, name: s.name, drink: c.drink, place: c.place, at: Date.now() });
      }),
    // Nobody moderates relays, so reporting can only mean: hide it here.
    report: (key) => act((_, s) => void delete s.checkins[key]),
  } satisfies Partial<Api>;
}
