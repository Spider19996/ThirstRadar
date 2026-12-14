// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';

import { useColors } from '@/ui';

const icon = (emoji: string) =>
  function TabIcon() {
    return <Text style={{ fontSize: 20 }}>{emoji}</Text>;
  };

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: c.text }}>
      <Tabs.Screen name="index" options={{ title: t('Jetzt'), tabBarIcon: icon('🍺') }} />
      <Tabs.Screen name="map" options={{ title: t('Karte'), tabBarIcon: icon('🗺️') }} />
      <Tabs.Screen name="friends" options={{ title: t('Freunde'), tabBarIcon: icon('👥') }} />
      <Tabs.Screen name="history" options={{ title: t('Verlauf'), tabBarIcon: icon('📖') }} />
      <Tabs.Screen name="profile" options={{ title: t('Profil'), tabBarIcon: icon('⚙️') }} />
    </Tabs>
  );
}
