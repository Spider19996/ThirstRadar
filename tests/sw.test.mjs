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
