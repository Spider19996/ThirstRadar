// SPDX-License-Identifier: GPL-3.0-or-later
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useRef, useState } from 'react';
import { t } from '@/lib/i18n';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useSession } from '@/lib/session';
import { notice, Screen, T, useColors } from '@/ui';
import { Avatar } from '@/ui/Avatar';

export default function ProfileScreen() {
  const me = useSession()!;
  const colors = useColors();
  const item = (section: string, icon: string, title: string) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/settings/[section]', params: { section } })}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16,
        backgroundColor: colors.card, opacity: pressed ? 0.6 : 1,
      })}>
      <Text style={{ fontSize: 20 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <T>{t(title)}</T>
      </View>
      <Text style={{ color: colors.dim, fontSize: 20 }}>›</Text>
    </Pressable>
  );

  const [dev, setDev] = useState(false);
  const taps = useRef(0);
  useFocusEffect(
    useCallback(() => {
      taps.current = 0;
      AsyncStorage.getItem('devMode').then((v) => setDev(!!v));
    }, []),
  );

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Avatar data={me.avatar} size={96} />
        <T big>{me.name}</T>
      </View>
      {item('profile', '🙂', 'Name und Bild')}
      {item('body', '⚖️', 'Körperdaten')}
      {item('drinks', '🍺', 'Getränke und Umdrehungen')}
      {item('spots', '📍', 'Meine Orte')}
      {item('look', '🎨', 'Darstellung')}
      {item('privacy', '🔒', 'Privatsphäre')}
      {item('account', '🔑', 'Konto und Sicherung')}
      {dev && item('dev', '🛠️', 'Entwickler')}
      {/* As on Android: seven taps on this text open the developer menu. */}
      <Pressable
        onPress={async () => {
          if (dev || (taps.current += 1) < 7) return;
          await AsyncStorage.setItem('devMode', '1');
          setDev(true);
          notice(t('Entwickler-Menü aktiviert.'));
        }}>
        <T dim>{t('DurstRadar ist freie Software unter der GPL-3.0-or-later, ohne jede Gewährleistung.')}</T>
      </Pressable>
    </Screen>
  );
}
