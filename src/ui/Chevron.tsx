// SPDX-License-Identifier: GPL-3.0-or-later
// A thin arrow head drawn as a line, so that it looks the same everywhere instead of depending on a font.
import Svg, { Path } from 'react-native-svg';

const POINTS = { left: 'M15 5l-7 7 7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7' } as const;

export function Chevron({ dir, color, size = 22 }: { dir: keyof typeof POINTS; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <Path d={POINTS[dir]} />
    </Svg>
  );
}
