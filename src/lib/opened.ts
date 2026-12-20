// SPDX-License-Identifier: GPL-3.0-or-later
// Opening the app lands on the overview, where a drink is one tap away.
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { setView } from './views';

/** Shorter trips away, say to copy a code, keep you where you were. */
const AWAY = 30_000;

function overview(path: string) {
  // An invitation that was just opened stays.
  if (path.startsWith('/add/')) return;
  setView('now', 'now');
  if (path !== '/') router.dismissTo('/');
}

export function useOpenOnOverview(ready: boolean) {
  const path = usePathname();
  const current = useRef(path);
  useEffect(() => {
    current.current = path;
  }, [path]);

  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    // After the screens are there.
    setTimeout(() => overview(current.current), 0);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    let left = 0;
    // Choosing a photo leaves the app too, and must come back to the same place.
    let picking = false;
    const pick = (e: Event) => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'file') picking = true;
    };
    const change = () => {
      if (document.hidden) left = Date.now();
      else {
        if (!picking && left && Date.now() - left > AWAY) overview(current.current);
        picking = false;
        left = 0;
      }
    };
    document.addEventListener('click', pick, true);
    document.addEventListener('visibilitychange', change);
    return () => {
      document.removeEventListener('click', pick, true);
      document.removeEventListener('visibilitychange', change);
    };
  }, [ready]);
}
