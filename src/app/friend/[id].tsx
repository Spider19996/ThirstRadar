// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Friend, LogEntry } from '@/data/types';
import { dateTime } from '@/lib/dates';
import { drinkIcon } from '@/lib/drinks';
import { badges, wornLabel } from '@/lib/badges';
import { lasted } from '@/lib/stats';
import { useData } from '@/lib/useData';
import { Card, Chip, Screen, T, useColors } from '@/ui';
import { DrinkMap } from '@/ui/DrinkMap';
import { Shine } from '@/ui/Shine';

/** What a friend shares about where they have been. */
export default function FriendHistory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const [view, setView] = useState<'list' | 'map' | 'badges'>('list');
  const map = view === 'map';
  const load = useCallback(
    async () => ({ entries: await api.friendHistory(id), friend: (await api.friends()).find((f) => f.id === id) }),
    [id],
  );
  const [{ entries, friend }] = useData<{ entries: LogEntry[]; friend?: Friend }>(load, { entries: [] });
  const tabs = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Chip wide label={t('Verlauf')} selected={view === 'list'} onPress={() => setView('list')} />
      <Chip wide label={t('Karte')} selected={view === 'map'} onPress={() => setView('map')} />
      <Chip wide label={t('Abzeichen')} selected={view === 'badges'} onPress={() => setView('badges')} />
    </View>
  );
  const title = <Stack.Screen options={{ title: friend ? `${friend.name} ${wornLabel(friend.badges)}`.trim() : t('Verlauf') }} />;

  if (map) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {title}
        <View style={{ padding: 12 }}>{tabs}</View>
        <DrinkMap entries={entries} />
      </View>
    );
  }
  if (view === 'badges') {
    const have = friend?.unlocked ?? [];
    const list = badges([]).filter((b) => have.includes(b.icon)).sort((a, b) => b.rarity - a.rarity);
    const total = badges([]).length;
    return (
      <Screen>
        {title}
        {tabs}
        {friend?.unlocked === undefined ? (
          <T dim>{t('Noch nichts zu sehen: Dein Freund hat die Abzeichen noch nicht geteilt.')}</T>
        ) : (
          <>
            <T big>{t('{done} von {all} freigeschaltet', { done: list.length, all: total })}</T>
            {list.map((b) => (
              <Shine key={b.icon} rarity={b.rarity} color={b.color}>
              <View style={{ borderRadius: 16, padding: 14, gap: 4, backgroundColor: colors.card, borderLeftWidth: 6, borderLeftColor: b.color }}>
                <T big>{`${b.icon} ${b.title}`}</T>
                <T dim>{`${b.level} · ${b.goal}`}</T>
              </View>
              </Shine>
            ))}
          </>
        )}
      </Screen>
    );
  }
  return (
    <Screen>
      {title}
      {tabs}
      {entries.length === 0 && <T dim>{t('Nichts zu sehen: noch keine Einträge, oder das Teilen ist abgeschaltet.')}</T>}
      {entries.map((e) => (
        <Card key={e.key}>
          <T>{drinkIcon(e.drink)} {t(e.drink)}{e.place ? ` · ${e.place}` : ''}</T>
          <T dim>{dateTime(e.at)}{lasted(e.at, e.until) ? ` · ${lasted(e.at, e.until)}` : ''}</T>
        </Card>
      ))}
    </Screen>
  );
}
