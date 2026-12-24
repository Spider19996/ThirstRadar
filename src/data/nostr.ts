// SPDX-License-Identifier: GPL-3.0-or-later
// No server of our own: every message is encrypted for one recipient and parked on Nostr relays.
// The state (friends, check-ins) lives only on the device and is rebuilt from those messages.
// Here the parts are put together: core/ carries the messages, api/ is what the screens call.
import { accountApi } from './api/account.ts';
import { checkinsApi } from './api/checkins.ts';
import { diaryApi } from './api/diary.ts';
import { feedApi } from './api/feed.ts';
import { friendsApi } from './api/friends.ts';
import { meetupsApi } from './api/meetups.ts';
import { socialApi } from './api/social.ts';
import { createAccess } from './core/access.ts';
import type { Options, Core } from './core/context.ts';
import { createIncoming } from './core/incoming.ts';
import { createMail } from './core/mail.ts';
import { createOutbox } from './core/outbox.ts';
import { createOutgoing } from './core/outgoing.ts';
import { createStore } from './core/store.ts';
import type { Store } from './core/types.ts';
import type { PushNote } from './push.ts';
import type { Api } from './types.ts';
import { SimplePool } from 'nostr-tools/pool';

export { createLink, findShortCode } from './core/invite.ts';
export type { Store } from './core/types.ts';

export function createNostrApi({ keyStore, data, defaultRelays, oldRelays = [], push, extras, quiet, reuseMs, badgeFacts }: {
  keyStore: Store; data: Store; defaultRelays: string[];
  /** No longer written to, but still read, so that nothing left there is lost. */
  oldRelays?: string[];
  /** Settings kept outside the account's state that your other devices should have too. */
  extras?: Store;
  /** Test mode: check-ins, moods and entries stay on your own devices. */
  quiet?: () => Promise<boolean>;
  /**
   * Screens are answered from what is stored, and the relays are asked behind their back at most
   * this often. Without it every question waits for the relays.
   */
  reuseMs?: number;
  push?: (tokens: string[], note: PushNote) => Promise<void>;
  /** What the badges for the diary depend on besides it: where home is, and which of your own drinks have alcohol. */
  badgeFacts?: Options['badgeFacts'];
}): Api {
  const options: Options = { keyStore, data, defaultRelays, oldRelays, extras, quiet, reuseMs, push, badgeFacts };
  const pool = new SimplePool();
  const saved = createStore(options);
  const base = { ...options, ...saved, pool };
  const outbox = createOutbox(base);
  const outgoing = createOutgoing({ ...base, ...outbox });
  const { apply } = createIncoming({ ...base, ...outbox, ...outgoing });
  const mail = createMail({ ...base, ...outbox, ...outgoing, apply });
  const access = createAccess({ ...base, ...outbox, ...outgoing, ...mail });
  const core: Core = { ...base, ...outbox, ...outgoing, ...mail, ...access };

  return {
    ...mail.connection,
    ...accountApi(core),
    ...friendsApi(core),
    ...diaryApi(core),
    ...feedApi(core),
    ...checkinsApi(core),
    ...meetupsApi(core),
    ...socialApi(core),
  };
}
