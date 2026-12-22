// SPDX-License-Identifier: GPL-3.0-or-later
// Reads the sources of the screens, so it has to run whatever was changed.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { badges } from '../src/lib/badges.ts';
import { en } from '../src/lib/en.ts';
import { setLang } from '../src/lib/i18n.ts';

await setLang('de');

test('every translated text has an English version', async () => {
  const missing = [];
  for (const file of readdirSync('src', { recursive: true }).filter((f) => /\.tsx?$/.test(f)))
    for (const [, text] of readFileSync(`src/${file}`, 'utf8').matchAll(/(?<![\w.])t\('((?:[^'\\]|\\.)*)'/g))
      if (!en[text.replace(/\\(.)/g, '$1')]) missing.push(text);
  assert.deepEqual(missing, []);
  await setLang('en');
  assert.deepEqual(badges([]).filter((b) => /[äöüß]/i.test(b.title + b.goal + b.category)), []);
  await setLang('de');
});

test('no German text reaches the screen untranslated', () => {
  const raw = [];
  for (const file of readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.tsx'))) {
    const source = ts.createSourceFile(file, readFileSync(`src/${file}`, 'utf8'), ts.ScriptTarget.Latest, true);
    const walk = (node) => {
      if (ts.isJsxText(node) && /[a-zäöü]{3}/.test(node.text)) raw.push(`${file}: ${node.text.trim()}`);
      // These show what they are given; the caller has to translate.
      if (ts.isCallExpression(node) && ['confirm', 'field'].includes(node.expression.getText()))
        for (const arg of node.arguments.slice(1)) if (ts.isStringLiteral(arg)) raw.push(`${file}: ${arg.text}`);
      ts.forEachChild(node, walk);
    };
    walk(source);
  }
  assert.deepEqual(raw, []);
});
