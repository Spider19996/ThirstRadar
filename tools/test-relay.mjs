// SPDX-License-Identifier: GPL-3.0-or-later
// Tiny in-memory Nostr relay for tests. Listens on this computer only, checks nothing.
import { WebSocketServer } from 'ws';

export function startRelay(port = 7777) {
  const events = [];
  const server = new WebSocketServer({ port, host: '127.0.0.1' });
  const open = new Set();
  const wants = (filter, e) => e.created_at >= (filter?.since ?? 0) && (!filter?.ids || filter.ids.includes(e.id)) && ((filter?.ids || filter?.authors?.includes(e.pubkey)) && !filter['#p'] ? true : e.tags.some((t) => t[0] === 'p' && (filter?.['#p'] ?? []).includes(t[1])));
  server.on('connection', (socket) => {
    const subscriptions = new Map();
    open.add(subscriptions);
    socket.on('close', () => open.delete(subscriptions));
    subscriptions.send = (id, e) => socket.send(JSON.stringify(['EVENT', id, e]));
    socket.on('message', (raw) => {
      const [type, a, ...filters] = JSON.parse(raw);
      if (type === 'EVENT') {
        events.push(a);
        socket.send(JSON.stringify(['OK', a.id, true, '']));
        for (const other of open) for (const [id, filter] of other) if (wants(filter, a)) other.send(id, a);
      } else if (type === 'REQ') {
        for (const e of events) if (filters[0]?.limit !== 0 && wants(filters[0], e)) subscriptions.send(a, e);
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
