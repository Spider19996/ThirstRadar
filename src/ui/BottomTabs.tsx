// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { Pressable, Text, View } from 'react-native';

import { Plus, useColors } from '@/ui';
import { useWide } from '@/ui/layout';

/** The views of one page, at the bottom where a thumb reaches. On a wide screen the sidebar has them. */
export function BottomTabs<V extends string>({ testID, tabID, tabs, value, onChange }: {
  testID: string; /** Each tab is called this and its view, for the tutorial. */ tabID: string;
  tabs: (readonly [view: V, icon: string, label: string])[]; value: V; onChange: (view: V) => void;
}) {
  const colors = useColors();
  if (useWide()) return null;
  return (
    <View testID={testID} accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.card, paddingTop: 6, paddingBottom: 4 }}>
      {tabs.map(([v, icon, label]) => (
        <Pressable key={v} testID={`${tabID}-${v}`} accessibilityRole="tab" accessibilityState={{ selected: v === value }} onPress={() => onChange(v)} style={{ flex: 1, alignItems: 'center', gap: 2, opacity: v === value ? 1 : 0.55 }}>
          {icon === '＋' ? <View style={{ height: 27, justifyContent: 'center' }}><Plus color={colors.text} /></View> : <Text style={{ fontSize: 20 }}>{icon}</Text>}
          <Text style={{ color: colors.text, fontSize: 11, fontWeight: v === value ? '700' : '400' }}>{t(label)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
