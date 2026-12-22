// SPDX-License-Identifier: GPL-3.0-or-later
// One button in two halves: a pill with a line between them.
import { Fragment } from 'react';
import { Pressable, Text, View } from 'react-native';

import { showError, useColors } from '.';

type Half = { icon: string; label: string; onPress: () => unknown };

export function Pair({ halves, color }: { halves: Half[]; color: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 999, backgroundColor: color }}>
      {halves.map((h, i) => (
        <Fragment key={h.label}>
          {i > 0 && <View style={{ width: 1, height: 20, backgroundColor: c.text, opacity: 0.3 }} />}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={h.label}
            onPress={() => Promise.resolve(h.onPress()).catch(showError)}
            style={({ pressed }) => ({ minWidth: 40, minHeight: 36, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ color: c.text, fontSize: 15 }}>{h.icon}</Text>
          </Pressable>
        </Fragment>
      ))}
    </View>
  );
}
