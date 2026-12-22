// SPDX-License-Identifier: GPL-3.0-or-later
import { random } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { POST_TTL, takePost, text, friendPubkeys } from '../core/state.ts';
import type { Post, Api } from '../types.ts';
import { clean } from '../../lib/badwords.ts';
import { checkPicture } from '../../lib/blossom.ts';
import { t } from '../../lib/i18n.ts';
import { getPublicKey } from 'nostr-tools/pure';

export function feedApi(o: Core) {
  const { quiet, send, toMyDevices, tell, wake, act, read } = o;
  return {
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
  } satisfies Partial<Api>;
}
