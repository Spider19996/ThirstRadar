import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

import { en } from '../src/lib/en.ts';
import { es } from '../src/lib/es.ts';
import { fr } from '../src/lib/fr.ts';
import { it as italian } from '../src/lib/it.ts';
import { nl } from '../src/lib/nl.ts';
import { setLang, t } from '../src/lib/i18n.ts';

const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();

test('every language has every text, with the same {placeholders}', () => {
  for (const [name, table] of Object.entries({ fr, es, it: italian, nl })) {
    const problems = Object.keys(en).filter((key) => !table[key]?.trim() || holes(table[key]) !== holes(key));
    assert.deepEqual(problems, [], name);
    assert.deepEqual(Object.keys(table).filter((key) => !(key in en)), [], `${name}: texts that no longer exist`);
  }
});

test('the chosen language is used, unknown texts stay as they are', async () => {
  await setLang('fr');
  assert.equal(t('Freunde'), fr['Freunde']);
  assert.equal(t('Eigener Name {name}', { name: 'X' }), 'Eigener Name X');
  await setLang('de');
  assert.equal(t('Freunde'), 'Freunde');
  // Whoever chooses twice in a row gets the last one.
  await Promise.all([setLang('it'), setLang('nl')]);
  assert.equal(t('Freunde'), nl['Freunde']);
});

test('what the app is made of is named in every language', async () => {
  const page = await readFile(new URL('../src/ui/settings/About.tsx', import.meta.url), 'utf8');
  const credits = page.slice(page.indexOf('const CREDITS'), page.indexOf('];\n', page.indexOf('const CREDITS')));
  const german = [...credits.matchAll(/'([^']*)'/g)].map((m) => m[1]).filter((s) => / und |[äöüß„]|\((?!Expo|ODbL)/i.test(s) && !s.startsWith('http'));
  assert.ok(german.length > 15);
  await setLang('en');
  for (const text of german) assert.notEqual(t(text), text);
  await setLang('de');
});
