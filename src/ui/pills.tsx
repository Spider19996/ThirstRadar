// SPDX-License-Identifier: GPL-3.0-or-later
// The small rimmed controls the badge page and the ranking share.
import { Pressable, Text } from 'react-native';

import { useColors } from '.';

export const RIM = 'rgba(253, 246, 227, 0.3)';

/** Low and rimmed like the buttons on the badge cards, filled once it is on. */
export const toolStyle = (colors: ReturnType<typeof useColors>, on: boolean) =>
  ({ height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? colors.accent : RIM, backgroundColor: on ? colors.accent : colors.bg }) as const;

/** One choice behind a funnel. `narrow` ones stand three in a row, else two. */
export function Option({ label, on, onPress, role, narrow }: { label: string; on: boolean; onPress: () => unknown; role: 'switch' | 'radio'; narrow?: boolean }) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole={role} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={({ pressed }) => [toolStyle(colors, on), { flexGrow: 1, flexBasis: narrow ? '30%' : '45%', paddingHorizontal: 8 }, pressed && { transform: [{ scale: 0.95 }] }]}>
      <Text numberOfLines={1} style={{ color: on ? colors.onAccent : colors.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

/** The ⓘ of the other pages, without a button around it: help is not reached for often. */
export function Help({ on, label, onPress }: { on: boolean; label: string; onPress: () => unknown }) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: on }} hitSlop={10} onPress={onPress} style={{ width: 24, height: 34, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: on ? colors.accent : colors.text, fontSize: 18, fontWeight: '600' }}>ⓘ</Text>
    </Pressable>
  );
}
