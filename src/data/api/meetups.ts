// SPDX-License-Identifier: GPL-3.0-or-later
import { HOUR, random } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { takeMeetup, takeRsvp, place, text, friendPubkeys } from '../core/state.ts';
import type { Meetup, Api } from '../types.ts';
import { clean } from '../../lib/badwords.ts';
import { t } from '../../lib/i18n.ts';
import { getPublicKey } from 'nostr-tools/pure';

export function meetupsApi(o: Core) {
  const { quiet, send, toMyDevices, tell, wake, remind, act, read } = o;
  return {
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
  } satisfies Partial<Api>;
}
