// SPDX-License-Identifier: GPL-3.0-or-later
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { refreshMs } from '@/data';
import { showError } from '@/ui';

/** Loads when the screen appears, on every return to it and every few seconds. `load` must be stable. */
export function useData<T>(load: () => Promise<T>, initial: T) {
  const [data, setData] = useState(initial);
  const reload = useCallback(() => load().then(setData).catch(showError), [load]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  // Not tied to focus: the focus event does not reliably fire for the very first screen.
  useEffect(() => {
    // Background failures stay quiet, otherwise an offline phone shows a popup every few seconds.
    const refresh = () => load().then(setData).catch(console.warn);
    refresh();
    const timer = setInterval(refresh, refreshMs);
    return () => clearInterval(timer);
  }, [load]);
  return [data, reload] as const;
}
