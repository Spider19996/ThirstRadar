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
  const open = (section: string) => router.push({ pathname: '/settings/[section]', params: { section } });
  /** Entries that belong together share one card. */
  const group = (heading: string, entries: [section: string, icon: string, title: string][]) => (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.dim, fontSize: 13, fontWeight: '700', marginLeft: 4 }}>{t(heading).toUpperCase()}</Text>
      <View style={{ borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden' }}>
        {entries.map(([section, icon, title], i) => (
          <Pressable
            key={section}
            accessibilityRole="button"
            onPress={() => open(section)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13,
              borderTopWidth: i ? 1 : 0, borderTopColor: colors.bg, opacity: pressed ? 0.6 : 1,
            })}>
            <Text style={{ fontSize: 18, width: 26, textAlign: 'center' }}>{icon}</Text>
            <View style={{ flex: 1 }}>
              <T>{t(title)}</T>
            </View>
            <Text style={{ color: colors.dim, fontSize: 18 }}>›</Text>
          </Pressable>
        ))}
      </View>
    </View>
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
      <Pressable accessibilityRole="button" onPress={() => open('profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, backgroundColor: colors.card, padding: 14 }}>
        <Avatar data={me.avatar} size={64} plain />
        <View style={{ flex: 1 }}>
          <T big>{me.name}</T>
          <T dim>{t('Name und Bild')}</T>
        </View>
        <Text style={{ color: colors.dim, fontSize: 18 }}>›</Text>
      </Pressable>
      {group('Trinken', [['drinks', '🍺', 'Getränke und Umdrehungen'], ['body', '⚖️', 'Körperdaten'], ['spots', '📍', 'Meine Orte']])}
      {group('App', [['notify', '🔔', 'Benachrichtigungen'], ['look', '🎨', 'Darstellung'], ['privacy', '🔒', 'Privatsphäre']])}
      {group('Konto', [['account', '🔑', 'Konto und Sicherung'], ...(dev ? ([['dev', '🛠️', 'Entwickler']] as [string, string, string][]) : [])])}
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
