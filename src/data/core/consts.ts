// SPDX-License-Identifier: GPL-3.0-or-later
// Limits, message kinds and small helpers.

export const HOUR = 3_600_000;
export const MAX_HOURS = 12;
export const MAX_INCOMING = 50;
/** The backup expires on the relays after a year, so it is written again long before. */
export const BACKUP_EVERY = 30 * 24 * HOUR;
/** How often the whole mailbox is looked through, for what a friend wrote offline and sent much later. */
export const FULL_EVERY = HOUR / 6;
/** Clocks differ, and a message may take a while to be sent. */
export const OVERLAP = 3600;
/** Changes between your devices only have to outlast the next full copy. */
export const CHANGES_TTL = 60 * 24 * 3600;
/** Full copies have to bring an account back that was not used for long. */
export const COPY_TTL = 365 * 24 * 3600;
/** So many bytes a message for your own devices may have, written as JSON twice: sealed and wrapped it must stay below 64 KB. */
export const ROOM = 28_000;
/** The diary keeps so many entries: more than a year with ten a day. */
export const MAX_LOG = 4000;
/** One entry more and it is cut down to these at once, so that not every new entry costs an old one. */
export const KEEP_LOG = 3800;
/** So many of the newest are stored as they are, the older ones packed. */
export const PLAIN_LOG = 500;
/** More than this never waits; the oldest give way. */
export const OUTBOX = 300;
/** So many relays must have taken a message before it leaves the outbox: one alone may lose it. */
export const COPIES = 2;
/** So many messages at most are copied from relay to relay at a time. */
export const SPREAD = 200;
/** So many times 500 messages are looked through at most. */
export const PAGES = 10;
/** Must be more than that, or old messages would be taken for new ones. */
export const SEEN = 6000;
/** What a relay answers when trying again is no use. */
export const FOR_GOOD = /^(blocked|invalid|pow|restricted|auth-required):|too (old|early)/i;
/** What it answers when a message is too old for it: then all older ones are as well. */
export const TOO_OLD = /too (old|early)/i;
/** So long a relay no longer in use is still read after everything on it was copied: a friend's app may be late to notice. */
export const READ_OUT = 14 * 24 * HOUR;
export const shortName = (url: string) => url.replace(/^wss?:\/\//, '');
/** So many times in a row a relay may hang up or keep silent while copying, before it is left alone until the next time. */
export const STRIKES = 4;
export const MAX_DEVICES = 5;
export const LINK = 'durstradar-link:';
export const INVITE_TTL = 14 * 24 * 3600;
export const WRAP = 1059; // NIP-59 gift wrap
export const SEAL = 13;
export const RUMOR = 14;

export const random = (n: number) => {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => alphabet[b % 32]).join('');
};
export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
export const now = () => Math.floor(Date.now() / 1000);
