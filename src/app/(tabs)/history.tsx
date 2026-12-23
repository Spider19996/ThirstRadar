// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef } from 'react';
import { Text, View } from 'react-native';

import { api } from '@/data';
import type { Friend, LogEntry } from '@/data/types';
import { clock, dateTime } from '@/lib/dates';
import { drinkIcon } from '@/lib/drinks';
import { lasted } from '@/lib/stats';
import { setSubpage } from '@/lib/tour';
import { useView } from '@/lib/views';
import { useData } from '@/lib/useData';
import { Card, confirm, Screen, T, useColors } from '@/ui';
import { Badges } from '@/ui/Badges';
import { BottomTabs } from '@/ui/BottomTabs';
import { DrinkMap } from '@/ui/DrinkMap';
import { Empty } from '@/ui/Empty';
import { Floating } from '@/ui/Floating';
import { Pair } from '@/ui/Pair';
import { Ranking } from '@/ui/Ranking';

const VIEWS = ['Verlauf', 'Karte', 'Rangliste', 'Abzeichen'] as const;
const VIEW_ICONS = { Verlauf: '🕘', Karte: '📍', Rangliste: '🏆', Abzeichen: '🏅' } as const;

export default function History() {
  const colors = useColors();
  const [view, setView] = useView<(typeof VIEWS)[number]>('history', 'Verlauf');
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
  const [{ log, friends }, reload] = useData<{ log: LogEntry[]; friends: Friend[] }>(load, { log: [], friends: [] });
  const entries = [...log].sort((a, b) => b.at - a.at);
  const names = (ids: string[]) => friends.filter((f) => ids.includes(f.id)).map((f) => f.name).join(', ');
  const tabs = <BottomTabs testID="tour-views" tabID="tour-tab-history" tabs={VIEWS.map((v) => [v, VIEW_ICONS[v], v] as const)} value={view} onChange={setView} />;

  if (view === 'Karte') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {!entries.some((e) => e.position) && (
          <View style={{ padding: 12 }}>
            <T dim>{t('Noch kein Eintrag mit Ort.')}</T>
          </View>
        )}
        <View testID="tour-map" style={{ flex: 1 }}>
          <DrinkMap entries={entries} />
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
          {entries.length === 0 && (
            <Empty plain heading={`📖 ${t('Noch keine Einträge.')}`} icon="🍺" title={t('Unbeschriebenes Blatt')} text={t('Dein erster Check-in landet hier.')} call={[t('Vergessenes trägst du mit ＋ nach.')]} />
          )}
          {/* A heading for each day, one line for each entry. */}
          {days(entries).map(([day, list]) => (
            <View key={day} style={{ gap: 6 }}>
              <Text accessibilityRole="header" style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{day}</Text>
              <Card tight>
                {list.map((e) => (
                  <View key={e.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 20 }}>{drinkIcon(e.drink)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
                        {`${clock(e.at)} · ${t(e.drink)}`}
                      </Text>
                      <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>
                        {[e.place, lasted(e.at, e.until), names(e.with) && t('mit {names}', { names: names(e.with) })].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Pair
                      color={colors.bg}
                      halves={[
                        { icon: '✏️', label: t('Eintrag bearbeiten'), onPress: () => router.push({ pathname: '/entry', params: { key: e.key } }) },
                        {
                          icon: '❌',
                          label: t('Eintrag löschen'),
                          onPress: () =>
                            confirm(t('Eintrag löschen?'), t('{what} wird endgültig gelöscht.', { what: `${t(e.drink)}, ${dateTime(e.at)}` }), t('Löschen'), async () => {
                              await api.deleteEntry(e.key);
                              await reload();
                            }),
                        },
                      ]}
                    />
                  </View>
                ))}
              </Card>
            </View>
          ))}
          {/* Room to scroll the last day out from under the floating button. */}
          <View style={{ height: 48 }} />
        </>
      ) : view === 'Abzeichen' ? (
        <Badges log={log} />
      ) : (
        <Ranking log={log} friends={friends} />
      )}
    </Screen>
    </View>
    {view === 'Verlauf' && <Floating testID="tour-entry" label={t('Nachtragen')} onPress={() => router.push('/entry')} />}
    {tabs}
    </View>
  );
}

/** The entries by calendar day, newest first, under the name of the day. */
function days(entries: LogEntry[]): [string, LogEntry[]][] {
  const by = new Map<string, LogEntry[]>();
  const midnight = (at: number | string) => new Date(at).setHours(0, 0, 0, 0);
  const today = midnight(Date.now());
  for (const e of entries) {
    const date = new Date(e.at);
    // Rounded, as a day with a clock change is not 24 hours long.
    const ago = Math.round((midnight(e.at) - today) / 86_400_000);
    const name = ago >= -1
      ? new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(ago, 'day')
      : date.toLocaleDateString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
    const title = name.charAt(0).toUpperCase() + name.slice(1);
    by.set(title, [...(by.get(title) ?? []), e]);
  }
  return [...by];
}

const load = async () => ({ log: await api.history(), friends: await api.friends() });
