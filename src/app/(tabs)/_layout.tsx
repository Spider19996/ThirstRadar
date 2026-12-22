// SPDX-License-Identifier: GPL-3.0-or-later
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/lib/i18n';
import { Tabs } from 'expo-router/js-tabs';
import { Image, Text, View } from 'react-native';

import { useColors } from '@/ui';
import { useTestMode } from '@/lib/devMode';
import { useWide } from '@/ui/layout';
import { Sidebar } from '@/ui/Sidebar';
import { Tour } from '@/ui/Tour';

const icon = (emoji: string) =>
  function TabIcon() {
    return <Text style={{ fontSize: 20 }}>{emoji}</Text>;
  };

export default function TabsLayout() {
  const c = useColors();
  const wide = useWide();
  const testing = useTestMode();
  const insets = useSafeAreaInsets();
  // Wide screens get a sidebar; it says where you are, so the header can go.
  const side = wide ? ({ tabBarPosition: 'left', headerShown: false } as const) : {};
  return (
    <View style={{ flex: 1 }}>
      {testing && (
        <Text style={{ backgroundColor: '#ef4444', color: '#fff', textAlign: 'center', fontWeight: '700', padding: 4 }}>{t('🛠️ Testmodus aktiv: Freunde sehen nichts')}</Text>
      )}
    <Tabs tabBar={wide ? (props) => <Sidebar {...props} /> : undefined} screenOptions={{
      tabBarActiveTintColor: c.text,
      headerTitleAlign: 'center',
      // Lower than the usual bar; the screens below need the room.
      headerStyle: { height: 46 + insets.top },
      // App icon and name, with the page behind it.
      headerTitle: ({ children }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Image source={require('../../../assets/images/logo-app.webp')} style={{ width: 26, height: 26 }} />
          <Text numberOfLines={1} style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>{t('DurstRadar')}</Text>
          <Text numberOfLines={1} style={{ color: c.dim, fontSize: 16 }}>· {children}</Text>
        </View>
      ),
      ...side,
    }}>
      <Tabs.Screen name="index" options={{ tabBarButtonTestID: 'tour-page-index', title: t('Übersicht'), tabBarIcon: icon('🍺') }} />
      <Tabs.Screen name="map" options={{ tabBarButtonTestID: 'tour-page-map', title: t('Karte'), tabBarIcon: icon('🗺️') }} />
      <Tabs.Screen name="friends" options={{ tabBarButtonTestID: 'tour-page-friends', title: t('Freunde'), tabBarIcon: icon('👥') }} />
      <Tabs.Screen name="history" options={{ tabBarButtonTestID: 'tour-page-history', title: t('Logbuch'), tabBarIcon: icon('📖') }} />
      <Tabs.Screen name="profile" options={{ tabBarButtonTestID: 'tour-page-profile', title: t('Profil'), tabBarIcon: icon('⚙️') }} />
    </Tabs>
      <Tour />
    </View>
  );
}
