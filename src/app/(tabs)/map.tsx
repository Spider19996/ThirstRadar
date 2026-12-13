// SPDX-License-Identifier: GPL-3.0-or-later
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { api } from '@/data';
import type { Checkin } from '@/data/types';
import { mapHtml } from '@/lib/mapHtml';
import { useData } from '@/lib/useData';
import { T, useColors } from '@/ui';
import { Map } from '@/ui/Map';

export default function MapScreen() {
  const [checkins] = useData<Checkin[]>(load, []);
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const target = checkins.find((c) => c.id === focus)?.position;
  const markers = checkins.flatMap((c) =>
    c.position ? [{ ...c.position, label: `${c.userName}: ${c.drink}` }] : [],
  );
  // The page is only rebuilt when the markers change, so refreshing keeps the current zoom.
  const html = mapHtml(markers, target && { ...target, label: '' });
  return (
    <View style={{ flex: 1, backgroundColor: useColors().bg }}>
      {markers.length === 0 && (
        <View style={{ padding: 12 }}>
          <T dim>Gerade teilt niemand seinen Standort.</T>
        </View>
      )}
      <Map html={html} />
    </View>
  );
}

const load = () => api.activeCheckins();
