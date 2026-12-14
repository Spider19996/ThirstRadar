// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Checkin, Position } from '@/data/types';
import { currentPosition, navigateTo } from '@/lib/device';
import { latestPerPerson } from '@/lib/geo';
import { mapHtml } from '@/lib/mapHtml';
import { useData } from '@/lib/useData';
import { T, useColors } from '@/ui';
import { Map } from '@/ui/Map';

export default function MapScreen() {
  const [checkins] = useData<Checkin[]>(load, []);
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  // One pin per person: where they had their latest drink. The list is sorted newest first.
  const latest = latestPerPerson(checkins);
  const wanted = checkins.find((c) => c.id === focus)?.userId;
  const target = latest.find((c) => c.userId === wanted)?.position;
  const markers = latest.flatMap((c) =>
    c.position ? [{ ...c.position, label: t('{name} trinkt {drink}', { name: c.userName, drink: t(c.drink) }) }] : [],
  );
  // Every visit starts the view afresh: everybody who is out, or else where you are.
  const [visit, setVisit] = useState(0);
  const [me, setMe] = useState<Position>();
  useFocusEffect(
    useCallback(() => {
      setVisit((v) => v + 1);
      currentPosition().then(setMe).catch(console.warn);
    }, []),
  );
  // The page is only rebuilt when the markers change, so refreshing keeps the current zoom.
  const html = mapHtml(markers, target && { ...target, label: '' }, { navigate: true, me });
  return (
    <View style={{ flex: 1, backgroundColor: useColors().bg }}>
      {markers.length === 0 && (
        <View style={{ padding: 12 }}>
          <T dim>{t('Gerade teilt niemand seinen Standort.')}</T>
        </View>
      )}
      <Map key={visit} html={html} onPick={navigateTo} />
    </View>
  );
}

const load = () => api.activeCheckins();
