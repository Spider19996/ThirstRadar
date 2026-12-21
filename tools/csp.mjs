// SPDX-License-Identifier: GPL-3.0-or-later
// Puts the content security policy into the built page: node tools/csp.mjs dist/index.html [push forwarder URL]
// GitHub Pages cannot send headers, so it goes in as a meta tag. It is not in public/index.html, because the
// development server needs eval and a socket of its own.
import { readFileSync, writeFileSync } from 'node:fs';

const [file, push = ''] = process.argv.slice(2);
const origin = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};
const relays = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
const blossom = ['https://blossom.primal.net', 'https://cdn.nostrcheck.me', 'https://files.sovbit.host'];
const tiles = ['https://a.basemaps.cartocdn.com', 'https://b.basemaps.cartocdn.com', 'https://c.basemaps.cartocdn.com', 'https://d.basemaps.cartocdn.com', 'https://server.arcgisonline.com', 'https://tile.opentopomap.org'];
const policy = [
  "default-src 'self'",
  // The page and its chunks are all files of its own; the map page is made on the fly and has its script inline.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${tiles.join(' ')}`,
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  // Where data may go: the relays, the picture servers, the address search and the push forwarder.
  `connect-src 'self' ${[...relays, ...blossom, 'https://nominatim.openstreetmap.org', origin(push)].filter(Boolean).join(' ')}`,
  "worker-src 'self'",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
const html = readFileSync(file, 'utf8');
if (html.includes('Content-Security-Policy')) throw new Error('already has a policy');
writeFileSync(file, html.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`));
console.log(policy);
