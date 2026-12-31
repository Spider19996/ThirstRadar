import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { REASONS } from '../src/lib/scolds.ts';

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

test('a scolding says the same in the notification as in the app, in every language something of its own', () => {
  const words = new Function('self', 'caches', `${readFileSync('public/sw.js', 'utf8')}; return words;`)({ addEventListener() {} }, {});
  const body = (why, lang) => words({ kind: 'scold', name: 'Robin', drink: why, at: 0 }, lang).body;
  for (const r of REASONS) assert.equal(body(r.id, 'de'), `${r.icon} ${r.message}`);
  // An older app sends no reason.
  assert.equal(body(undefined, 'de'), `${REASONS[0].icon} ${REASONS[0].message}`);
  for (const lang of ['de', 'en', 'fr', 'es', 'it', 'nl']) assert.equal(new Set(REASONS.map((r) => body(r.id, lang))).size, REASONS.length, lang);
});

/** The worker with a cache in memory and a network that answers from `net` (a function may take its time or throw). */
function worker(net) {
  const store = new Map();
  const at = (r) => new URL(typeof r === 'string' ? r : r.url, 'https://x.test/app/sw.js').href;
  const cache = {
    match: async (r) => store.get(at(r))?.clone(),
    put: async (r, answer) => void store.set(at(r), answer),
    delete: async (r) => store.delete(at(r)),
    keys: async () => [...store.keys()].map((url) => ({ url })),
  };
  const fetch = async (r) => {
    const name = at(r).slice('https://x.test/app/'.length);
    if (!(name in net)) return new Response('', { status: 404 });
    return new Response(typeof net[name] === 'function' ? await net[name]() : net[name]);
  };
  const self = { addEventListener() {}, registration: { scope: 'https://x.test/app/' }, location: { href: 'https://x.test/app/sw.js' } };
  const made = new Function('self', 'caches', 'fetch', `${readFileSync('public/sw.js', 'utf8')}; return { page, keep };`)(self, { open: async () => cache }, fetch);
  return { ...made, open: async (path = '') => (await made.page({ url: `https://x.test/app/${path}` })).text(), names: () => [...store.keys()].map((k) => k.slice('https://x.test/app/'.length)).sort() };
}
const pageOf = (...files) => `<script type="application/json" id="files">${JSON.stringify(files.map((f) => `/app/${f}`))}</script>`;

test('with a poor network or none the kept version starts, otherwise the published one', async () => {
  const net = { 'index.html': pageOf('a.js'), 'a.js': 'a', '': 'published' };
  const w = worker(net);
  await w.keep('de');
  assert.equal(await w.open(), 'published');
  // Also below, where the host has no file of that name.
  assert.equal(await w.open('settings/relays'), 'published');
  net[''] = () => { throw new Error('offline'); };
  assert.equal(await w.open(), net['index.html']);
  net[''] = () => new Promise((r) => setTimeout(r, 1500, 'late'));
  assert.equal(await w.open(), net['index.html']);
});

test('without a kept version a slow network is waited for', async () => {
  assert.equal(await worker({ '': () => new Promise((r) => setTimeout(r, 1300, 'late')) }).open(), 'late');
});

test('a version is only kept once all its files are there, without foreign languages', async () => {
  const net = { 'index.html': pageOf('a-1.js', 'en-1.js', 'fr-1.js'), 'a-1.js': 'a', 'en-1.js': 'en', 'fr-1.js': 'fr' };
  const w = worker(net);
  await w.keep('fr');
  assert.deepEqual(w.names(), ['a-1.js', 'fr-1.js', 'page']);
  net['index.html'] = pageOf('a-2.js', 'fr-2.js');
  net['fr-2.js'] = 'fr';
  await assert.rejects(w.keep('fr'));
  net[''] = () => { throw new Error('offline'); };
  assert.match(await w.open(), /a-1\.js/);
  // The version before stays, as it may be open; the one before that goes.
  net['a-2.js'] = 'a';
  await w.keep('fr');
  assert.deepEqual(w.names(), ['a-1.js', 'a-2.js', 'fr-1.js', 'fr-2.js', 'page']);
  net['index.html'] = pageOf('a-3.js');
  net['a-3.js'] = 'a';
  await w.keep('fr');
  assert.deepEqual(w.names(), ['a-2.js', 'a-3.js', 'fr-2.js', 'page']);
});

test('the page starts in the colours of the app', () => {
  const html = readFileSync('public/index.html', 'utf8');
  const theme = readFileSync('src/lib/theme.ts', 'utf8');
  for (const name of ['light', 'dark', 'oled']) {
    const colour = theme.match(new RegExp(`${name}: \\{ bg: '(#\\w+)'`))[1];
    assert.ok(html.includes(`${name}: '${colour}'`), name);
  }
});
