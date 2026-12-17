// SPDX-License-Identifier: GPL-3.0-or-later
// Only you see this. It is never shared and never rewarded.
import { locale, t } from '@/lib/i18n';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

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

  const [open, setOpen] = useState(false);
  const { sips, body, now } = state;
  if (!sips.length) return null;
  const value = body ? promille(sips, body, now) : 0;
  // Sober again: nothing left to say.
  if (body && value < 0.05) return null;
  const sober = body ? soberAt(sips, body, now) : undefined;
  return (
    <Card>
      {body ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T>
            {`≈ ${value.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ‰`}
            {sober ? ` ${t('(nüchtern gegen {time} Uhr)', { time: new Date(sober).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) })}` : ''}
          </T>
          <T dim>{open ? '▾' : '▸'}</T>
        </Pressable>
      ) : (
        <Button title={t('Promille schätzen: Körperdaten angeben')} secondary onPress={() => router.push({ pathname: '/settings/[section]', params: { section: 'body' } })} />
      )}
      {open && (
        <>
      <T dim>{t('{drinks} in 24 h. Grobe Schätzung, kann deutlich abweichen. Nie zum Entscheiden, ob du fahren darfst.', {
        drinks: sips.length === 1 ? t('1 alkoholisches Getränk') : t('{n} alkoholische Getränke', { n: sips.length }),
      })}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip wide label={t('Letztes entfernen')} onPress={async () => { await removeLastSip(); await load(); }} />
        <Chip wide label={t('Alle entfernen')} onPress={() => confirm(t('Alle entfernen?'), t('Die Zählung der letzten 24 Stunden beginnt von vorn.'), t('Entfernen'), async () => { await clearSips(); await load(); })} />
      </View>
        </>
      )}
    </Card>
  );
}
