// SPDX-License-Identifier: GPL-3.0-or-later
// The page loads itself again when one of the app's files does not arrive.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').match(/<script id="again">([\s\S]*?)<\/script>/)[1];
const root = { textContent: '' };
const stored = new Map();
/** One load of the page: gives what an error does, and the timers it set. */
function load() {
  const page = { timers: [], reloads: 0 };
  vm.runInNewContext(script, {
    document: { getElementById: () => root },
    sessionStorage: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)) },
    location: { reload: () => page.reloads++ },
    setTimeout: (run, ms) => page.timers.push({ run, ms }),
    addEventListener: (_, listener) => { page.fail = (tagName) => listener({ target: { tagName } }); },
  });
  return page;
}

test('a file that does not arrive makes the page load again, less and less often', () => {
  const waits = [];
  for (let i = 0; i < 5; i++) {
    const page = load();
    page.fail('SCRIPT');
    page.fail('SCRIPT');
    assert.equal(page.timers.length, 1);
    page.timers[0].run();
    assert.equal(page.reloads, 1);
    waits.push(page.timers[0].ms);
  }
  assert.deepEqual(waits, [1000, 3000, 10000, 30000, 30000]);
});

test('nothing is loaded again for a picture or once the app shows', () => {
  const page = load();
  page.fail('IMG');
  page.fail('LINK');
  assert.equal(page.timers.length, 0);
  page.fail('SCRIPT');
  root.textContent = 'DurstRadar';
  page.timers[0].run();
  page.fail('SCRIPT');
  assert.deepEqual([page.reloads, page.timers.length], [0, 1]);
});
