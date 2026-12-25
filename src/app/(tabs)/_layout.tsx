// SPDX-License-Identifier: GPL-3.0-or-later
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/lib/i18n';
import { Tabs } from 'expo-router/js-tabs';
import { Image, Text, View, useWindowDimensions } from 'react-native';

import { useColors } from '@/ui';
import { useTestMode } from '@/lib/devMode';
import { useView, VIEWS } from '@/lib/views';
import { NotifyStrip } from '@/ui/InstallHint';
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
  const { width } = useWindowDimensions();
  // The bar names what you are looking at, so that no page needs a heading of its own.
  const [now] = useView<string>('now', 'now');
  const [friends] = useView<string>('friends', 'list');
  const [history] = useView<string>('history', 'Verlauf');
  const viewName = (page: keyof typeof VIEWS, view: string) => t(VIEWS[page].items.find(([v]) => v === view)![2]);
  const size = (title: string) => Math.min(18, (width - 60) / ((title.length + 13) * 0.57));
  const heading = (title: string) => ({
    // App icon and name, with the page in bold behind it. One line: a long title gets smaller.
    headerTitle: () => (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: width - 16 }}>
        <Image source={require('../../../assets/images/logo-app.webp')} style={{ width: 26, height: 26 }} />
        {/* Both the same size, so it reads as one line; the name in bold, the page in normal weight. */}
        <Text numberOfLines={1} style={{ color: c.text, fontWeight: '800', fontSize: size(title) }}>{t('DurstRadar')} ·</Text>
        <Text numberOfLines={1} style={{ flexShrink: 1, color: c.text, fontSize: size(title) }}>{title}</Text>
      </View>
    ),
  });
  // Wide screens get a sidebar; it says where you are, so the header can go.
  const side = wide ? ({ tabBarPosition: 'left', headerShown: false } as const) : {};
  return (
    <View style={{ flex: 1 }}>
      {testing && (
        <Text style={{ backgroundColor: '#ef4444', color: '#fff', textAlign: 'center', fontWeight: '700', padding: 4 }}>{t('🛠️ Testmodus aktiv: Freunde sehen nichts')}</Text>
      )}
      <NotifyStrip />
    <Tabs tabBar={wide ? (props) => <Sidebar {...props} /> : undefined} screenOptions={{
      tabBarActiveTintColor: c.text,
      headerTitleAlign: 'center',
      // Lower than the usual bar; the screens below need the room.
      headerStyle: { height: 46 + insets.top },
      ...side,
    }}>
      <Tabs.Screen name="index" options={{ tabBarButtonTestID: 'tour-page-index', title: t('Übersicht'), tabBarIcon: icon('🍺'), ...heading(viewName('index', now)) }} />
      <Tabs.Screen name="map" options={{ tabBarButtonTestID: 'tour-page-map', title: t('Karte'), tabBarIcon: icon('🗺️'), ...heading(t('Karte')) }} />
      <Tabs.Screen name="friends" options={{ tabBarButtonTestID: 'tour-page-friends', title: t('Freunde'), tabBarIcon: icon('👥'), ...heading(viewName('friends', friends)) }} />
      <Tabs.Screen name="history" options={{ tabBarButtonTestID: 'tour-page-history', title: t('Logbuch'), tabBarIcon: icon('📖'), ...heading(viewName('history', history)) }} />
      <Tabs.Screen name="profile" options={{ tabBarButtonTestID: 'tour-page-profile', title: t('Profil'), tabBarIcon: icon('⚙️'), ...heading(t('Profil')) }} />
    </Tabs>
      <Tour />
    </View>
  );
}
