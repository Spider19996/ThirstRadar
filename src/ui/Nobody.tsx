import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { flag, fourOClock } from '@/lib/four';
import { locale, t } from '@/lib/i18n';
import { Card, useColors } from '.';
import { Framed } from './Framed';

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
    // Built like a friend's card: the heading sits where a badge would, the country stands for the friend.
    <Framed effect={undefined} tag={<Text numberOfLines={1} style={{ color: c.accent, fontSize: 12, lineHeight: 20, fontWeight: '700' }}>{`🍻 ${t('Noch niemand.')}`}</Text>}>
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
        <Text style={{ color: c.accent, fontSize: 17, lineHeight: 24, paddingVertical: 4, fontWeight: '800', textAlign: 'center' }}>
          {/* Each sentence in one piece; the second moves below the first where both do not fit. */}
          <Text style={{ display: 'inline-block' } as object}>{t('Worauf wartest du noch?')}</Text>{' '}
          <Text style={{ display: 'inline-block' } as object}>{t('Mach den Anfang!')}</Text>
        </Text>
      </Card>
    </Framed>
  );
}
