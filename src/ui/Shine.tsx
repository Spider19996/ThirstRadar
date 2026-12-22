// SPDX-License-Identifier: GPL-3.0-or-later
// The rarer a badge, the finer it looks; each colour keeps what the one before has and adds to it:
// white (silver) a metal rim, yellow an inner shimmer, green a soft glow, blue lets the glow breathe,
// red a slow sheen, purple a hairline and two glints, orange a golden light going round the rim.
// A rarity below 0 is a badge not earned: nothing at all.
import type { CSSProperties, ReactNode } from 'react';
import { View } from 'react-native';

import { useEffectsOff } from '@/lib/effects';

/** White would vanish on a light background, so its metal is a grey silver. */
export const SILVER = '#a3abba';
// Highlight, body and shade of each colour's metal.
const METALS = [
  ['#ffffff', SILVER, '#737c8c'],
  ['#fff3b0', '#eab308', '#9a7400'],
  ['#c9f7d1', '#3fb950', '#1f7a31'],
  ['#d3e4ff', '#3b82f6', '#1e4fa8'],
  ['#ffd5d5', '#ef4444', '#9f1d1d'],
  ['#eedbff', '#a855f7', '#6b21a8'],
  ['#fff1b8', '#f97316', '#b45309'],
];
// The soft light around the box: size and opacity.
const GLOW = [[5, '55'], [6, '55'], [10, '77'], [10, '88'], [12, '99'], [14, 'aa'], [16, 'bb']] as const;

const CSS = `
@property --badge-turn{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes badge-breathe{0%,100%{opacity:.2}50%{opacity:.8}}
@keyframes badge-shine{0%{transform:translateX(-100%)}35%,100%{transform:translateX(100%)}}
@keyframes badge-spark{0%,70%,100%{opacity:0;transform:scale(.4) rotate(0)}85%{opacity:1;transform:scale(1) rotate(45deg)}}
@keyframes badge-race{to{--badge-turn:360deg}}
@media (prefers-reduced-motion:reduce){[data-effect]{animation:none!important}[data-effect=shine],[data-effect=spark]{display:none}}`;

// Where the glints sit, and when each lights up.
const SPARKS = [['89%', '5%', 0], ['5%', '84%', 2.5], ['5%', '6%', 1.2], ['89%', '82%', 3.7]] as const;

export function Shine({ rarity, color, radius = 16, children }: { rarity: number; color: string; radius?: number; children: ReactNode }) {
  const off = useEffectsOff();
  if (rarity < 0 || off) return <>{children}</>;
  const [light, metal, shade] = METALS[rarity];
  const [size, alpha] = GLOW[rarity];
  const over: CSSProperties = { position: 'absolute', inset: 0, borderRadius: radius, pointerEvents: 'none' };
  // Only the rim of the box is painted.
  const rim: CSSProperties = {
    ...over,
    padding: rarity === 6 ? 3 : 2,
    WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
    WebkitMaskComposite: 'xor',
    maskComposite: 'exclude',
  };
  return (
    <View style={{ flexGrow: 1, borderRadius: radius, boxShadow: `0 0 ${size}px ${metal}${alpha}` }}>
      {children}
      <style>{CSS}</style>
      {rarity >= 1 && <div style={{ ...over, boxShadow: `inset 0 0 ${8 + rarity}px ${metal}66` }} />}
      {rarity >= 3 && <div data-effect="breathe" style={{ ...over, boxShadow: `0 0 ${8 + rarity * 2}px ${metal}`, animation: 'badge-breathe 5s ease-in-out infinite' }} />}
      {rarity >= 4 && (
        <div style={{ ...over, overflow: 'hidden' }}>
          <div data-effect="shine" style={{ position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent 38%, ${metal}33 45%, ${light}88 50%, ${metal}33 55%, transparent 62%)`, animation: 'badge-shine 7s ease-in-out infinite' }} />
        </div>
      )}
      <div style={{ ...rim, background: `linear-gradient(135deg, ${light}, ${metal} 25%, ${shade} 45%, ${metal} 60%, ${light} 75%, ${metal} 88%, ${shade})` }} />
      {rarity >= 5 && <div style={{ position: 'absolute', inset: 4, borderRadius: radius - 4, border: `1px solid ${rarity === 6 ? '#ffc94d' : color}aa`, pointerEvents: 'none' }} />}
      {rarity === 6 && <div data-effect="race" style={{ ...rim, background: 'conic-gradient(from var(--badge-turn), transparent 55%, #ffd36b 72%, #fff 78%, #ffd36b 84%, transparent)', animation: 'badge-race 8s linear infinite' }} />}
      {rarity >= 5 &&
        SPARKS.slice(0, rarity === 6 ? 4 : 2).map(([left, top, delay]) => (
          <div key={left + top} data-effect="spark" style={{ position: 'absolute', left, top, pointerEvents: 'none', color: light, textShadow: `0 0 6px ${shade}`, fontSize: rarity === 6 ? 13 : 11, opacity: 0, animation: `badge-spark 5s ease-in-out ${delay}s infinite` }}>
            ✦
          </div>
        ))}
    </View>
  );
}
