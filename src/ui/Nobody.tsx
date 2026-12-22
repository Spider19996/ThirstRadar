import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { flag, fourOClock } from '@/lib/four';
import { locale, t } from '@/lib/i18n';
import { T, useColors } from '.';

/** Nobody is out yet: comfort for the first one, however early it is here. */
export function Nobody() {
  const c = useColors();
  const [now, setNow] = useState(() => new Date());
  // Another place every minute, where several show that time.
  const [pick, setPick] = useState(Math.random);
  useEffect(() => {
    let minute = new Date().getMinutes();
    const timer = setInterval(() => {
      const next = new Date();
      if (next.getMinutes() === minute) return;
      minute = next.getMinutes();
      setPick(Math.random());
      setNow(next);
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const there = fourOClock(now, pick, locale().startsWith('de'));
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 20 }}>
      <Text style={{ fontSize: 56 }}>🍻</Text>
      <T dim>{t('Noch niemand.')}</T>
      {there && (
        <Text style={{ color: c.text, fontSize: 18, lineHeight: 26, textAlign: 'center' }}>
          {t('Irgendwo ist’s immer schon vier, z. B. in {place} – {time}.', { place: `${flag(there.code)} ${there.city}`, time: there.time })}
        </Text>
      )}
      <Text style={{ color: c.accent, fontSize: 26, fontWeight: '800', textAlign: 'center' }}>{t('Mach den Anfang!')}</Text>
    </View>
  );
}
