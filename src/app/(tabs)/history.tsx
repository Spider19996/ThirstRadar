// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Friend, LogEntry } from '@/data/types';
import { navigateTo } from '@/lib/device';
import { drinkIcon } from '@/lib/drinks';
import { mapHtml } from '@/lib/mapHtml';
import { lasted } from '@/lib/stats';
import { setSubpage } from '@/lib/tour';
import { useView } from '@/lib/views';
import { useWide } from '@/ui/layout';
import { useData } from '@/lib/useData';
import { Button, Card, Chip, confirm, Info, Screen, T, useColors } from '@/ui';
import { Badges } from '@/ui/Badges';
import { Map } from '@/ui/Map';
import { Ranking } from '@/ui/Ranking';

const VIEWS = ['Verlauf', 'Karte', 'Rangliste', 'Abzeichen'] as const;
const VIEW_ICONS = { Verlauf: '🕘', Karte: '📍', Rangliste: '🏆', Abzeichen: '🏅' } as const;
const when = (at: number) =>
  new Date(at).toLocaleString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function History() {
  const colors = useColors();
  const [view, setView] = useView<(typeof VIEWS)[number]>('history', 'Verlauf');
  const wide = useWide();
  const loaded = useRef(false);
  // The last page you opened here comes back at the next start.
  useEffect(() => {
    AsyncStorage.getItem('logView').then((v) => {
      const saved = VIEWS.find((x) => x === v);
      if (saved) setView(saved);
      loaded.current = true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem('logView', view).catch(console.warn);
  }, [view]);
  useFocusEffect(
    useCallback(() => {
      setSubpage(view === 'Verlauf' ? '' : view);
      return () => setSubpage('');
    }, [view]),
  );
  const choose = setView;
  const [{ log, friends }, reload] = useData<{ log: LogEntry[]; friends: Friend[] }>(load, { log: [], friends: [] });
  const entries = [...log].sort((a, b) => b.at - a.at);
  const names = (ids: string[]) => friends.filter((f) => ids.includes(f.id)).map((f) => f.name).join(', ');
  // At the bottom, where a thumb reaches, and drawn like the bar below it.
  const tabs = wide ? null : (
    <View testID="tour-views" accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.card, paddingTop: 6, paddingBottom: 4 }}>
      {VIEWS.map((v) => (
        <Pressable key={v} testID={`tour-tab-history-${v}`} accessibilityRole="tab" accessibilityState={{ selected: v === view }} onPress={() => choose(v)} style={{ flex: 1, alignItems: 'center', gap: 2, opacity: v === view ? 1 : 0.55 }}>
          <Text style={{ fontSize: 20 }}>{VIEW_ICONS[v]}</Text>
          <Text style={{ color: colors.text, fontSize: 11, fontWeight: v === view ? '700' : '400' }}>{t(v)}</Text>
        </Pressable>
      ))}
    </View>
  );

  if (view === 'Karte') {
    const markers = entries.flatMap((e) => (e.position ? [{ ...e.position, icon: drinkIcon(e.drink), label: `${t(e.drink)} · ${when(e.at)}` }] : []));
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {markers.length === 0 && (
          <View style={{ padding: 12 }}>
            <T dim>{t('Noch kein Eintrag mit Ort.')}</T>
          </View>
        )}
        <View testID="tour-map" style={{ flex: 1 }}>
          <Map html={mapHtml(markers, undefined, { navigate: true })} onPick={navigateTo} />
        </View>
        {tabs}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <View style={{ flex: 1 }}>
    <Screen>
      {view === 'Verlauf' ? (
        <>
          <Info title={t('Verlauf')}>
            <T dim>{t('Der Verlauf wird verschlüsselt gesichert und mit deinen anderen Geräten abgeglichen.')}</T>
          </Info>
          <View testID="tour-entry">
            <Button title={t('＋ Nachtragen')} onPress={() => router.push('/entry')} />
          </View>
          {entries.length === 0 && <T dim>{t('Noch keine Einträge.')}</T>}
          {entries.map((e) => (
            <Card key={e.key}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
                    {drinkIcon(e.drink)} {t(e.drink)}{e.place ? ` · ${e.place}` : ''}
                  </Text>
                  <Text style={{ color: colors.dim, fontSize: 13 }}>
                    {when(e.at)}{lasted(e.at, e.until) ? ` · ${lasted(e.at, e.until)}` : ''}{names(e.with) ? ` · ${t('mit {names}', { names: names(e.with) })}` : ''}
                  </Text>
                </View>
                <Chip icon="✏️" label={t('Eintrag bearbeiten')} onPress={() => router.push({ pathname: '/entry', params: { key: e.key } })} />
                <Chip
                  icon="✕"
                  label={t('Eintrag löschen')}
                  onPress={() =>
                    confirm(t('Eintrag löschen?'), t('{what} wird endgültig gelöscht.', { what: `${t(e.drink)}, ${when(e.at)}` }), t('Löschen'), async () => {
                      await api.deleteEntry(e.key);
                      await reload();
                    })
                  }
                />
              </View>
            </Card>
          ))}
        </>
      ) : view === 'Abzeichen' ? (
        <Badges log={log} />
      ) : (
        <Ranking log={log} friends={friends} />
      )}
    </Screen>
    </View>
    {tabs}
    </View>
  );
}

const load = async () => ({ log: await api.history(), friends: await api.friends() });
