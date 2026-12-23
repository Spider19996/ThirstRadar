// SPDX-License-Identifier: GPL-3.0-or-later
// A list of pages in one card, as in the profile and in the account settings.
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { Card, useColors } from '.';

export type MenuEntry = [section: string, icon: string, title: string, hint?: string];

export function MenuGroup({ heading, entries }: { heading?: string; entries: MenuEntry[] }) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }}>
      {!!heading && <Text accessibilityRole="header" style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{t(heading)}</Text>}
      {/* Lines like those of the log: the sign in a circle, no rules between them. */}
      <Card tight>
        {entries.map(([section, icon, title, hint]) => (
          <Pressable
            key={section}
            testID={`tour-menu-${section}`}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/settings/[section]', params: { section } })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 20 }}>{icon}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{t(title)}</Text>
              {!!hint && <Text style={{ color: colors.dim, fontSize: 13 }}>{t(hint)}</Text>}
            </View>
            <Text style={{ color: colors.dim, fontSize: 18, paddingRight: 6 }}>›</Text>
          </Pressable>
        ))}
      </Card>
    </View>
  );
}
