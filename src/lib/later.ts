// SPDX-License-Identifier: GPL-3.0-or-later
// Big parts that the start does without: they are files of their own, loaded when something needs them.
import { useEffect, useState } from 'react';

export type Later<T> = { now: () => T | undefined; get: () => Promise<T> };

export function later<T>(load: () => Promise<T>): Later<T> {
  let got: T | undefined;
  let going: Promise<T> | undefined;
  return {
    now: () => got,
    get: () =>
      (going ??= load().then(
        (value) => (got = value),
        (e) => {
          // The next one asks again.
          going = undefined;
          throw e;
        },
      )),
  };
}

/** The part once it is there, and whether it could not be had so far; it keeps trying. */
export function useLater<T>(part: Later<T>): [part: T | undefined, failed: boolean] {
  const [value, setValue] = useState<{ part?: T }>(() => ({ part: part.now() }));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () =>
      part.get().then(
        (loaded) => !gone && setValue({ part: loaded }),
        () => {
          if (gone) return;
          setFailed(true);
          timer = setTimeout(attempt, 3000);
        },
      );
    if (!part.now()) attempt();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [part]);
  return [value.part, failed];
}
