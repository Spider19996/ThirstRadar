// SPDX-License-Identifier: GPL-3.0-or-later
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { wornEffect } from '@/lib/badges';

/** How far around the card the mask reaches, so that it does not cut off a glow. */
const AROUND = 10;

/**
 * A card with its badge sitting in the frame. Line, glow and animation fade out softly where the text
 * is, by a hole with blurred edges in the card itself: nothing is painted over them, so no box shows.
 */
export function Framed({ tag, effect, children }: { tag: ReactNode; effect: ReturnType<typeof wornEffect>; children: ReactNode }) {
  const [width, setWidth] = useState(0);
  if (!tag) return <View>{children}</View>;
  const hole = `<svg xmlns='http://www.w3.org/2000/svg'><filter id='f' x='-50%' y='-100%' width='200%' height='300%'><feGaussianBlur stdDeviation='1.5'/></filter><mask id='m'><rect width='100%' height='100%' fill='white'/><rect x='${AROUND + 16}' y='3' width='${width}' height='10' rx='5' filter='url(#f)'/></mask><rect width='100%' height='100%' mask='url(#m)'/></svg>`;
  const mask = `url("data:image/svg+xml,${encodeURIComponent(hole)}")`;
  return (
    <View style={{ marginTop: 4, flexGrow: 1 }}>
      <View style={{ flexGrow: 1, margin: -AROUND, padding: AROUND, ...({ maskImage: mask, WebkitMaskImage: mask, maskSize: '100% 100%', WebkitMaskSize: '100% 100%' } as object) }}>{children}</View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ position: 'absolute', top: -10, left: 16, maxWidth: '80%', paddingHorizontal: 8 }}>
        {tag}
      </View>
    </View>
  );
}
