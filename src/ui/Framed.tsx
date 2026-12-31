// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { wornEffect } from '@/lib/badges';
import { useColors } from '@/ui';

/**
 * A card with its badge sitting in the frame. Behind the text, line and glow fade out softly: a patch
 * in the colours of page and card, feathered at its edges, so that the glow is not cut off square.
 */
export function Framed({ tag, effect, children }: { tag: ReactNode; effect: ReturnType<typeof wornEffect>; children: ReactNode }) {
  const colors = useColors();
  if (!tag) return <View>{children}</View>;
  return (
    <View style={{ marginTop: 4, flexGrow: 1 }}>
      <View style={{ flexGrow: 1 }}>{children}</View>
      <View style={{ position: 'absolute', top: -10, left: 16, maxWidth: '80%', paddingHorizontal: 8 }}>
        <View style={{ position: 'absolute', left: 2, right: 2, top: 3, height: 14, borderRadius: 7, backgroundColor: colors.bg, boxShadow: `0 0 6px 3px ${colors.bg}` }} />
        <View style={{ position: 'absolute', left: 2, right: 2, top: 10, height: 9, borderBottomLeftRadius: 7, borderBottomRightRadius: 7, backgroundColor: colors.card }}>
          <View style={{ flex: 1, backgroundColor: effect?.color, opacity: effect ? 0.14 : 0 }} />
        </View>
        {tag}
      </View>
    </View>
  );
}
