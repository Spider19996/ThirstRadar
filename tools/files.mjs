// SPDX-License-Identifier: GPL-3.0-or-later
// Writes into the built page which files belong to it: node tools/files.mjs dist [/base]
// The service worker (public/sw.js) keeps exactly these, so that this version also starts without a network.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const [dist, base = ''] = process.argv.slice(2);
const files = ['_expo/static', 'assets', 'start'].flatMap((folder) =>
  readdirSync(`${dist}/${folder}`, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.endsWith('.map'))
    .map((f) => `${base}/${`${f.parentPath}/${f.name}`.slice(dist.length + 1)}`),
);
const page = `${dist}/index.html`;
const html = readFileSync(page, 'utf8');
if (html.includes('id="files"')) throw new Error('already has its files');
// The first screen is only asked for by the running program, so the page asks for it beforehand.
const first = files.filter((f) => /\/(_layout|index)-\w+\.js$/.test(f)).map((f) => `<link rel="preload" as="script" href="${f}" />`);
if (!first.length) throw new Error('the first screen is not among the files');
writeFileSync(
  page,
  html.replace('</title>', `</title>\n    ${first.join('')}`).replace('src="start/', `src="${base}/start/`).replace('</body>', `<script type="application/json" id="files">${JSON.stringify(files.sort())}</script>\n</body>`),
);
console.log(`${files.length} files`);
