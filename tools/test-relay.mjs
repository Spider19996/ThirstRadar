// SPDX-License-Identifier: GPL-3.0-or-later
// Tiny in-memory Nostr relay for tests. Listens on this computer only, checks nothing.
import { WebSocketServer } from 'ws';

export function startRelay(port = 7777) {
  const events = [];
  const server = new WebSocketServer({ port, host: '127.0.0.1' });
  server.on('connection', (socket) => {
    socket.on('message', (raw) => {
      const [type, a, ...filters] = JSON.parse(raw);
      if (type === 'EVENT') {
        events.push(a);
        socket.send(JSON.stringify(['OK', a.id, true, '']));
      } else if (type === 'REQ') {
        const to = filters[0]?.['#p'] ?? [];
        for (const e of events)
          if (e.tags.some((t) => t[0] === 'p' && to.includes(t[1]))) socket.send(JSON.stringify(['EVENT', a, e]));
        socket.send(JSON.stringify(['EOSE', a]));
      }
    });
  });
  return { server, events };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startRelay();
  console.log('Test-Briefkasten auf ws://localhost:7777');
}
