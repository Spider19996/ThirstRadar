// SPDX-License-Identifier: GPL-3.0-or-later
// Regenerates all app icons from assets/logo-source.jpg: node tools/logo.mjs .
// The clinking glasses of the source image are set into a large map pin.
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';

const root = process.argv[2] ?? '.';
const source = `data:image/jpeg;base64,${readFileSync(`${root}/assets/logo-source.jpg`).toString('base64')}`;
const navy = '#111929', amber = '#f2a900';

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

// Themed icons get one colour only: the pin with two tilted glasses cut out.
const glass = 'M-70-190H70L48 40L62 190H-62L-48 40Z';
const mono = `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><path d="${pin}" fill="#fff"/>
<path d="${glass}" transform="translate(398 420) rotate(14)"/><path d="${glass}" transform="translate(626 420) rotate(-14)"/></mask>
<rect width="1024" height="1024" fill="#fff" mask="url(#m)"/>`;

const svg = (inner, bg, s = 1) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}<g transform="translate(512 512) scale(${s}) translate(-512 -512)">${inner}</g></svg>`;
const png = (name, s, size) =>
  writeFileSync(`${root}/assets/images/${name}`, new Resvg(s, { fitTo: { mode: 'width', value: size } }).render().asPng());

png('icon.png', svg(art, amber, 0.96), 1024);
png('favicon.png', svg(art, null), 96);
png('logo.png', svg(art, null), 1024);
png('splash-icon.png', svg(art, null), 512);
// Android crops adaptive icons to the middle two thirds; this is the largest pin that survives a round mask.
png('android-icon-foreground.png', svg(art, null, 0.68), 1024);
png('android-icon-monochrome.png', svg(mono, null, 0.68), 1024);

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
pub('icon.png', 2, 1024);
