// SPDX-License-Identifier: GPL-3.0-or-later
// Tiny in-memory Nostr relay for tests. Listens on this computer only, checks nothing.
import { WebSocketServer } from 'ws';

/** `judge` may say why an event is not taken, or hang up (false). */
export function startRelay(port = 7777, judge = () => undefined) {
  const events = [];
  const server = new WebSocketServer({ port, host: '127.0.0.1' });
  const open = new Set();
  const wants = (filter, e) => e.created_at >= (filter?.since ?? 0) && e.created_at <= (filter?.until ?? Infinity) && (!filter?.ids || filter.ids.includes(e.id)) && ((filter?.ids || filter?.authors?.includes(e.pubkey)) && !filter['#p'] ? true : e.tags.some((t) => t[0] === 'p' && (filter?.['#p'] ?? []).includes(t[1])));
  server.on('connection', (socket) => {
    const subscriptions = new Map();
    open.add(subscriptions);
    socket.on('close', () => open.delete(subscriptions));
    subscriptions.send = (id, e) => socket.send(JSON.stringify(['EVENT', id, e]));
    socket.on('message', (raw) => {
      const [type, a, ...filters] = JSON.parse(raw);
      if (type === 'EVENT') {
        const no = judge(a);
        if (no === false) return socket.terminate();
        if (no) return socket.send(JSON.stringify(['OK', a.id, false, no]));
        events.push(a);
        socket.send(JSON.stringify(['OK', a.id, true, '']));
        for (const other of open) for (const [id, filter] of other) if (wants(filter, a)) other.send(id, a);
      } else if (type === 'REQ') {
        // Like the real ones: the newest first, and never more than 500.
        const found = events.filter((e) => wants(filters[0], e)).sort((x, y) => y.created_at - x.created_at);
        for (const e of found.slice(0, Math.min(filters[0]?.limit ?? 500, 500))) subscriptions.send(a, e);
        socket.send(JSON.stringify(['EOSE', a]));
        subscriptions.set(a, filters[0]);
      } else if (type === 'CLOSE') subscriptions.delete(a);
    });
  });
  return { server, events };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startRelay();
  console.log('Test-Briefkasten auf ws://localhost:7777');
}
