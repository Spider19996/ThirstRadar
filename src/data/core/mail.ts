// SPDX-License-Identifier: GPL-3.0-or-later
// Fetching from the relays, listening to them, and their state.
import { HOUR, BACKUP_EVERY, FULL_EVERY, OVERLAP, PAGES, SEEN, READ_OUT, shortName, WRAP, toHex, now } from './consts.ts';
import type { Options, Saved, Outbox, Outgoing, Apply } from './context.ts';
import { createCopying } from './copying.ts';
import { mailbox } from './invite.ts';
import { empty, countJoined, text } from './state.ts';
import { KNOWN, type State } from './types.ts';
import { unwrap } from './wire.ts';
import type { Api } from '../types.ts';
import { t } from '../../lib/i18n.ts';
import { linkTogether } from '../../lib/together.ts';
import { SimplePool } from 'nostr-tools/pool';
import { getPublicKey, type Event } from 'nostr-tools/pure';

export function createMail(o: Options & { pool: SimplePool; apply: Apply } & Saved & Outbox & Outgoing) {
  const { keyStore, data, defaultRelays, oldRelays, reuseMs, pool, apply, queued, secretKey, load, loadToChange, save, publishProfile, refused, reasons, pump, syncLog, snapshot, backUp } = o;
  let readFrom = [...defaultRelays, ...oldRelays];
  /** Those no longer in use drop out once everything on them has been on the others for a while. */
  const stillRead = (s: State) => [...defaultRelays, ...oldRelays.filter((url) => !s.readOut?.[url] || Date.now() - s.readOut[url] < READ_OUT)];
  const { holds, spent, young, spread, leftOn } = createCopying({ ...o, round: () => round, readFrom: () => readFrom });
  let syncedAt = 0;
  const synced = new Set<() => void>();
  let again = false;
  /** The look into the mailboxes that is under way; settles once its news is in. */
  let looking: Promise<void> | undefined;
  /** Whether the mailboxes have been looked into since the app was opened or came back. */
  let looked = false;
  /** How long each relay took to answer last time, in ms. */
  const speed = new Map<string, number>();
  /** Relays that did not answer the last time they were asked. */
  const down = new Map<string, { since: number; times: number }>();
  /** Relays that did, since the app was opened or came back. */
  const up = new Set<string>();
  /** Goes up when the app comes back: what was asked before no longer counts as looked. */
  let round = 0;
  let fullAt = 0;
  /** Whose turn it is for the next whole look. */
  let turn = Math.floor(Math.random() * readFrom.length);
  let askedAll = false;
  /** Old messages that were listed but not acted on; from now on they count as seen. */
  const skipped = new Set<string>();

  function refresh(sk: Uint8Array): Promise<void> {
    if (looking) {
      again = true;
      return looking;
    }
    const mine = round;
    const me = getPublicKey(sk);
    /** Fetched outside the queue: whatever you do meanwhile does not wait for the mailboxes. */
    const look = async (full: boolean) => {
      const s = await load();
      const since = full ? undefined : s.mailAt;
      const at = now();
      readFrom = stillRead(s);
      for (const url of oldRelays) if (!readFrom.includes(url)) holds.delete(url);
      // Once after the relays changed all of them are asked, to bring the new ones what they lack.
      const everyone = full && !askedAll && (s.spreadOver !== readFrom.join() || readFrom.some((url) => oldRelays.includes(url) && !s.readOut?.[url])) && Date.now() - (s.spreadTried ?? 0) > 4 * HOUR;
      if (everyone || !(full || since)) askedAll = true;
      const { events, answered, all } = await fetchMail(me, new Set(s.postsRead ? s.seen : []), since, full, everyone, !s.seen.length);
      if (!since) all.then(() => spread(me, mine)).catch(console.warn);
      await queued(async () => {
        // Signed out or switched in the meantime: nothing to fetch for.
        if ((await keyStore.get()) !== toHex(sk)) return;
        await sync(sk, [...events, ...take()], answered ? at : undefined);
        if (everyone) {
          // One that is gone for good must not make every start a long one.
          const after = await load();
          after.spreadTried = Date.now();
          await save(after);
        }
        if (!since && answered) fullAt = Date.now();
      });
      if (mine === round) looked = true;
      synced.forEach((l) => l());
    };
    looking = look(false).catch(console.warn).then(() => void (looking = undefined));
    const first = looking;
    first
      .then(pump)
      // The rest of the mailbox, once the news is on the screen.
      .then(() => (Date.now() - fullAt >= FULL_EVERY && !looking ? (looking = look(true).catch(console.warn).then(() => void (looking = undefined))) : undefined))
      .catch(console.warn)
      .finally(() => {
        listen().catch(console.warn);
        // News arrived while the answer was on its way.
        if (again) {
          again = false;
          refresh(sk);
        } else deliver(sk);
      });
    return first;
  }

  // Relays tell at once when something new arrives, so nobody waits for the next look.
  const live = new Map<string, { close: () => void }>();
  const arrived = new Map<string, Event>();
  let soon: ReturnType<typeof setTimeout> | undefined;
  const take = () => {
    const events = [...arrived.values()];
    arrived.clear();
    return events;
  };
  let liveFor = '';
  /** What arrived by itself is there already: no need to ask for it again. */
  function deliver(sk: Uint8Array) {
    clearTimeout(soon);
    // During a look it is taken along at the end, so that everything stays in order.
    if (!arrived.size || looking) return;
    soon = setTimeout(() => {
      if (looking) return;
      if (!syncedAt) return void refresh(sk);
      queued(async () => {
        if ((await keyStore.get()) !== toHex(sk)) return;
        await sync(sk, take());
        synced.forEach((l) => l());
      }).then(pump).catch(console.warn);
    }, 200);
  }
  /** Also called after every look, because a relay that hung up tells nothing any more. */
  async function listen() {
    const sk = await secretKey();
    if (!sk || !reuseMs || !synced.size) return;
    const me = getPublicKey(sk);
    if (liveFor !== me) hangUp();
    liveFor = me;
    for (const url of readFrom) {
      if (live.has(url)) continue;
      let sub: { close: () => void } | undefined;
      let ended = false;
      const entry = { close: () => { ended = true; sub?.close(); } };
      const over = () => { if (live.get(url) === entry) live.delete(url); };
      live.set(url, entry);
      pool.ensureRelay(url, { connectionTimeout: 4000 }).then((relay) => {
        if (ended) return;
        sub = relay.subscribe([{ kinds: [WRAP], '#p': [me], limit: 0 }], {
          alreadyHaveEvent: (id) => arrived.has(id),
          onevent: (event) => {
            arrived.set(event.id, event);
            deliver(sk);
          },
          onclose: over,
        });
      }).catch(over);
    }
  }
  const hangUp = () => {
    const open = [...live.values()];
    live.clear();
    open.forEach((sub) => sub.close());
  };

  /**
   * The stored mail that is not in `have`: known messages are neither checked nor read again.
   * With `since` only what is newer. Takes what the first relay has and what others add shortly after.
   * `again`: the whole mailbox is large, so two relays do for one more look, others the next time.
   */
  async function fetchMail(me: string, have = new Set<string>(), since?: number, again = false, everyone = false, first = false): Promise<{ events: Event[]; answered: boolean; all: Promise<unknown> }> {
    const filter = { kinds: [WRAP], '#p': [me], limit: 500, ...(since && { since: since - OVERLAP }) };
    if (!reuseMs) return { events: await pool.querySync(readFrom, filter, { maxWait: 4000 }), answered: true, all: Promise.resolve() };
    const mine = round;
    let all: Promise<unknown> = Promise.resolve();
    const found = new Map<string, Event>();
    let answered = false;
    const asked = again && !everyone ? [...new Set([0, 1].map(() => readFrom[turn++ % readFrom.length]))] : readFrom;
    await new Promise<void>((done) => {
      let open = asked.length;
      let grace: ReturnType<typeof setTimeout> | undefined;
      const ask = async (url: string) => {
        const relay = await pool.ensureRelay(url, { connectionTimeout: 4000 });
        const ids = new Set<string>();
        const at = now();
        const asked = Date.now();
        let until: number | undefined;
        let whole = false;
        // A relay hands out 500 at most, the newest first. For the whole mailbox the older ones are asked for in turn.
        for (let page = 0; page < PAGES && !whole; page++) {
          let ok = false;
          let count = 0;
          let news = 0;
          let oldest = until ?? Infinity;
          // On a device already in use, what is older than the first page is listed but not acted on:
          // a "friend removed" from long ago must not undo what came after it.
          const listOnly = page > 0 && !first;
          await new Promise<void>((end) => {
            const silent = setTimeout(() => sub.close(), 4000);
            const sub = relay.subscribe([{ ...filter, ...(until && { until }) }], {
              alreadyHaveEvent: (id) => {
                count++;
                if (!ids.has(id)) news++;
                ids.add(id);
                if (listOnly && !have.has(id) && !found.has(id)) skipped.add(id);
                // Now and then one is read all the same, to know how far back this page goes.
                return (listOnly || have.has(id) || found.has(id)) && (!!since || count % 20 > 0);
              },
              onevent: (event) => {
                oldest = Math.min(oldest, event.created_at);
                if (!listOnly && !have.has(event.id)) found.set(event.id, event);
              },
              oneose: () => {
                ok = true;
                sub.close();
              },
              onclose: () => {
                clearTimeout(silent);
                end();
              },
              // Longer than `silent`: running out of time is not an answer.
              eoseTimeout: 10_000,
            });
          });
          if (!ok) throw new Error('no answer');
          if (!page) speed.set(url, Date.now() - asked);
          whole = !!since || count < 100 || !news || oldest === until;
          until = oldest;
        }
        answered = true;
        if (!since && mine === round) holds.set(url, { ids, at, whole });
        // The very first look needs everything there is: one relay alone may have lost or refused some.
        if (since || (again && ids.size)) grace ??= setTimeout(done, since ? 250 : 500);
      };
      all = Promise.all(asked.map((url) =>
        ask(url).then(() => { down.delete(url); up.add(url); }, () => {
          up.delete(url);
          // Counted from the first failure on; the interval between looks makes several of them.
          const before = down.get(url);
          down.set(url, { since: before?.since ?? Date.now(), times: (before?.times ?? 0) + 1 });
        }).then(() => {
          if (--open) return;
          clearTimeout(grace);
          done();
        })));
    });
    return { events: [...found.values()], answered, all };
  }

  /** `at`: when the mailboxes were asked for all this, if one answered. */
  async function sync(sk: Uint8Array, fetched?: Event[], at?: number) {
    const me = getPublicKey(sk);
    if (!fetched) {
      const stored = await load();
      at = now();
      const mail = await fetchMail(me, new Set(stored.postsRead ? stored.seen : []), undefined, false, false, !stored.seen.length);
      fetched = mail.events;
      if (!mail.answered) at = undefined;
    }
    const events = fetched;
    const s = await loadToChange();
    const keys = new Map<string, Uint8Array>();
    const seen = new Set(s.seen);
    // Older than everything else, so they are the first to be forgotten.
    const old = [...skipped].filter((id) => !seen.has(id));
    skipped.clear();
    for (const id of old) seen.add(id);
    s.seen = [...old, ...s.seen];
    const fresh = events
      .filter((e) => !seen.has(e.id))
      .map((e) => ({ id: e.id, opened: unwrap(e, sk, keys) }))
      // Backups first (they bring the friend list), then in the order of sending.
      .sort((a, b) =>
        Number(b.opened?.message.t === 'backup') - Number(a.opened?.message.t === 'backup') ||
        (a.opened?.message.at ?? 0) - (b.opened?.message.at ?? 0) ||
        Number(b.opened?.message.t === 'accept') - Number(a.opened?.message.t === 'accept'));
    let contactsChanged = false;
    const code = s.secret;
    // Versions before the feed read pictures as nothing and marked them read; once, they are read again.
    if (!s.postsRead) {
      const again = events
        .filter((e) => seen.has(e.id))
        .map((e) => unwrap(e, sk))
        .filter((o) => o?.message.t === 'post' || o?.message.t === 'unpost')
        .sort((a, b) => a!.message.at - b!.message.at);
      for (const o of again) await apply(sk, s, o!.from, o!.message);
      s.postsRead = true;
    }
    for (const { id, opened } of fresh) {
      if (opened && !(opened.message.t in KNOWN)) continue;
      if (opened) {
        await apply(sk, s, opened.from, opened.message);
        contactsChanged ||= ['request', 'accept', 'remove'].includes(opened.message.t);
      }
      s.seen.push(id);
    }
    s.seen = s.seen.slice(-SEEN);
    // Not before: a message can be older than the last look.
    if (at) s.mailAt = at;
    for (const [key, m] of Object.entries(s.meetups ?? {})) if (m.startsAt < Date.now() - 6 * HOUR) delete s.meetups![key];
    for (const [key, c] of Object.entries(s.checkins)) if (Date.parse(c.expiresAt) <= Date.now()) delete s.checkins[key];
    if (contactsChanged) await backUp(sk, s);
    // A missed refresh is made up for next time.
    else if (s.name && Date.now() - s.backupAt > BACKUP_EVERY) await backUp(sk, s).catch(() => {});
    if (s.name && Date.now() - (s.snapshotAt ?? 0) > BACKUP_EVERY) await snapshot(sk, s).catch(() => {});
    if (s.signedOut) {
      // Another of your devices signed this one out.
      await keyStore.set('');
      await data.set('');
      await publishProfile();
      return empty();
    }
    countJoined(s, me);
    linkTogether(s.log, s.histories);
    await syncLog(sk, s).catch(() => {});
    await save(s);
    syncedAt = Date.now();
    if (s.secret !== code) await publishProfile();
    return s;
  }

  /** The full code behind a short one. */
  async function lookUp(short: string) {
    const key = await mailbox(short);
    const events = await pool.querySync(readFrom, { kinds: [WRAP], '#p': [getPublicKey(key)] }, { maxWait: 4000 });
    for (const event of events) {
      const opened = unwrap(event, key);
      if (opened?.from === getPublicKey(key) && opened.message.t === 'invite') return text(opened.message.code, 200);
    }
    throw new Error(t('Diesen Code gibt es nicht oder er ist abgelaufen. Lass dir den aktuellen schicken.'));
  }

  /** A new key has no mail to wait for. */
  const startFresh = () => {
    syncedAt = Date.now();
    looked = true;
  };
  const markLooked = () => void (looked = true);

  const connection = {
    async myPictures() {
      const s = await load();
      return [...Object.values(s.posts ?? {}).filter((p) => !(p.from in s.friends)).sort((a, b) => b.at - a.at).map((p) => p.picture), ...(s.avatarBig ? [s.avatarBig] : [])];
    },
    onSynced(cb) {
      synced.add(cb);
      listen().catch(console.warn);
      return () => {
        synced.delete(cb);
        if (!synced.size) hangUp();
      };
    },
    looked: () => looked || !reuseMs,
    relays: () =>
      defaultRelays.map((url) => {
        const failing = down.get(url);
        return { name: url.replace(/^wss?:\/\//, ''), downFor: failing && failing.times > 1 ? Date.now() - failing.since : 0, answers: up.has(url) };
      }),
    async relayReport() {
      const all = new Set([...holds.values()].flatMap(({ ids }) => [...ids]));
      const listed = defaultRelays.flatMap((url) => holds.get(url) ?? []).filter(({ whole }) => whole);
      const { readOut } = await load();
      return {
        messages: all.size,
        single: listed.length < 2 ? 0 : [...all].filter((id) => !spent.has(id) && listed.filter(({ ids }) => ids.has(id)).length < 2).length,
        waiting: (await load()).outbox?.length ?? 0,
        dropped: oldRelays.filter((url) => !readFrom.includes(url)).map(shortName),
        relays: readFrom.map((url) => {
          const list = holds.get(url);
          const no = [...refused].filter((r) => r.startsWith(`${url} `)).map((r) => r.slice(url.length + 1));
          return {
            name: shortName(url),
            readOnly: !defaultRelays.includes(url),
            connected: !!live.get(url) && !down.has(url),
            ms: speed.get(url),
            downSince: down.get(url)?.since,
            held: list?.ids.size,
            missing: list && [...all].filter((id) => !list.ids.has(id) && !spent.has(id) && !no.includes(id)).length,
            listedAt: list && list.at * 1000,
            refused: no.length,
            reason: reasons.get(url),
            left: !defaultRelays.includes(url) && list?.whole ? leftOn(url).length : undefined,
            until: !defaultRelays.includes(url) && readOut?.[url] ? readOut[url] + READ_OUT : undefined,
          };
        }),
      };
    },
    async checkRelays() {
      const sk = await secretKey();
      if (!sk) return;
      const me = getPublicKey(sk);
      // Looking at something else for a moment starts all connections anew, so it begins again.
      for (let tries = 0; tries < 3; tries++) {
        const mine = round;
        const { all } = await fetchMail(me, new Set((await load()).seen), undefined, true, true);
        await all;
        await spread(me, mine);
        if (mine === round || !(await secretKey())) break;
      }
      // What was new among it is shown the usual way.
      await refresh(sk);
    },
    dropRelay: (name) =>
      queued(async () => {
        const url = oldRelays.find((u) => shortName(u) === name);
        const s = await load();
        if (!url || !s.readOut?.[url] || leftOn(url).length) return false;
        s.readOut[url] = Date.now() - READ_OUT;
        await save(s);
        readFrom = stillRead(s);
        holds.delete(url);
        live.get(url)?.close();
        live.delete(url);
        return true;
      }),
    readRelay: (name) =>
      queued(async () => {
        const url = oldRelays.find((u) => shortName(u) === name);
        const s = await load();
        if (!url || readFrom.includes(url)) return;
        delete s.readOut?.[url];
        await save(s);
        readFrom = stillRead(s);
      }),
    async resume() {
      round++;
      looked = false;
      down.clear();
      up.clear();
      fullAt = 0;
      holds.clear();
      young.clear();
      skipped.clear();
      askedAll = false;
      // While the app was away its connections died without anybody noticing.
      hangUp();
      pool.close(readFrom);
      synced.forEach((l) => l());
      const sk = await secretKey();
      if (sk) await refresh(sk);
    },
  } satisfies Partial<Api>;

  return { connection, sync, refresh, lookUp, startFresh, markLooked, syncedAt: () => syncedAt };
}
