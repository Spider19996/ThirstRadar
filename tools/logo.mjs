// SPDX-License-Identifier: GPL-3.0-or-later
// Regenerates all app icons from assets/logo-source.jpg: node tools/logo.mjs .
// The clinking glasses of the source image are set into a large map pin.
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';

const root = process.argv[2] ?? '.';
const source = `data:image/jpeg;base64,${readFileSync(`${root}/assets/logo-source.jpg`).toString('base64')}`;
const navy = '#111929';

// Pin: head radius 388 around (512, 400), tip near the bottom edge.
const pin = 'M512 1012C512 1012 124 660 124 400A388 388 0 0 1 900 400C900 660 512 1012 512 1012Z';
// Centre (512, 450) and radius 222 of the artwork inside the 1024px source, without the lettering.
const scale = 372 / 222;
const art = `<defs>
  <radialGradient id="fade"><stop offset=".9" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
  <mask id="head" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><circle cx="512" cy="400" r="372" fill="url(#fade)"/></mask>
</defs>
<path d="${pin}" fill="${navy}"/>
<g mask="url(#head)"><image href="${source}" width="1024" height="1024" transform="translate(512 400) scale(${scale}) translate(-512 -445)"/></g>`;

const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${inner}</svg>`;
const png = (name, s, size) =>
  writeFileSync(`${root}/assets/images/${name}`, new Resvg(s, { fitTo: { mode: 'width', value: size } }).render().asPng());

png('favicon.png', svg(art), 96);
png('logo.png', svg(art), 1024);
// The app itself shows a small copy, sharp enough for its largest use (220 points on a phone with three pixels each):
// magick assets/images/logo.png -resize 660x660 -quality 86 -define webp:alpha-quality=95 assets/images/logo-app.webp

// Icons of the installed web app: the glasses alone on a full-bleed navy square, so that whatever mask
// the launcher cuts (circle, squircle, square) leaves nothing but the picture. The maskable one keeps
// everything inside the central 80 % circle.
const fill = (s) => `<defs>
  <radialGradient id="f2"><stop offset=".88" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
  <mask id="h2" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><circle cx="512" cy="512" r="${205 * s}" fill="url(#f2)"/></mask>
</defs>
<rect width="1024" height="1024" fill="${navy}"/>
<g mask="url(#h2)"><image href="${source}" width="1024" height="1024" transform="translate(512 512) scale(${s}) translate(-512 -445)"/></g>`;
const pub = (name, s, size) =>
  writeFileSync(`${root}/public/${name}`, new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${fill(s)}</svg>`, { fitTo: { mode: 'width', value: size } }).render().asPng());
pub('icon-maskable.png', 1.8, 512);
pub('icon-512.png', 2, 512);
pub('icon-192.png', 2, 192);
// The home screen of an iPhone asks for exactly this size.
pub('icon.png', 2, 180);
