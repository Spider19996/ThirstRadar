// SPDX-License-Identifier: GPL-3.0-or-later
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
      <Tabs.Screen name="index" options={{ title: 'Jetzt', tabBarIcon: icon('🍺') }} />
      <Tabs.Screen name="map" options={{ title: 'Karte', tabBarIcon: icon('🗺️') }} />
      <Tabs.Screen name="friends" options={{ title: 'Freunde', tabBarIcon: icon('👥') }} />
      <Tabs.Screen name="ranking" options={{ title: 'Rangliste', tabBarIcon: icon('🏆') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('⚙️') }} />
    </Tabs>
  );
}
