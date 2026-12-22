import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { flag, fourOClock } from '@/lib/four';
import { locale, t } from '@/lib/i18n';
import { useColors } from '.';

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
  const line = there && t('irgendwo ist’s immer schon vier, z. B. in {place} – {time}.', { place: `${flag(there.code)} ${there.city}`, time: there.time });
  // Wraps after the first comma if it has to wrap at all: the rest moves down as one piece, and only breaks itself where even that is too wide.
  const cut = line ? line.indexOf(',') + 1 : 0;
  return (
    // Framed like the friends who drink together, with its heading on the line.
    <View style={{ marginTop: 10, borderWidth: 2, borderColor: c.accent, borderRadius: 20, gap: 6, padding: 4, paddingTop: 12 }}>
      <View style={{ position: 'absolute', top: -11, left: 14, paddingHorizontal: 6, backgroundColor: c.bg }}>
        <Text style={{ color: c.accent, fontSize: 14, fontWeight: '700' }}>{`🍻 ${t('Noch niemand.')}`}</Text>
      </View>
      {!!line && (
        // The sentence in a card of its own, as each friend has one; the call stands where the buttons would.
        <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 12 }}>
          <Text style={{ color: c.text, fontSize: 16, lineHeight: 24, textAlign: 'center' }}>
            {t('Egal, wie spät es in Deutschland ist,')} {line.slice(0, cut)}{' '}
            {/* Web only, which the types do not know. */}
            <Text style={{ display: 'inline-block' } as object}>{line.slice(cut).trim()}</Text>
          </Text>
        </View>
      )}
      <Text style={{ color: c.accent, fontSize: 17, lineHeight: 24, paddingVertical: 6, fontWeight: '800', textAlign: 'center' }}>
        {/* Each sentence in one piece; the second moves below the first where both do not fit. */}
        <Text style={{ display: 'inline-block' } as object}>{t('Worauf wartest du noch?')}</Text>{' '}
        <Text style={{ display: 'inline-block' } as object}>{t('Mach den Anfang!')}</Text>
      </Text>
    </View>
  );
}
