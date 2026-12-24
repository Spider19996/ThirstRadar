// SPDX-License-Identifier: GPL-3.0-or-later
// What is told to friends and your own devices.
import { HOUR, MAX_HOURS, CHANGES_TTL, COPY_TTL, ROOM, MAX_LOG, KEEP_LOG } from './consts.ts';
import type { Options, Saved, Outbox } from './context.ts';
import { pack } from './pack.ts';
import { note, wishes, emojiOf, POST_TTL, POSTS_PER_MESSAGE, friendPubkeys, sharesHistory, tagOf } from './state.ts';
import type { Wearing } from '../../lib/refine.ts';
import type { Body, Kept, Shared, State } from './types.ts';
import type { PushNote } from '../push.ts';
import { groupOf, silenced, type LogEntry } from '../types.ts';
import { badges as badgesFor } from '../../lib/badges.ts';
import { clean } from '../../lib/badwords.ts';
import { familyOf } from '../../lib/drinks.ts';
import { beersThisMonth, monthOf } from '../../lib/stats.ts';
import { getPublicKey } from 'nostr-tools/pure';

/** A notification is put into words by the other phone, which cannot filter: swear words stay here. */
const polite = (note: PushNote): PushNote => ({
  ...note, name: clean(note.name), place: note.place && clean(note.place),
  drink: note.drink && (clean(note.drink) || '…'),
});

const bytes = (body: Body) => new TextEncoder().encode(JSON.stringify(JSON.stringify(body))).length;

