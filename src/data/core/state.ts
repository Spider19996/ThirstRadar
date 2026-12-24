// SPDX-License-Identifier: GPL-3.0-or-later
// Changes to the stored state that need neither relays nor keys.
import { HOUR, MAX_HOURS, random } from './consts.ts';
import type { Wearing } from '../../lib/refine.ts';
import type { Kept, State } from './types.ts';
import { tidyOff, type Picture, type RsvpKind, type Checkin, type Position, type NotifyWishes } from '../types.ts';
import { BADGE_ICONS } from '../../lib/badges.ts';
import { clean } from '../../lib/badwords.ts';
import { checkPicture } from '../../lib/blossom.ts';
import { t } from '../../lib/i18n.ts';
import { isHere } from '../../lib/together.ts';

export const empty = (): State => ({
  name: '', ageOk: false, secret: random(10), friends: {}, checkins: {}, seen: [], backupAt: 0, log: [], phones: {}, avatars: {}, worn: {}, histories: {},
});
/**
 * Asking to join ("do you always drink alone?") only shows interest. It counts as drinking together once
 * whoever asked has logged a drink of their own there while the other check-in is running.
 */
export function countJoined(s: State, me: string) {
  const running = Object.values(s.checkins).filter((c) => Date.parse(c.expiresAt) > Date.now());
  for (const c of running)
    for (const r of c.responses) {
      if (r.kind !== 'coming' || (c.userId !== me && r.userId !== me)) continue;
      const own = running.find((o) => o.userId === r.userId && o.id !== c.id && isHere(o, c));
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

/** Entries can be added for the past: the newest is the last, not the one added last. */
export const inOrder = (s: State) => void s.log.sort((a, b) => a.at - b.at);

/** Notes that a badge is yours since then, or with 0 that it no longer is. */
export function note(s: State, icon: string, since: number) {
  s.kept ??= {};
  // Later than the last note, also where the clock of another device was ahead.
  s.kept[icon] = [Math.max(Date.now(), (s.kept[icon]?.[0] ?? 0) + 1), since];
}
/** What another of your devices noted. In whatever order the notes arrive, all devices agree on which badges are yours. */
export function takeKept(s: State, list: [icon: string, ...Kept][]) {
  s.kept ??= {};
  for (const [icon, noted, since] of list) {
    if (!BADGE_ICONS.has(icon) || !Number.isFinite(noted) || !Number.isFinite(since)) continue;
    const mine = s.kept[icon];
    const later: Kept = mine && mine[0] >= noted ? mine : [noted, since];
    // Both have it: since the earlier day.
    s.kept[icon] = mine?.[1] && since && later[1] ? [later[0], Math.min(mine[1], since)] : later;
  }
}

/** Notes what you wear from now on, unless it is the same. */
export function noteWearing(s: State) {
  const icon = s.badges?.[0] ?? '';
  const last = s.wearing?.at(-1);
  if ((last?.[1] ?? '') !== icon) s.wearing = [...(s.wearing ?? []), [Math.max(Date.now(), (last?.[0] ?? 0) + 1), icon]];
}
/** What you put on or took off on another of your devices: together it is one story, the same on all of them. */
export function takeWearing(s: State, list: Wearing) {
  const all = new Map((s.wearing ?? []).map((w) => [w.join(), w]));
  for (const [at, icon] of list) if (Number.isFinite(at) && (icon === '' || BADGE_ICONS.has(icon))) all.set(`${at},${icon}`, [at, icon]);
  s.wearing = [...all.values()].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
}

/** A yes makes them one of the party, a no stays visible to them only. */
export function decided(c: Checkin | undefined, user: string, name: string, ok: boolean, at: number) {
  if (c) c.responses = [...c.responses.filter((r) => r.userId !== user), { userId: user, name, kind: ok ? 'coming' : 'declined', at }];
}

export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
/** `noMood` is how earlier versions switched off moods. */
export const wishes = (v: Partial<NotifyWishes> & { noMood?: boolean }): NotifyWishes => ({
  noFree: v.noFree === true, everyMinutes: Math.min(Math.max(Number(v.everyMinutes) || 0, 0), 24 * 60), oncePerPlace: v.oncePerPlace === true,
  off: tidyOff([...(Array.isArray(v.off) ? v.off : []), ...(v.noMood ? ['mood'] : [])]),
});
export const MAX_MEETUPS = 40;
export const KINDS = ['yes', 'maybe', 'no'];
/** Takes a plan from a message, or nothing if it makes no sense. */
export function takeMeetup(s: State, host: string, hostName: string, m: { id: string; title: string; place?: string; position?: Position; startsAt: number }, mine = false) {
  const startsAt = Number(m.startsAt);
  const title = clean(text(m.title, 60)).trim();
  if (!title || !(startsAt > Date.now() - 6 * HOUR) || startsAt > Date.now() + 366 * 24 * HOUR) return;
  const key = `${host}:${text(m.id, 40)}`;
  const known = s.meetups?.[key];
  (s.meetups ??= {})[key] = { id: text(m.id, 40), host, hostName, title, place: m.place ? clean(text(m.place, 60)) : undefined, position: place(m.position), startsAt, rsvps: known?.rsvps ?? {}, ...(mine && { mine }), ...(known?.test && { test: true }) };
  const keys = Object.keys(s.meetups).sort((a, b) => s.meetups![a].startsAt - s.meetups![b].startsAt);
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_MEETUPS))) delete s.meetups[old];
}
export function takeRsvp(s: State, from: string, m: { id: string; host: string; kind: RsvpKind | 'none'; name: string }, mine = false) {
  const meetup = s.meetups?.[`${m.host}:${m.id}`];
  if (!meetup) return;
  if (m.kind === 'none') delete meetup.rsvps[from];
  else if (KINDS.includes(m.kind)) meetup.rsvps[from] = { name: clean(text(m.name, 40)) || t('Neuer Kontakt'), kind: m.kind, ...(mine && { mine }) };
}
export const feeling = (m: { emoji: unknown; until: unknown }) =>
  ({ emoji: text(m.emoji, 16), until: Math.min(Number(m.until) || 0, Date.now() + 24 * HOUR) });

