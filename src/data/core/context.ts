// SPDX-License-Identifier: GPL-3.0-or-later
import { createAccess } from './access.ts';
import { createIncoming } from './incoming.ts';
import { createMail } from './mail.ts';
import { createOutbox } from './outbox.ts';
import { createOutgoing } from './outgoing.ts';
import { createStore } from './store.ts';
import type { Store } from './types.ts';
import type { PushNote } from '../push.ts';
import type { Position } from '../types.ts';
import { SimplePool } from 'nostr-tools/pool';

/** What the factory was given, as its parts see it. */
export type Options = {
  keyStore: Store; data: Store; defaultRelays: string[]; oldRelays: string[];
  extras?: Store; quiet?: () => Promise<boolean>; reuseMs?: number; push?: (tokens: string[], note: PushNote) => Promise<void>;
  badgeFacts?: () => Promise<{ home: Position | null; strong: string[] }>;
};
export type Saved = ReturnType<typeof createStore>;
export type Outbox = ReturnType<typeof createOutbox>;
export type Outgoing = ReturnType<typeof createOutgoing>;
export type Apply = ReturnType<typeof createIncoming>['apply'];
export type Mail = ReturnType<typeof createMail>;
export type Access = ReturnType<typeof createAccess>;
/** Everything a part of the API can use. */
export type Core = Options & { pool: SimplePool } & Saved & Outbox & Outgoing & Mail & Access;
