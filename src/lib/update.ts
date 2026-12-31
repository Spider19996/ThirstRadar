// SPDX-License-Identifier: GPL-3.0-or-later
// Notices that a newer version has been published while this one is still open.
import { keepVersion, updateWorker } from './webPush';

const base = process.env.EXPO_BASE_URL ?? '';

/** Calls `found` once, when the published page asks for scripts this one does not run. */
export function watchForUpdate(found: () => void) {
  if (__DEV__) return () => {};
  let done = false;
  const check = async () => {
    if (done || document.visibilityState !== 'visible') return;
    // The worker writes the notifications and is replaced apart from the page: asked for on every look, not left to the browser.
    await updateWorker().catch(console.warn);
    const page = await fetch(`${base}/index.html?at=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''));
    const wanted = [...page.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]);
    const running = new Set([...document.scripts].map((s) => s.getAttribute('src')));
    if (done || wanted.every((src) => running.has(src))) return;
    done = true;
    // Fetched beforehand, so that the new version is there at once.
    if (navigator.serviceWorker?.controller) await keepVersion().catch(console.warn);
    found();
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