/** How long it is shown that somebody left. */
export const GONE_FOR = HOUR;
/** `by` is the friend who says so; without one it is you. */
export function left(s: State, who: string, name: string, at: number, by?: string) {
  const was = s.gone?.[who];
  const entry = { name, at: Math.min(at, Date.now()), by: [...new Set([...(was?.by ?? []), ...(by ? [by] : [])])], mine: was?.mine || !by };
  const list = Object.entries({ ...s.gone, [who]: entry });
  s.gone = Object.fromEntries(list.filter(([, g]) => g.at > Date.now() - GONE_FOR).slice(-20));
}
/** Takes back what `by` said, or you. It stays while somebody else still says so. */
export function unleft(s: State, who: string, by?: string) {
  const g = s.gone?.[who];
  if (!g) return;
  if (by) g.by = g.by?.filter((pk) => pk !== by);
  else g.mine = false;
  if (!g.mine && !g.by?.length) delete s.gone![who];
}

export const emojiOf = (m: { emoji?: unknown }) => (text(m.emoji, 16) ? { emoji: text(m.emoji, 16) } : {});

export const lifetime = (hours: unknown) => (Math.min(Math.max(Number(hours) || 0, 0), MAX_HOURS) || 4) * HOUR;
export const every = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((i) => BADGE_ICONS.has(i)))] : []) as string[];
export const picture = (v: unknown) => (typeof v === 'string' && v.length <= 28_000 && /^[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);
/** At most this many posts are kept; the oldest give way. */
export const MAX_POSTS = 1000;
export const POST_TTL = 30 * 24 * 3600;
/** One message must stay below 64 KB. */
export const POSTS_PER_MESSAGE = 30;
export function takePost(s: State, from: string, m: { id: string; picture: Picture; caption?: string; at: number }) {
  const picture = checkPicture(m.picture);
  const id = text(m.id, 40);
  if (!picture || !id) return;
  const caption = clean(text(m.caption, 300)).trim() || undefined;
  (s.posts ??= {})[`${from}:${id}`] = { id, from, picture, caption, at: Math.min(Number(m.at) || Date.now(), Date.now()) };
  const keys = Object.keys(s.posts);
  if (keys.length > MAX_POSTS) for (const key of keys.sort((a, b) => s.posts![a].at - s.posts![b].at).slice(0, keys.length - MAX_POSTS)) delete s.posts[key];
}
export const place = (p?: Position) => {
  const lat = Number(p?.lat);
  const lng = Number(p?.lng);
  return p && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
};

export const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** A push address as browsers hand it out. */
export const sameDevice = (a: string, b: string) => a.split('#')[0] === b.split('#')[0];
export const isToken = (v: unknown): v is string => typeof v === 'string' && v.length <= 1000 && /^https:\/\/[^\s]+$/.test(v);

export const friendPubkeys = (s: State) => Object.keys(s.friends).filter((pk) => s.friends[pk].state === 'friend');
/** Stands for somebody in a shared history: enough to find them among one's own friends, too little to reach a stranger. */
export const tagOf = (pk: string) => pk.slice(0, 12);
/** Whoever keeps their own history to themselves is not named in anybody else's. */
export const sharesHistory = (s: State, pk: string) => !!s.histories[pk]?.entries.length;

export const rude = () => t('Bitte wähle einen anderen Namen, dieser enthält ein Schimpfwort.');
