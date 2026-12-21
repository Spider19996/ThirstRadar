import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('a notification shows the nickname unless the real name is wanted', async () => {
  let stored;
  const caches = { open: async () => ({ match: async () => stored && { json: async () => stored } }) };
  const nameFor = new Function('self', 'caches', `${readFileSync('public/sw.js', 'utf8')}; return nameFor;`)({ addEventListener() {} }, caches);
  const note = { from: 'abc', name: 'Michael' };
  assert.equal(await nameFor(note), 'Michael');
  stored = { mode: 'nickname', names: { abc: 'Micha' } };
  assert.equal(await nameFor(note), 'Micha');
  stored = { mode: 'username', names: { abc: 'Micha' } };
  assert.equal(await nameFor(note), 'Michael');
});

test('only a drink emoji is a cheers, anything else is a reaction', () => {
  const words = new Function('self', 'caches', `${readFileSync('public/sw.js', 'utf8')}; return words;`)({ addEventListener() {} }, {});
  const title = (emoji, drink = 'Bier') => words({ kind: 'cheers', name: 'Robin', drink, emoji, at: 0 }, 'de').title;
  assert.equal(title(undefined), '🍻 Robin prostet dir zu');
  assert.equal(title('🥂'), '🥂 Robin prostet dir zu');
  assert.equal(title('🔥'), '🔥 Robin hat auf dein Bier reagiert');
  assert.equal(title('🔥', 'Limo / Cola'), '🔥 Robin hat auf dein Getränk reagiert');
});
