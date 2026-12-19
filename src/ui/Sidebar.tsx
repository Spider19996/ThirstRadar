// SPDX-License-Identifier: GPL-3.0-or-later
// The list of pages on a wide screen, with the views of the open page right under it instead of in a bar at the bottom.
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { useView, VIEWS } from '@/lib/views';
import { Plus, useColors } from '.';

function Views({ route }: { route: string }) {
  const c = useColors();
  const spec = VIEWS[route];
  const [view, setView] = useView<string>(spec.page, spec.items[0][0]);
  return (
    <View style={{ marginLeft: 22, marginBottom: 6, gap: 2 }}>
      {spec.items.map(([key, icon, label]) => (
        <Pressable
          key={key}
          testID={`tour-tab-${spec.page}-${key}`}
          accessibilityRole="tab"
          accessibilityState={{ selected: key === view }}
          onPress={() => setView(key)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: key === view ? c.card : 'transparent', opacity: pressed ? 0.6 : 1 })}>
          {icon === '＋' ? <View style={{ width: 18, alignItems: 'center' }}><Plus size={14} color={c.text} /></View> : <Text style={{ fontSize: 15 }}>{icon}</Text>}
          <Text style={{ color: key === view ? c.text : c.dim, fontSize: 14, fontWeight: key === view ? '700' : '400' }}>{t(label)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Sidebar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  return (
    <View accessibilityRole="tablist" style={{ width: 220, paddingTop: 16, paddingHorizontal: 8, backgroundColor: c.bg, borderRightWidth: 1, borderRightColor: c.card }}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        return (
          <View key={route.key}>
            <Pressable
              testID={`tour-page-${route.name}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => navigateToTab(route.key)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, marginBottom: 4, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: focused ? c.card : 'transparent', opacity: pressed ? 0.6 : 1 })}>
              {options.tabBarIcon?.({ focused, color: c.text, size: 20 })}
              <Text style={{ color: c.text, fontSize: 16 }}>{options.title ?? route.name}</Text>
            </Pressable>
            {focused && VIEWS[route.name] && <Views route={route.name} />}
          </View>
        );
      })}
    </View>
  );
}
