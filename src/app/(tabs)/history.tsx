// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Friend, LogEntry } from '@/data/types';
import { dateTime } from '@/lib/dates';
import { setSubpage } from '@/lib/tour';
import { useView } from '@/lib/views';
import { useData } from '@/lib/useData';
import { confirm, Screen, T, useColors } from '@/ui';
import { Badges } from '@/ui/Badges';
import { BottomTabs } from '@/ui/BottomTabs';
import { DrinkMap } from '@/ui/DrinkMap';
import { Empty } from '@/ui/Empty';
import { Floating } from '@/ui/Floating';
import { LogList } from '@/ui/LogList';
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
          <LogList
            entries={entries}
            friends={friends}
            action={(e) => (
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
            )}
          />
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

const load = async () => ({ log: await api.history(), friends: await api.friends() });
