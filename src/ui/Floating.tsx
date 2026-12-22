// SPDX-License-Identifier: GPL-3.0-or-later
import { Pressable, View } from 'react-native';

import { Plus, useColors } from '.';
import { useContentWidth } from './layout';

/** A round "＋" button that floats at the bottom right, above whatever comes below it. */
export function Floating({ label, onPress, testID }: { label: string; onPress: () => unknown; testID?: string }) {
  const c = useColors();
  const maxWidth = useContentWidth();
  return (
    <View style={{ height: 0, zIndex: 1, width: '100%', maxWidth, alignSelf: 'center' }}>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: 8, bottom: 8, alignItems: 'flex-end' }}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          style={({ pressed }) => ({ borderRadius: 999, backgroundColor: c.card, borderWidth: 1, borderColor: c.accent, width: 46, height: 46, alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 10px rgba(0,0,0,0.5)', opacity: pressed ? 0.6 : 1 })}>
          <Plus size={16} color={c.text} />
        </Pressable>
      </View>
    </View>
  );
}
