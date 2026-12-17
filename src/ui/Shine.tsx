// SPDX-License-Identifier: GPL-3.0-or-later
// Rare badges stand out: from red on they glow, from purple on a shine runs across them.
import type { ReactNode } from 'react';
import { View } from 'react-native';

const SWEEP = '@keyframes badge-shine{0%{transform:translateX(-100%)}60%,100%{transform:translateX(100%)}}@media (prefers-reduced-motion:reduce){[data-shine]{display:none}}';

export function Shine({ rarity, color, radius = 16, children }: { rarity: number; color: string; radius?: number; children: ReactNode }) {
  if (rarity < 4) return <>{children}</>;
  return (
    <View style={{ flexGrow: 1, borderRadius: radius, boxShadow: `0 0 ${rarity >= 6 ? 18 : 10}px ${color}` }}>
      {children}
      {rarity >= 5 && (
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: radius, pointerEvents: 'none' }}>
          <style>{SWEEP}</style>
          <div data-shine="" style={{ position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent 35%, ${color}55 50%, transparent 65%)`, animation: 'badge-shine 3s ease-in-out infinite' }} />
        </div>
      )}
    </View>
  );
}
