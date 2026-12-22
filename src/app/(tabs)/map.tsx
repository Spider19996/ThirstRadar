// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Checkin, Position } from '@/data/types';
import { currentPosition, navigateTo } from '@/lib/device';
import { whereabouts } from '@/lib/geo';
import { mapHtml } from '@/lib/mapHtml';
import { getHome, getSpots } from '@/lib/prefs';
import { useData } from '@/lib/useData';
import { Updating, useLooking } from '@/ui/Loading';
import { T, useColors } from '@/ui';
import { Map } from '@/ui/Map';

export default function MapScreen() {
  const [checkins] = useData<Checkin[]>(load, []);
  const looking = useLooking();
  const colors = useColors();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  // One pin per person: where they had their latest drink.
  const people = whereabouts(checkins);
  const wanted = checkins.find((c) => c.id === focus)?.userId;
  const target = people.find((p) => p.userId === wanted)?.position;
  const markers = people.flatMap((p) => (p.position ? [{ ...p.position, name: p.name, drink: p.drink }] : []));
  // Every visit starts the view afresh: everybody who is out, or else your own places, or else where you are.
  const [visit, setVisit] = useState(0);
  const [me, setMe] = useState<Position>();
  const [own, setOwn] = useState<(Position & { name: string; icon: string; home?: boolean })[]>([]);
  useFocusEffect(
    useCallback(() => {
      setVisit((v) => v + 1);
      Promise.all([getHome(), getSpots()])
        .then(([home, spots]) => setOwn([...(home ? [{ ...home, name: t('Zuhause'), icon: '🏠', home: true }] : []), ...spots.map((s) => ({ ...s, icon: s.icon ?? '📍' }))]))
        .catch(console.warn);
      currentPosition().then(setMe).catch(console.warn);
    }, []),
  );
  // The page is only rebuilt when the markers change, so refreshing keeps the current zoom.
  // Nor does it change with what the map itself remembers (view, what is hidden): that only counts from the next visit on.
  const content = JSON.stringify([markers, target, me, own]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => mapHtml(markers, target && { ...target, label: '' }, { navigate: true, me, own, switches: true }), [content, visit, colors]);
  return (
    <View testID="tour-map" style={{ flex: 1, backgroundColor: colors.bg }}>
      {markers.length === 0 && (
        <View style={{ padding: 12 }}>
          {looking ? <Updating /> : <T dim>{t('Gerade teilt niemand seinen Standort.')}</T>}
        </View>
      )}
      <Map key={visit} html={html} onPick={navigateTo} />
    </View>
  );
}

const load = () => api.activeCheckins();
