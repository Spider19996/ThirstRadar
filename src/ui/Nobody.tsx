import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { flag, fourOClock } from '@/lib/four';
import { locale, t } from '@/lib/i18n';
import { Card, useColors } from '.';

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
  const there = fourOClock(now, pick, locale());
  return (
    // Framed like the friends who drink together: the heading on the line, inside a card where the
    // country stands for the friend, and the call where their buttons would be.
    <View style={{ marginTop: 10, borderWidth: 2, borderColor: c.accent, borderRadius: 20, gap: 6, padding: 4, paddingTop: 12 }}>
      <View style={{ position: 'absolute', top: -11, left: 14, paddingHorizontal: 6, backgroundColor: c.bg }}>
        <Text style={{ color: c.accent, fontSize: 14, fontWeight: '700' }}>{`🍻 ${t('Noch niemand.')}`}</Text>
      </View>
      <Card tight>
        {!!there && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 24 }}>{flag(there.code)}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>
                {there.country}
                <Text style={{ color: c.dim, fontSize: 14, fontWeight: '400' }}>{` (${there.time})`}</Text>
              </Text>
              <Text style={{ color: c.text, fontSize: 14 }}>
                {t('Egal, wie spät es in Deutschland ist,')}{'\n'}{t('irgendwo ist’s immer schon vier.')}
              </Text>
            </View>
          </View>
        )}
      </Card>
      <Text style={{ color: c.accent, fontSize: 17, lineHeight: 24, paddingVertical: 4, fontWeight: '800', textAlign: 'center' }}>
        {/* Each sentence in one piece; the second moves below the first where both do not fit. */}
        <Text style={{ display: 'inline-block' } as object}>{t('Worauf wartest du noch?')}</Text>{' '}
        <Text style={{ display: 'inline-block' } as object}>{t('Mach den Anfang!')}</Text>
      </Text>
    </View>
  );
}
