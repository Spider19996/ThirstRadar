// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useColors } from '.';

/** A frame with its heading on the line. */
export function Frame({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ marginTop: 10, borderWidth: 2, borderColor: c.accent, borderRadius: 20, gap: 6, padding: 4, paddingTop: 12 }}>
      <View style={{ position: 'absolute', top: -11, left: 14, paddingHorizontal: 6, backgroundColor: c.bg }}>
        <Text style={{ color: c.accent, fontSize: 14, fontWeight: '700' }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}
