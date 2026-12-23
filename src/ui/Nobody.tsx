import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { flag, fourOClock } from '@/lib/four';
import { locale, t } from '@/lib/i18n';
import { useColors } from '.';
import { Empty } from './Empty';

// Which of the countries showing the same time: drawn once, and kept until the page is loaded again.
const pick = Math.random();

/** Nobody is out yet: comfort for the first one, however early it is here. */
export function Nobody() {
  const c = useColors();
  const [now, setNow] = useState(() => new Date());
  // The clock runs on; the country only changes when another one gets closer to four.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const there = fourOClock(now, pick, locale());
  return (
    // Framed like the friends who drink together: the heading on the line, inside a card where the
    // country stands for the friend, and the call where their buttons would be.
    <Empty
      heading={`🍻 ${t('Noch niemand.')}`}
      icon={there ? flag(there.code) : undefined}
      title={there && (
        <>
          {there.country}
          <Text style={{ color: c.dim, fontSize: 14, fontWeight: '400' }}>{` (${there.time})`}</Text>
        </>
      )}
      text={`${t('Egal, wie spät es in Deutschland ist,')}\n${t('irgendwo ist’s immer schon vier.')}`}
      call={[t('Worauf wartest du noch?'), t('Mach den Anfang!')]}
    />
  );
}