export function createOutgoing(o: Options & Saved & Outbox) {
  const { extras, quiet, push, badgeFacts, load, send, whenSent } = o;
  /** Best effort: a copy for your other devices. */
  const toMyDevices = (sk: Uint8Array, s: State, body: Body, ttl = CHANGES_TTL) =>
    send(sk, s, getPublicKey(sk), body, ttl);

  /** A long list, in as many messages as it takes. */
  async function inParts<T>(sk: Uint8Array, s: State, list: T[], body: (part: T[]) => Body, ttl?: number) {
    for (let from = 0, size = list.length; from < list.length; ) {
      const part = list.slice(from, from + size);
      const over = bytes(body(part)) / ROOM;
      if (over > 1 && part.length > 1) {
        // Going by these, so many should fit.
        size = Math.max(1, Math.floor(part.length / over));
        continue;
      }
      await toMyDevices(sk, s, body(part), ttl);
      from += part.length;
    }
  }

  /** The diary as your other devices know it, to send only what changed. What is stored has been sent to them. */
  const known = new WeakMap<State, Map<string, string>>();
  /** The same for the badges. */
  const knownKept = new WeakMap<State, Record<string, Kept>>();
  /** And for when you wore which. */
  const knownWore = new WeakMap<State, Set<string>>();
  const written = (log: LogEntry[]) => new Map(log.map((e) => [e.key, JSON.stringify(e)]));
  async function loadToChange() {
    const s = await load();
    known.set(s, written(s.log));
    knownKept.set(s, { ...s.kept });
    heardWore(s, s.wearing);
    return s;
  }
  const keptList = (s: State) => Object.entries(s.kept ?? {}).map(([icon, k]): [string, ...Kept] => [icon, ...k]);
  /** What came from another device need not go back. */
  function heardKept(s: State, list: [icon: string, ...Kept][]) {
    const theirs = knownKept.get(s);
    if (theirs) for (const [icon] of list) if (s.kept?.[icon]) theirs[icon] = s.kept[icon];
  }
  function heardWore(s: State, list: Wearing = []) {
    knownWore.set(s, new Set([...(knownWore.get(s) ?? []), ...list.map(String)]));
  }
  /** Your other devices have these already, or no longer have them. */
  function heard(s: State, entries: LogEntry[], gone: Iterable<string> = []) {
    const theirs = known.get(s);
    for (const [key, entry] of written(entries)) theirs?.set(key, entry);
    for (const key of gone) theirs?.delete(key);
  }

  /** The badges a log gives by itself. */
  async function reached(log: LogEntry[], at = Date.now()) {
    const facts = await badgeFacts?.();
    return badgesFor(log, facts?.home, { picture: false, body: false, home: false, spots: 0, friends: 0, strong: facts?.strong }, at).filter((b) => b.have >= b.need).map((b) => b.icon);
  }

  /** You delete an entry yourself: the only way to lose a badge, and only one that needed it. */
  async function deleteOwn(s: State, key: string) {
    const left = s.log.filter((e) => e.key !== key);
    if (left.length === s.log.length) return;
    const now = Date.now();
    const still = new Set(await reached(left, now));
    for (const icon of await reached(s.log, now)) if (!still.has(icon)) note(s, icon, 0);
    s.log = left;
  }

  /** Once there are too many entries the oldest make way, but the badges they gave you stay. */
  async function shorten(s: State) {
    if (s.log.length <= MAX_LOG) return;
    for (const icon of await reached(s.log)) if (!s.kept?.[icon]?.[1]) note(s, icon, Date.now());
    // Every device does this by itself: they are not told that you deleted something.
    heard(s, [], s.log.splice(0, s.log.length - KEEP_LOG).map((e) => e.key));
  }

  /** Sends what changed in the diary since last time. */
  async function syncLog(sk: Uint8Array, s: State) {
    await shorten(s);
    const before = known.get(s);
    const after = written(s.log);
    await inParts(sk, s, s.log.filter((e) => before?.get(e.key) !== after.get(e.key)), (log) => ({ t: 'sync', log }));
    // As long as the full copies that still have them: one that is read later must not bring them back.
    await inParts(sk, s, [...(before?.keys() ?? [])].filter((key) => !after.has(key)), (removed) => ({ t: 'sync', removed, meant: true }), COPY_TTL);
    known.set(s, after);
    // After the entries: a badge you lost must not be found again in those just deleted.
    const had = knownKept.get(s);
    await inParts(sk, s, keptList(s).filter(([icon, ...k]) => had?.[icon]?.join() !== k.join()), (kept) => ({ t: 'diary', kept }), COPY_TTL);
    knownKept.set(s, { ...s.kept });
    await inParts(sk, s, (s.wearing ?? []).filter((w) => !knownWore.get(s)?.has(String(w))), (wore) => ({ t: 'diary', wore }), COPY_TTL);
    heardWore(s, s.wearing);
  }

  /** Everything at once, for a device that joins later. */
  async function snapshot(sk: Uint8Array, s: State) {
    await inParts(sk, s, keptList(s), (kept) => ({ t: 'diary', kept }), COPY_TTL);
    await inParts(sk, s, s.wearing ?? [], (wore) => ({ t: 'diary', wore }), COPY_TTL);
    await inParts(sk, s, s.log, (log) => ({ t: 'diary', log: pack(log) }), COPY_TTL);
    const own = (await extras?.get()) || undefined;
    await toMyDevices(sk, s, { t: 'sync', phones: s.phones, extras: own }, COPY_TTL);
    s.snapshotAt = Date.now();
    // Not on every occasion: an earlier version in another tab writes it again and then sends its whole diary.
    delete s.synced;
  }

  /** Own encrypted copy of the friend list, so a restored account gets its friends back. */
  async function backUp(sk: Uint8Array, s: State) {
    const { name, ageOk, secret, friends, avatar, hideHistory, badges, keepCode, tokens, myTokens } = s;
    s.backupAt = Date.now();
    await send(sk, s, getPublicKey(sk), { t: 'backup', data: { name, ageOk, secret, friends, avatar, hideHistory, badges, keepCode, tokens, myTokens } }, COPY_TTL);
  }

  const sharedHistory = (s: State): Shared[] =>
    s.hideHistory ? [] : s.log.filter((e) => !e.test).slice(-50).map(({ key, drink, place, position, at, until, with: company }) => {
      // Ten at most: one message must stay below 64 KB.
      const tags = company.filter((pk) => sharesHistory(s, pk)).slice(0, 10).map(tagOf);
      return { key, drink, place, position, at, until, ...(tags.length && { with: tags }) };
    });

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
      const want = s.notifyOf?.[pk] && wishes(s.notifyOf[pk]);
      const last = s.rung?.[pk];
      if (silenced(want?.off, note.kind)) return false;
      // Taking back only makes sense for somebody who heard of it.
      if (note.kind === 'retract') return !want || (last?.drink === note.drink && note.at - last.at < MAX_HOURS * HOUR);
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
    return whenSent(call);
  };

  /** A reminder an hour before a plan, to your own devices; held by the forwarder until it is due. Best effort. */
  const remind = (s: State, key: string, on: boolean) => {
    const m = s.meetups?.[key];
    const tokens = s.myTokens ?? [];
    if (!m || !tokens.length) return;
    if (on && silenced(s.notify?.off, 'reminder')) return;
    const deliverAt = m.startsAt - HOUR;
    if (on && deliverAt < Date.now() + 60_000) return;
    const note = { kind: 'reminder' as const, from: m.host, name: m.mine ? s.name : m.hostName, drink: m.title, place: m.place, at: m.startsAt, key, deliverAt, ...(!on && { cancel: true }) };
    push?.(tokens, polite(note))?.catch?.(() => {});
  };

  /** What this friend is told: your wishes for everybody plus what you switched off for them alone. */
  const wishesFor = (s: State, pk: string) => ({ t: 'notify' as const, ...wishes({ ...s.notify, off: [...wishes(s.notify ?? {}).off ?? [], ...(s.mutes?.[pk] ?? [])] }) });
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

  return { toMyDevices, loadToChange, heard, heardKept, heardWore, reached, deleteOwn, syncLog, snapshot, backUp, tell, shareHistory, wake, remind, tellWishes, introduce, drop };
}
