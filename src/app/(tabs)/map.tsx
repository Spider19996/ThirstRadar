// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { api } from '@/data';
import type { Checkin } from '@/data/types';
import { navigateTo } from '@/lib/device';
import { mapHtml } from '@/lib/mapHtml';
import { useData } from '@/lib/useData';
import { T, useColors } from '@/ui';
import { Map } from '@/ui/Map';

export default function MapScreen() {
  const [checkins] = useData<Checkin[]>(load, []);
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const target = checkins.find((c) => c.id === focus)?.position;
  const markers = checkins.flatMap((c) =>
    c.position ? [{ ...c.position, label: t('{name} trinkt {drink}', { name: c.userName, drink: t(c.drink) }) }] : [],
  );
  // The page is only rebuilt when the markers change, so refreshing keeps the current zoom.
  const html = mapHtml(markers, target && { ...target, label: '' }, { navigate: true });
  return (
    <View style={{ flex: 1, backgroundColor: useColors().bg }}>
      {markers.length === 0 && (
        <View style={{ padding: 12 }}>
          <T dim>{t('Gerade teilt niemand seinen Standort.')}</T>
        </View>
      )}
      <Map html={html} onPick={navigateTo} />
    </View>
  );
}

const load = () => api.activeCheckins();
