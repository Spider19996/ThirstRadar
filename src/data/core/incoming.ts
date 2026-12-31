// SPDX-License-Identifier: GPL-3.0-or-later
// What a received message changes.
import { MAX_INCOMING, MAX_DEVICES, random } from './consts.ts';
import type { Options, Outbox, Outgoing } from './context.ts';
import { unpack } from './pack.ts';
import { takeKept, takeWearing, inOrder, decided, dayOf, wishes, takeMeetup, takeRsvp, feeling, left, unleft, emojiOf, lifetime, every, picture, POSTS_PER_MESSAGE, takePost, place, text, sameDevice, isToken, friendPubkeys, tagOf } from './state.ts';
import type { Message, State } from './types.ts';
import type { LogEntry } from '../types.ts';
import { wornIcons as icons } from '../../lib/badges.ts';
import { reason } from '../../lib/scolds.ts';
import { clean } from '../../lib/badwords.ts';
import { checkPicture } from '../../lib/blossom.ts';
import { t } from '../../lib/i18n.ts';
import { getPublicKey } from 'nostr-tools/pure';

/**
 * A version that keeps 500 entries tells your other devices that all older ones were removed. So it is believed only
 * about this many of the newest: fewer than 500, as some may still be on their way.
 */
const BELIEVED = 400;

export function createIncoming(o: Options & Outbox & Outgoing) {
  const { extras, send, heard, heardKept, heardWore, remind, introduce } = o;
  /** Entries as another of your devices has them. */
  function take(s: State, entries: LogEntry[]) {
    const incoming = new Map(entries.map((e) => [e.key, e]));
    s.log = [...s.log.filter((e) => !incoming.has(e.key)), ...incoming.values()];
    inOrder(s);
    heard(s, entries);
  }
  /** What another of your devices did. */
  async function applyOwn(s: State, me: string, m: Message) {
    if (m.t === 'signout') {
      if ((s.since ?? 0) < m.at) s.signedOut = true;
      return;
    }
    if (m.t === 'sync') {
      if (m.log) take(s, m.log);
      const gone = new Set(m.removed);
      if (!m.meant) for (const e of s.log.slice(0, -BELIEVED)) gone.delete(e.key);
      s.log = s.log.filter((e) => !gone.has(e.key));
      heard(s, [], gone);
      if (m.phones) s.phones = m.phones;
      if (m.extras && m.at > (s.extrasAt ?? 0)) {
        await extras?.set(m.extras);
        s.extrasAt = m.at;
      }
    }
    if (m.t === 'diary') {
      // An earlier version left it unread when it came. What has changed here since then stays as it is.
      const here = new Set(m.at < (s.mailAt ?? 0) * 1000 ? s.log.map((e) => e.key) : []);
      if (m.log) take(s, unpack(m.log).filter((e) => !here.has(e.key)));
      if (m.kept) {
        takeKept(s, m.kept);
        heardKept(s, m.kept);
      }
      if (m.wore) {
        takeWearing(s, m.wore);
        heardWore(s, m.wore);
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
    if (m.t === 'scold' && m.to) {
      s.scoldsGiven = [...new Set([...(s.scoldsGiven ?? []), `${dayOf(m.at)}|${m.to}`])];
      s.whyGiven = [...new Set([...(s.whyGiven ?? []), `${dayOf(m.at)}|${m.to}|${reason(m.why).id}`])].slice(-500);
    }
    if (m.t === 'notify') {
      s.notify = wishes(m);
      if (m.mutes && typeof m.mutes === 'object') s.mutes = Object.fromEntries(Object.entries(m.mutes).map(([id, off]) => [id, wishes({ off }).off ?? []]).filter(([, off]) => off.length));
    }
    if (m.t === 'gone') left(s, m.who, m.name, m.at);
    if (m.t === 'ungone') unleft(s, m.who);
    // Only what was there when it was tapped away: somebody may have left since.
    if (m.t === 'goneSeen') s.gone = Object.fromEntries(Object.entries(s.gone ?? {}).filter(([, g]) => g.at > m.at));
    if (m.t === 'scoldsSeen') s.scoldsSeen = Math.max(s.scoldsSeen ?? 0, Math.min(m.at, Date.now()));
    if (m.t === 'decision') decided(s.checkins[`${me}:${m.id}`], m.user, m.name, m.ok, m.at);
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
    if (m.t === 'scold') {
      const at = Math.min(m.at, Date.now());
      // The banner says what the latest one was for, in whatever order they arrive.
      if (at >= (s.scoldedAt?.[from] ?? 0)) (s.scoldedWhy ??= {})[from] = reason(m.why).id;
      (s.scoldedAt ??= {})[from] = Math.max(s.scoldedAt[from] ?? 0, at);
      s.whyGot = [...new Set([...(s.whyGot ?? []), `${dayOf(at)}|${from}|${reason(m.why).id}`])].slice(-500);
    }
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
          position: place(e?.position), at: Number(e?.at) || 0, until: Number(e?.until) || undefined, mine: false,
          with: Array.isArray(e?.with) ? [me, ...friendPubkeys(s)].filter((pk) => pk !== from && e.with!.includes(tagOf(pk))) : [],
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
      decided(c, text(m.user, 64), clean(text(m.name, 40)) || t('Neuer Kontakt'), m.ok === true, m.at);
    }
    if (m.t === 'response') {
      const c = s.checkins[`${me}:${m.id}`];
      if (c && m.kind === 'ask') c.responses = [...c.responses.filter((r) => r.userId !== from), { userId: from, name: contact.name, kind: 'ask', at: m.at }];
      if (c && m.kind === 'none') c.responses = c.responses.filter((r) => r.userId !== from);
      if (c && (m.kind === 'coming' || m.kind === 'cheers'))
        c.responses = [...c.responses.filter((r) => r.userId !== from), { userId: from, name: contact.name, kind: m.kind, at: m.at, ...emojiOf(m) }];
    }
  }

  return { apply };
}
