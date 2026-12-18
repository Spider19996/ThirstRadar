// SPDX-License-Identifier: GPL-3.0-or-later
// For browsers that lack what the libraries take for granted, above all Safari before 18 (iPhones on iOS 17).
// Imported first, so it is in place before anything else runs.

// The router renders hidden tabs when the browser is idle and calls this without asking whether it exists.
const w = window as unknown as Record<string, unknown>;
if (typeof w.requestIdleCallback !== 'function') {
  w.requestIdleCallback = (run: (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void) => {
    const start = Date.now();
    return setTimeout(() => run({ didTimeout: false, timeRemaining: () => Math.max(0, 50 - (Date.now() - start)) }), 1);
  };
  w.cancelIdleCallback = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
}

// An error nobody sees cannot be fixed: it is shown at the bottom of the screen, so a friend can send a screenshot.
// With `?debug` in the address a counter shows whether the page still runs at all.
function show(text: string) {
  let box = document.getElementById('error-box');
  if (!box) {
    box = document.createElement('div');
    box.id = 'error-box';
    box.style.cssText =
      'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;max-height:40%;overflow:auto;padding:8px;border-radius:8px;' +
      'background:#7f1d1d;color:#fff;font:12px/1.4 monospace;white-space:pre-wrap;pointer-events:none;user-select:text;-webkit-user-select:text';
    document.body.appendChild(box);
  }
  box.textContent = `${box.textContent ? `${box.textContent}\n` : ''}${text}`.slice(-3000);
}
const describe = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 4).join('\n')}` : String(e));
window.addEventListener('error', (e) => show(`⚠️ ${describe(e.error ?? e.message)}`));
window.addEventListener('unhandledrejection', (e) => show(`⚠️ ${describe(e.reason)}`));
if (/[?&]debug\b/.test(location.search)) {
  let beats = 0;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:4px;right:4px;z-index:99999;padding:2px 6px;border-radius:6px;background:#000;color:#0f0;font:11px monospace;pointer-events:none';
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(box));
  if (document.body) document.body.appendChild(box);
  setInterval(() => (box.textContent = `♥ ${++beats}`), 1000);
  const what = (el: EventTarget | null) =>
    el instanceof Element ? `${el.tagName}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} "${(el.textContent ?? '').trim().slice(0, 18)}"` : String(el);
  document.addEventListener('pointerdown', (e) => show(`tap ${Math.round(e.clientX)},${Math.round(e.clientY)} → ${what(e.target)}`), true);
  // After everything else ran: was the event held back, and by whom it was seen last.
  for (const kind of ['touchend', 'mousedown', 'click'])
    window.addEventListener(kind, (e) => show(`${kind}${e.defaultPrevented ? ' (blocked)' : ''}`), false);
  document.addEventListener('click', (e) => show(`click → ${what(e.target)}`), true);
  show(navigator.userAgent);
}
