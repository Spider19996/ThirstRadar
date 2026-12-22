import { useEffect, useState } from 'react';

import { fourOClock } from '@/lib/four';
import { t } from '@/lib/i18n';
import { T } from '.';

/** Comfort for the first one out, however early it is here. */
export function FourOClock() {
  const [now, setNow] = useState(() => new Date());
  const [pick] = useState(Math.random);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const there = fourOClock(now, pick);
  return there ? <T dim>{t('Irgendwo ist immer schon vier: In {city} ist es gerade {time} Uhr.', there)}</T> : null;
}
