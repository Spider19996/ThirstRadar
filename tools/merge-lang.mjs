// SPDX-License-Identifier: GPL-3.0-or-later
// Builds src/lib/<lang>.ts from translation chunks: node tools/merge-lang.mjs fr <folder with fr0.txt, fr1.txt ...>
// Each file has 250 translated lines (the last one fewer), in the order of the texts in en.ts.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

import { en } from '../src/lib/en.ts';

const [lang, folder] = process.argv.slice(2);
const keys = Object.keys(en);
const out = {};
// Chunk files hold 250 lines each, in the order of en.ts, so line i of chunk c is text number c * 250 + i.
const files = readdirSync(folder).filter((f) => new RegExp(`^${lang}\\d+\\.txt$`).test(f));
for (const file of files) {
  const chunk = Number(file.match(/(\d+)\.txt$/)[1]);
  const lines = readFileSync(`${folder}/${file}`, 'utf8').replace(/\n$/, '').split('\n');
  const wanted = Math.min(250, keys.length - chunk * 250);
  if (lines.length !== wanted) console.warn(`${file}: ${lines.length} lines, expected ${wanted}`);
  lines.forEach((line, i) => { const key = keys[chunk * 250 + i]; if (key !== undefined) out[key] = line.replace(/\\n/g, '\n'); });
}
const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
let bad = 0;
for (const [key, value] of Object.entries(out)) if (holes(key) !== holes(value)) { bad++; console.warn('placeholders differ:', key, '=>', value); }
const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
writeFileSync(
  new URL(`../src/lib/${lang}.ts`, import.meta.url),
  `// SPDX-License-Identifier: GPL-3.0-or-later\n// The German text in the code is the key; this is what readers of this language get instead.\nexport const ${lang}: Record<string, string> = {\n${Object.entries(out).map(([k, v]) => `  ${quote(k)}: ${quote(v)},`).join('\n')}\n};\n`,
);
console.log(`${lang}: ${Object.keys(out).length} of ${keys.length} texts, ${bad} placeholder problems`);
