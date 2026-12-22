// SPDX-License-Identifier: GPL-3.0-or-later
// Copying between relays what one has and another lacks.
import { COPIES, SPREAD, STRIKES, WRAP, now } from './consts.ts';
import type { Options, Saved, Outbox } from './context.ts';
import { SimplePool } from 'nostr-tools/pool';
import type { Event } from 'nostr-tools/pure';

export function createCopying(o: Options & { pool: SimplePool; round: () => number; readFrom: () => string[] } & Saved & Outbox) {
  const { defaultRelays, oldRelays, pool, round, readFrom, queued, load, save, hand, refused, tooOld } = o;
  /** What each relay holds of your mailbox, as last listed in full. */
  const holds = new Map<string, { ids: Set<string>; at: number; whole: boolean }>();
  /** The copying that is under way. */
  let spreading: Promise<unknown> | undefined;
  /** Messages that need no copying: run out, or not for you. */
  const spent = new Set<string>();
  /** Too fresh when last seen to say that a relay lacks them. */
  const young = new Set<string>();
  /** Which relays in use lack a message that some relay has, and who has it. */
  function lacking() {
    const found = new Map<string, { from: string[]; to: string[] }>();
    for (const { ids } of holds.values())
      for (const id of ids) {
        if (found.has(id) || spent.has(id)) continue;
        const to = defaultRelays.filter((url) => holds.get(url)?.whole && !holds.get(url)!.ids.has(id) && !refused.has(`${url} ${id}`));
        if (to.length) found.set(id, { from: [...holds].filter(([, held]) => held.ids.has(id)).map(([url]) => url), to });
      }
    return found;
  }
  /** The messages themselves. A relay that hangs up or gives only some is asked again after a moment, or another that has them. */
  async function collect(wanted: [string, { from: string[] }][]) {
    const events = new Map<string, Event>();
    for (let tries = 0; tries < 3 && events.size < wanted.length; tries++) {
      if (tries) await new Promise((done) => setTimeout(done, 1000 * tries));
      const groups = new Map<string, string[]>();
      for (const [id, { from }] of wanted) if (!events.has(id)) groups.set(from[tries % from.length], [...(groups.get(from[tries % from.length]) ?? []), id]);
      await Promise.all([...groups].map(async ([url, ids]) => {
        for (const event of await pool.querySync([url], { ids, limit: ids.length }, { maxWait: 8000 })) events.set(event.id, event);
      }));
    }
    return events;
  }
  /**
   * Copies between the relays what one has and another lacks, so that nothing hangs on a single one.
   * The messages are sealed and signed, so they are passed on as they are. True when there is more to copy.
   * `tired`: relays that gave out. `tried`: how often each message was, so that one that will not go does not hold up the others.
   */
  async function spreadSome(me: string, mine: number, tired: Set<string>, tried: Map<string, number>): Promise<boolean> {
    const open = () => [...lacking()].map(([id, { from, to }]) => [id, { from, to: to.filter((url) => !tired.has(url)) }] as const).filter(([id, { to }]) => to.length && (tried.get(id) ?? 0) < 2);
    const some = open().sort(([a], [b]) => (tried.get(a) ?? 0) - (tried.get(b) ?? 0)).slice(0, SPREAD);
    for (let i = 0; i < some.length && mine === round(); i += 50) {
      const part = some.slice(i, i + 50);
      const events = await collect(part.map(([id, { from }]) => [id, { from }]));
      const queues = new Map<string, Event[]>();
      for (const [id, { to }] of part) {
        tried.set(id, (tried.get(id) ?? 0) + 1);
        const event = events.get(id);
        if (!event) continue;
        const expires = Number(event.tags.find((tag) => tag[0] === 'expiration')?.[1]);
        if (event.kind !== WRAP || !event.tags.some((tag) => tag[0] === 'p' && tag[1] === me) || (expires && expires < now() + 60)) {
          spent.add(id);
          continue;
        }
        for (const url of to) {
          // Newer than the list: it may well be there by now.
          if (event.created_at > holds.get(url)!.at - 60) young.add(id);
          else if (event.created_at <= (tooOld.get(url) ?? 0)) refused.add(`${url} ${id}`);
          else queues.set(url, [...(queues.get(url) ?? []), event]);
        }
      }
      // Each relay at its own pace, a few at a time, so that it does not take it for a flood.
      await Promise.all([...queues].map(async ([url, queue]) => {
        let strikes = 0;
        let rest = 0;
        const work = async () => {
          for (let event = queue.shift(); event && mine === round(); event = queue.shift()) {
            if (rest > Date.now()) await new Promise((done) => setTimeout(done, rest - Date.now()));
            // Signed out or another account: this is no longer ours to do.
            if (mine !== round() || tired.has(url)) return;
            if (event.created_at <= (tooOld.get(url) ?? 0)) {
              refused.add(`${url} ${event.id}`);
              continue;
            }
            const start = Date.now();
            if (await hand(url, event)) {
              holds.get(url)?.ids.add(event.id);
              strikes = 0;
            } else if (!refused.has(`${url} ${event.id}`)) {
              // It hung up or kept silent: a pause, and on with a new connection. What was under way together counts once.
              queue.push(event);
              if (start < rest) continue;
              if (++strikes >= STRIKES) tired.add(url);
              rest = Date.now() + 1000 * strikes;
            }
          }
        };
        await Promise.all([work(), work(), work()]);
      }));
    }
    return open().length > 0;
  }
  /** In portions, until nothing is left that would go. One after the other: whoever asks meanwhile waits and then looks again. */
  async function spread(me: string, mine: number) {
    while (spreading) await spreading;
    const go = (async () => {
      const [tired, tried] = [new Set<string>(), new Map<string, number>()];
      while (mine === round() && (await spreadSome(me, mine, tired, tried)));
      if (mine === round()) await settle(mine);
    })();
    spreading = go.catch(() => {});
    try {
      await go;
    } finally {
      spreading = undefined;
    }
  }
  /** What of a relay no longer in use too few of the others have. */
  const leftOn = (url: string) =>
    [...(holds.get(url)?.ids ?? [])].filter((id) => {
      if (spent.has(id)) return false;
      const have = defaultRelays.filter((other) => holds.get(other)?.ids.has(id)).length;
      const no = defaultRelays.filter((other) => refused.has(`${other} ${id}`)).length;
      return !have || (have < COPIES && have + no < defaultRelays.length);
    });
  /** Notes whether everything is everywhere now, and which relays no longer in use have nothing left to give. */
  const settle = (mine: number) =>
    queued(async () => {
      const s = await load();
      if (mine !== round()) return;
      const before = JSON.stringify([s.spreadOver, s.readOut]);
      if (readFrom().every((url) => holds.has(url)) && [...lacking().keys()].every((id) => young.has(id))) s.spreadOver = readFrom().join();
      const out = Object.fromEntries(Object.entries(s.readOut ?? {}).filter(([url]) => oldRelays.includes(url)));
      for (const url of oldRelays) {
        if (!holds.get(url)?.whole) continue;
        const left = leftOn(url);
        if (!left.length) out[url] ??= Date.now();
        else if (left.some((id) => !young.has(id))) delete out[url];
      }
      s.readOut = out;
      if (JSON.stringify([s.spreadOver, s.readOut]) !== before) await save(s);
    });

  return { holds, spent, young, lacking, spread, leftOn };
}
