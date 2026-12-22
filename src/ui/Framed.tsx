// SPDX-License-Identifier: GPL-3.0-or-later
import { useState, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import type { wornEffect } from '@/lib/badges';
import { useColors } from '@/ui';

/**
 * A card with its badge sitting in the frame. Above the card everything is cut away where the badge
 * is, line and glow alike; inside, the card's own colours cover them, so no box shows around the text.
 */
export function Framed({ tag, effect, children }: { tag: ReactNode; effect: ReturnType<typeof wornEffect>; children: ReactNode }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  if (!tag) return <View>{children}</View>;
  const [left, right, far] = [16, 16 + width, 40];
  const clipPath = `polygon(-${far}px -${far}px, ${left}px -${far}px, ${left}px 0, ${right}px 0, ${right}px -${far}px, calc(100% + ${far}px) -${far}px, calc(100% + ${far}px) calc(100% + ${far}px), -${far}px calc(100% + ${far}px))`;
  return (
    <View style={{ marginTop: 8 }}>
      <View style={{ clipPath } as ViewStyle}>{children}</View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ position: 'absolute', top: -10, left, maxWidth: '80%', paddingHorizontal: 8 }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 10, height: 10, backgroundColor: colors.card }}>
          <View style={{ flex: 1, backgroundColor: effect?.color, opacity: effect ? 0.14 : 0 }} />
        </View>
        {tag}
      </View>
    </View>
  );
}
