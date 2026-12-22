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
const blossom = ['blossom.primal.net', 'files.sovbit.host', 'media.monostr.com', 'cdn.nostrcheck.me', 'media.openresist.com', '24242.io', 'milo.nostria.app', 'mibo.nostria.app', 'blssm.us', 'blossom.jumble.social'].map((name) => `https://${name}`);
const tiles = ['https://tile.openstreetmap.org', 'https://server.arcgisonline.com', 'https://tile.opentopomap.org'];
const policy = [
  "default-src 'self'",
  // The page and its chunks are all files of its own; the map page is made on the fly and has its script inline.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${tiles.join(' ')}`,
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  // Where data may go: any relay (the operator can add new ones for everybody, see src/data/relays.ts), the picture servers, the address search and the push forwarder.
  `connect-src 'self' ${['wss:', ...blossom, 'https://nominatim.openstreetmap.org', origin(push)].filter(Boolean).join(' ')}`,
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
