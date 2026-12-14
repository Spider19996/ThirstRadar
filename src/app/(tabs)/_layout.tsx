// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';

import { useColors } from '@/ui';
import { useWide } from '@/ui/layout';

const icon = (emoji: string) =>
  function TabIcon() {
    return <Text style={{ fontSize: 20 }}>{emoji}</Text>;
  };

export default function TabsLayout() {
  const c = useColors();
  const wide = useWide();
  // Wide screens get a sidebar; it says where you are, so the header can go.
  const side = wide
    ? ({
        tabBarPosition: 'left', tabBarVariant: 'material', tabBarLabelPosition: 'beside-icon', headerShown: false,
        tabBarActiveBackgroundColor: c.card, tabBarStyle: { width: 220, paddingTop: 16 },
        tabBarItemStyle: { borderRadius: 12, marginBottom: 4 }, tabBarLabelStyle: { fontSize: 16 },
      } as const)
    : {};
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: c.text, ...side }}>
      <Tabs.Screen name="index" options={{ title: t('Jetzt'), tabBarIcon: icon('🍺') }} />
      <Tabs.Screen name="map" options={{ title: t('Karte'), tabBarIcon: icon('🗺️') }} />
      <Tabs.Screen name="friends" options={{ title: t('Freunde'), tabBarIcon: icon('👥') }} />
      <Tabs.Screen name="history" options={{ title: t('Verlauf'), tabBarIcon: icon('📖') }} />
      <Tabs.Screen name="profile" options={{ title: t('Profil'), tabBarIcon: icon('⚙️') }} />
    </Tabs>
  );
}
