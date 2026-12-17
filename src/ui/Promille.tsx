// SPDX-License-Identifier: GPL-3.0-or-later
// Only you see this. It is never shared and never rewarded.
import { locale, t } from '@/lib/i18n';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { clearSips, getBody, getSips, removeLastSip } from '@/lib/prefs';
import { promille, soberAt, type Body, type Sip } from '@/lib/promille';
import { Button, Card, Chip, confirm, T } from '.';

export function Promille({ changed }: { changed: number }) {
  const [state, setState] = useState<{ sips: Sip[]; body: Body | null; now: number }>({ sips: [], body: null, now: 0 });
  const load = useCallback(async () => setState({ sips: await getSips(), body: await getBody(), now: Date.now() }), []);
  useFocusEffect(useCallback(() => void load(), [load]));
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 60_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load, changed]);

  const { sips, body, now } = state;
  if (!sips.length) return null;
  const value = body ? promille(sips, body, now) : 0;
  // Sober again: nothing left to say.
  if (body && value < 0.05) return null;
  return (
    <Card>
      {body ? (
        <T big>{`≈ ${value.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ‰`}</T>
      ) : (
        <Button title={t('Promille schätzen: Körperdaten angeben')} secondary onPress={() => router.push({ pathname: '/settings/[section]', params: { section: 'body' } })} />
      )}
      {!!body && !!soberAt(sips, body, now) && (
        <T>{t('Wieder bei 0,0 ‰ gegen {time} Uhr (Abbau ca. 0,15 ‰ pro Stunde, auch während du trinkst).', { time: new Date(soberAt(sips, body, now)!).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) })}</T>
      )}
      <T dim>{t('{drinks} in 24 h. Grobe Schätzung, kann deutlich abweichen. Nie zum Entscheiden, ob du fahren darfst.', {
        drinks: sips.length === 1 ? t('1 alkoholisches Getränk') : t('{n} alkoholische Getränke', { n: sips.length }),
      })}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip wide label={t('Letztes entfernen')} onPress={async () => { await removeLastSip(); await load(); }} />
        <Chip wide label={t('Alle entfernen')} onPress={() => confirm(t('Alle entfernen?'), t('Die Zählung der letzten 24 Stunden beginnt von vorn.'), t('Entfernen'), async () => { await clearSips(); await load(); })} />
      </View>
    </Card>
  );
}
