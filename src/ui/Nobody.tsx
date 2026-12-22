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
  const line = there && t('… irgendwo ist’s immer schon vier, z. B. in {place} – {time}.', { place: `${flag(there.code)} ${there.city}`, time: there.time });
  // Wraps after the first comma if it has to wrap at all: the rest moves down as one piece, and only breaks itself where even that is too wide.
  const cut = line ? line.indexOf(',') + 1 : 0;
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 20 }}>
      <Text style={{ fontSize: 56 }}>🍻</Text>
      <T dim>{t('Noch niemand.')}</T>
      {!!line && (
        // One sentence that gets louder: a quiet start, the answer, and below it the call.
        <View style={{ alignItems: 'center', gap: 2, marginTop: 6 }}>
          <Text style={{ color: c.dim, fontSize: 15, lineHeight: 22, fontStyle: 'italic', textAlign: 'center' }}>{t('Egal, wie spät es in Deutschland ist …')}</Text>
          <Text style={{ color: c.text, fontSize: 18, lineHeight: 26, textAlign: 'center' }}>
            {line.slice(0, cut)}{' '}
            {/* Web only, which the types do not know. */}
            <Text style={{ display: 'inline-block' } as object}>{line.slice(cut).trim()}</Text>
          </Text>
        </View>
      )}
      <Text style={{ color: c.accent, fontSize: 26, fontWeight: '800', textAlign: 'center' }}>{t('Mach den Anfang!')}</Text>
    </View>
  );
}
