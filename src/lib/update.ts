// SPDX-License-Identifier: GPL-3.0-or-later
// Notices that a newer version has been published while this one is still open.
import { keepVersion, updateWorker } from './webPush';

const base = process.env.EXPO_BASE_URL ?? '';

/** How long (ms) a tap on "update" waits for the new files at most. */
export const PATIENCE = 60_000;

/** Calls `found` once and at once, when the published page asks for scripts this one does not run. `load` changes to the new version. */
export function watchForUpdate(found: (load: () => Promise<void>) => void) {
  if (__DEV__) return () => {};
  let done = false;
  const check = async () => {
    if (done || document.visibilityState !== 'visible') return;
    // The worker writes the notifications and is replaced apart from the page: asked for on every look, not left to the browser.
    const worker = updateWorker().catch(console.warn);
    const page = await fetch(`${base}/index.html?at=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''));
    const wanted = [...page.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]);
    const running = new Set([...document.scripts].map((s) => s.getAttribute('src')));
    if (done || wanted.every((src) => running.has(src))) return;
    done = true;
    // Fetched while the question is on the screen, so that the new version is there at once. A new worker goes first: it would cut the old one off.
    const fetched = worker.then(() => (navigator.serviceWorker?.controller ? keepVersion() : undefined)).catch(console.warn);
    found(async () => {
      // Not before they are here: with a poor network the old version would start again and ask the same.
      await Promise.race([fetched, new Promise((r) => setTimeout(r, PATIENCE))]);
      location.reload();
    });
  };
  const quietly = () => void check().catch(console.warn);
  quietly();
  const timer = setInterval(quietly, 5 * 60_000);
  document.addEventListener('visibilitychange', quietly);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', quietly);
  };
}
