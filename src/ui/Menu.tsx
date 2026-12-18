// SPDX-License-Identifier: GPL-3.0-or-later
// A list of pages in one card, as in the profile and in the account settings.
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { T, useColors } from '.';

export type MenuEntry = [section: string, icon: string, title: string, hint?: string];

export function MenuGroup({ heading, entries }: { heading?: string; entries: MenuEntry[] }) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }}>
      {!!heading && <Text style={{ color: colors.dim, fontSize: 13, fontWeight: '700', marginLeft: 4 }}>{t(heading).toUpperCase()}</Text>}
      <View style={{ borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden' }}>
        {entries.map(([section, icon, title, hint], i) => (
          <Pressable
            key={section}
            testID={`tour-menu-${section}`}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/settings/[section]', params: { section } })}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13,
              borderTopWidth: i ? 1 : 0, borderTopColor: colors.bg, opacity: pressed ? 0.6 : 1,
            })}>
            <Text style={{ fontSize: 18, width: 26, textAlign: 'center' }}>{icon}</Text>
            <View style={{ flex: 1 }}>
              <T>{t(title)}</T>
              {!!hint && <Text style={{ color: colors.dim, fontSize: 13 }}>{t(hint)}</Text>}
            </View>
            <Text style={{ color: colors.dim, fontSize: 18 }}>›</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
