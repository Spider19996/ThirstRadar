// SPDX-License-Identifier: GPL-3.0-or-later
// Sending: messages wait here until enough relays have them.
import { OUTBOX, COPIES, FOR_GOOD, TOO_OLD, now } from './consts.ts';
import type { Options, Saved } from './context.ts';
import type { Body, State } from './types.ts';
import { wrap } from './wire.ts';
import { t } from '../../lib/i18n.ts';
import { SimplePool } from 'nostr-tools/pool';
import type { Event } from 'nostr-tools/pure';

export function createOutbox(o: Options & { pool: SimplePool } & Saved) {
  const { defaultRelays, reuseMs, pool, queued, load, save } = o;
  /** Who took a message that is still in the outbox, by its id. */
  const taken = new Map<string, Set<string>>();
  /** `relay id` for what a relay will never take. */
  const refused = new Set<string>();
  /** What each relay last gave as the reason for not taking one. */
  const reasons = new Map<string, string>();
  /** From when on back a relay finds messages too old (seconds). */
  const tooOld = new Map<string, number>();
  const hand = async (url: string, event: Event) => {
    try {
      await pool.publish([url], event)[0];
      return true;
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      reasons.set(url, reason.slice(0, 120));
      if (FOR_GOOD.test(reason)) refused.add(`${url} ${event.id}`);
      if (TOO_OLD.test(reason)) tooOld.set(url, Math.max(tooOld.get(url) ?? 0, event.created_at));
      return false;
    }
  };
  /** To every relay that does not have it yet. True once enough have it, false while only one does; fails when none does. */
  async function publish(event: Event): Promise<boolean> {
    const have = taken.get(event.id) ?? new Set<string>();
    taken.set(event.id, have);
    const enough = () => have.size >= Math.min(COPIES, defaultRelays.length);
    const open = () => defaultRelays.filter((url) => !have.has(url) && !refused.has(`${url} ${event.id}`));
    await new Promise<void>((done) => {
      const urls = open();
      let left = urls.length;
      if (!left || enough()) return done();
      for (const url of urls)
        hand(url, event).then((ok) => {
          if (ok) have.add(url);
          // The second one gets a moment; the others go on by themselves.
          if (ok && have.size === 1) setTimeout(done, 1500);
          if (enough() || !--left) done();
        });
    });
    if (!have.size) {
      taken.delete(event.id);
      throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
    }
    const over = enough() || !open().length;
    if (over) taken.delete(event.id);
    return over;
  }
  // In the app messages wait in the outbox, so that nobody waits for a mailbox. What has to have
  // arrived before going on, such as before an account is deleted, is sent at once.
  let atOnce = !reuseMs;
  async function send(sk: Uint8Array, s: State, to: string, body: Body, ttl = 14 * 24 * 3600) {
    const event = wrap({ ...body, at: Date.now() }, sk, to, ttl);
    if (atOnce) await publish(event);
    else s.outbox = [...(s.outbox ?? []), event].slice(-OUTBOX);
    // A device must not apply its own messages to itself later on.
    s.seen.push(event.id);
  }

  /** Rings that wait until what they announce is in the mailbox. */
  let rings: (() => unknown)[] = [];
  let pumping = false;
  /** Empties the outbox, in order. What too few mailboxes take stays for the next time. */
  async function pump() {
    if (pumping || !reuseMs) return;
    pumping = true;
    try {
      for (;;) {
        const waiting = (await load()).outbox ?? [];
        const done = new Set<string>();
        // One that no mailbox takes must not hold back the rest; three in a row means offline.
        let failed = 0;
        for (const event of waiting) {
          const expires = Number(event.tags.find((tag) => tag[0] === 'expiration')?.[1]);
          // A fractional expiration (older versions sent plans so) is refused by every relay and would block the outbox for good.
          if (expires && (expires < now() || !Number.isInteger(expires))) done.add(event.id);
          else {
            const over = await publish(event).catch(() => undefined);
            if (over) done.add(event.id);
            if (over !== undefined) failed = 0;
            else if (++failed === 3) break;
          }
        }
        if (done.size)
          await queued(async () => {
            const s = await load();
            s.outbox = s.outbox?.filter((event) => !done.has(event.id));
            await save(s);
          });
        // One copy is enough for the friend to find it; it stays here only to get a second one.
        if (waiting.some((event) => !done.has(event.id) && !taken.has(event.id))) return;
        if (done.size < waiting.length) break;
        if (!waiting.length) break;
      }
      rings.splice(0).forEach((ring) => ring());
    } finally {
      pumping = false;
    }
  }

  /** A notification waits for its message. */
  const whenSent = (call: () => unknown) => {
    if (atOnce) return call();
    rings.push(call);
  };
  const setAtOnce = (on: boolean) => void (atOnce = on);

  return { hand, refused, reasons, tooOld, send, pump, whenSent, setAtOnce };
}
