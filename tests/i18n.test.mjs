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

test('the chosen language is used, English fills what is missing', () => {
  setLang('fr');
  assert.equal(t('Freunde'), fr['Freunde']);
  assert.equal(t('Eigener Name {name}', { name: 'X' }), 'Eigener Name X');
  setLang('de');
  assert.equal(t('Freunde'), 'Freunde');
});
