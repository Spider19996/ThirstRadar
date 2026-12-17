// SPDX-License-Identifier: GPL-3.0-or-later
// The rarer a badge, the more it shows off. White has nothing; every colour after it has its own:
// yellow an inner rim, green a glow, blue a breathing glow, red a shine running across,
// purple sparkles on top of that, orange a light racing around the edge.
import type { CSSProperties, ReactNode } from 'react';
import { View } from 'react-native';

import { useEffectsOff } from '@/lib/effects';

const CSS = `
@property --badge-turn{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes badge-breathe{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes badge-shine{0%{transform:translateX(-100%)}60%,100%{transform:translateX(100%)}}
@keyframes badge-spark{0%,100%{opacity:0;transform:scale(.3) rotate(0)}50%{opacity:1;transform:scale(1.1) rotate(45deg)}}
@keyframes badge-race{to{--badge-turn:360deg}}
@media (prefers-reduced-motion:reduce){[data-effect]{animation:none!important}[data-effect=shine],[data-effect=spark]{display:none}}`;

// Where the sparkles sit, and when each lights up.
const SPARKS = [['6%', '12%', 0], ['88%', '8%', 0.7], ['94%', '70%', 1.4], ['10%', '82%', 2.1], ['52%', '4%', 1], ['70%', '90%', 0.3]] as const;

export function Shine({ rarity, color, radius = 16, children }: { rarity: number; color: string; radius?: number; children: ReactNode }) {
  const off = useEffectsOff();
  if (rarity < 1 || off) return <>{children}</>;
  const over: CSSProperties = { position: 'absolute', inset: 0, borderRadius: radius, pointerEvents: 'none' };
  return (
    <View style={{ flexGrow: 1, borderRadius: radius, ...((rarity === 2 || rarity === 4) && { boxShadow: `0 0 ${rarity === 2 ? 8 : 12}px ${color}` }) }}>
      {children}
      <style>{CSS}</style>
      {rarity === 1 && <div style={{ ...over, boxShadow: `inset 0 0 10px ${color}99` }} />}
      {(rarity === 3 || rarity >= 5) && <div data-effect="breathe" style={{ ...over, boxShadow: `0 0 ${rarity === 3 ? 14 : 20}px ${color}`, animation: `badge-breathe ${rarity === 6 ? 1.2 : 2.4}s ease-in-out infinite` }} />}
      {rarity >= 4 && (
        <div style={{ ...over, overflow: 'hidden' }}>
          <div data-effect="shine" style={{ position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent 35%, ${color}55 50%, transparent 65%)`, animation: `badge-shine ${rarity === 6 ? 2 : 3}s ease-in-out infinite` }} />
        </div>
      )}
      {rarity === 6 && (
        // Only the rim of the box is painted, with a bright tail that goes around.
        <div
          data-effect="race"
          style={{
            ...over,
            padding: 3,
            background: `conic-gradient(from var(--badge-turn), ${color}, #ffe066, #fff, ${color} 30%, transparent 55%, ${color})`,
            WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
            animation: 'badge-race 1.8s linear infinite',
          }}
        />
      )}
      {rarity >= 5 &&
        SPARKS.slice(0, rarity === 6 ? 6 : 4).map(([left, top, delay]) => (
          <div key={left} data-effect="spark" style={{ position: 'absolute', left, top, pointerEvents: 'none', color: rarity === 6 ? '#ffe066' : '#fff', textShadow: `0 0 6px ${color}`, fontSize: rarity === 6 ? 15 : 12, opacity: 0, animation: `badge-spark 2.8s ease-in-out ${delay}s infinite` }}>
            ✦
          </div>
        ))}
    </View>
  );
}
