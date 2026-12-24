// SPDX-License-Identifier: GPL-3.0-or-later
// How the API reads and changes the state.
import type { Options, Saved, Outbox, Outgoing, Mail } from './context.ts';
import { empty } from './state.ts';
import type { State } from './types.ts';
import { t } from '../../lib/i18n.ts';

export function createAccess(o: Options & Saved & Outbox & Outgoing & Mail) {
  const { reuseMs, queued, secretKey, load, loadToChange, save, pump, setAtOnce, syncLog, sync, refresh, syncedAt } = o;
  /**
   * Changes and persists. In the app it works on what is stored, once that has been brought up to date
   * after starting; the mailboxes are written to and read behind its back. With `direct` everything has
   * been fetched and sent when it returns.
   */
  const act = async (fn: (sk: Uint8Array, s: State) => Promise<void> | void, direct = false) => {
    if (reuseMs && !direct && !syncedAt()) {
      // Waited for here and not in the queue: the screens show what is stored in the meantime.
      const sk = await secretKey();
      if (sk) await refresh(sk);
    }
    await queued(async () => {
      const sk = await secretKey();
      if (!sk) throw new Error(t('Nicht angemeldet'));
      const s = !direct && reuseMs && syncedAt() ? await loadToChange() : await sync(sk);
      setAtOnce(direct || !reuseMs);
      try {
        await fn(sk, s);
        await syncLog(sk, s).catch(() => {});
      } finally {
        setAtOnce(!reuseMs);
      }
      await save(s);
    });
    if (!reuseMs) return;
    pump().catch(console.warn);
    const sk = await secretKey();
    if (sk && Date.now() - syncedAt() >= reuseMs) refresh(sk);
  };
  // Signed out there is simply nothing to see: a screen may still be refreshing at that moment.
  const read = <T>(fn: (s: State) => T) =>
    queued(async () => {
      const sk = await secretKey();
      if (!sk) return fn(empty());
      if (!reuseMs) return fn(await sync(sk));
      if (Date.now() - syncedAt() >= reuseMs) refresh(sk);
      return fn(await load());
    });

  return { act, read };
}
