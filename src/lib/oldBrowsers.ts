// SPDX-License-Identifier: GPL-3.0-or-later
// For browsers that lack what the libraries take for granted, above all Safari before 18 (iPhones on iOS 17).
// Imported first, so it is in place before anything else runs.

/** Set while the debug view is on (developer menu); read here before anything renders. */
export const DEBUG_KEY = 'debugView';

// Runs once, even if the module is loaded twice (as during development).
const w = window as unknown as Record<string, unknown>;
if (!w.__oldBrowsers) {
  w.__oldBrowsers = true;

  // The router renders hidden tabs when the browser is idle and calls this without asking whether it exists.
  if (typeof w.requestIdleCallback !== 'function') {
    w.requestIdleCallback = (run: (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void) => {
      const start = Date.now();
      return setTimeout(() => run({ didTimeout: false, timeRemaining: () => Math.max(0, 50 - (Date.now() - start)) }), 1);
    };
    w.cancelIdleCallback = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
  }

  // Some iPhones (seen on iOS 17.7, in Safari and in Chrome) stop making a click out of a tap on the app's
  // screens: the touch arrives, the click never comes, and no button reacts. When a short tap that did not
  // move ends and no click follows, the click is sent here instead. Buttons act on the click alone, so a tap
  // never counts twice: a click of the browser's own cancels the stand-in.
  const iPhone =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ||
    // To try it on another phone.
    /[?&]tapfix\b/.test(location.search);
  if (iPhone) {
    let start: { x: number; y: number; at: number; target: Element } | null = null;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => {
      clearTimeout(waiting);
      waiting = undefined;
    };
    document.addEventListener('touchstart', (e) => {
      cancel();
      const touch = e.touches.length === 1 ? e.touches[0] : null;
      start = touch && e.target instanceof Element ? { x: touch.clientX, y: touch.clientY, at: Date.now(), target: e.target } : null;
    }, { capture: true, passive: true });
    document.addEventListener('touchmove', (e) => {
      const touch = e.touches[0];
      if (start && touch && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) start = null;
    }, { capture: true, passive: true });
    // Last of all, so that whatever held the touch back has had its say.
    window.addEventListener('touchend', (e) => {
      const tap = start;
      start = null;
      if (!tap || e.defaultPrevented || Date.now() - tap.at > 700 || !tap.target.isConnected) return;
      // Text fields and the like get their focus from the touch itself.
      if (tap.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      waiting = setTimeout(() => {
        waiting = undefined;
        if (!tap.target.isConnected) return;
        tap.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: tap.x, clientY: tap.y }));
      }, 450);
    }, { passive: true });
    // The browser's own click (and the mousedown just before it) means the stand-in is not needed.
    for (const kind of ['mousedown', 'click']) document.addEventListener(kind, (e) => e.isTrusted && cancel(), true);
  }

  // The debug view: errors and taps at the bottom of the screen, so that a screenshot shows what went wrong,
  // and a counter at the top that shows whether the page still runs at all.
  if (localStorage.getItem(DEBUG_KEY)) {
    const show = (text: string) => {
      let box = document.getElementById('error-box');
      if (!box) {
        box = document.createElement('div');
        box.id = 'error-box';
        box.style.cssText =
          'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;max-height:30%;overflow:hidden;padding:8px;border-radius:8px;' +
          // See-through, and taps go through it: the app stays usable underneath.
          'background:rgba(127,29,29,0.55);color:#fff;text-shadow:0 0 2px #000;font:12px/1.4 monospace;white-space:pre-wrap;pointer-events:none;user-select:text;-webkit-user-select:text';
        document.body.appendChild(box);
      }
      box.textContent = `${box.textContent ? `${box.textContent}\n` : ''}${text}`.slice(-3000);
      // It cannot be scrolled, so it follows the newest line.
      box.scrollTop = box.scrollHeight;
    };
    const describe = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 4).join('\n')}` : String(e));
    window.addEventListener('error', (e) => show(`⚠️ ${describe(e.error ?? e.message)}`));
    window.addEventListener('unhandledrejection', (e) => show(`⚠️ ${describe(e.reason)}`));

    let beats = 0;
    const heart = document.createElement('div');
    heart.style.cssText = 'position:fixed;top:4px;right:4px;z-index:99999;padding:2px 6px;border-radius:6px;background:#000;color:#0f0;font:11px monospace;pointer-events:none';
    const place = () => document.body.appendChild(heart);
    if (document.body) place();
    else document.addEventListener('DOMContentLoaded', place);
    setInterval(() => (heart.textContent = `♥ ${++beats}`), 1000);

    const what = (el: EventTarget | null) =>
      el instanceof Element ? `${el.tagName}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} "${(el.textContent ?? '').trim().slice(0, 18)}"` : String(el);
    document.addEventListener('pointerdown', (e) => show(`tap ${Math.round(e.clientX)},${Math.round(e.clientY)} → ${what(e.target)}`), true);
    // After everything else ran: was the event held back.
    for (const kind of ['touchend', 'mousedown'])
      window.addEventListener(kind, (e) => show(`${kind}${e.defaultPrevented ? ' (blocked)' : ''}`), false);
    document.addEventListener('click', (e) => show(`${e.isTrusted ? 'click' : 'click (stand-in)'} → ${what(e.target)}`), true);
    show(navigator.userAgent);
  }
}
