// SPDX-License-Identifier: GPL-3.0-or-later
// The rarer a badge, the bigger the show. The first three are calm (silver rim, gold shimmer, green
// glow); from there each brings a scene of its own: blue waves, red rising embers, purple a nebula
// with stars, orange a corona of rays, circling light and golden sparks.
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
@keyframes badge-wave{to{background-position-x:120px}}
@keyframes badge-rise{0%{transform:translateY(0) scale(1);opacity:0}15%{opacity:1}100%{transform:translateY(-70px) scale(.3);opacity:0}}
@keyframes badge-twinkle{0%,100%{opacity:.15}50%{opacity:1}}
@keyframes badge-drift{0%,100%{transform:translate(-8%,-4%) scale(1)}50%{transform:translate(8%,6%) scale(1.15)}}
@media (prefers-reduced-motion:reduce){[data-effect]{animation:none!important}[data-effect=shine],[data-effect=spark],[data-effect=ember]{display:none}}`;

// Embers and golden sparks: from the left, delay, size.
const EMBERS = [[8, 0, 5], [22, 1.7, 3], [37, 0.8, 4], [55, 2.4, 3], [68, 0.3, 5], [81, 1.3, 3], [93, 2, 4]] as const;
const STARS = [[12, 22, 0], [27, 70, 1.1], [41, 12, 2], [63, 78, 0.5], [74, 30, 1.6], [86, 58, 2.6], [50, 48, 3.1], [18, 46, 2.2]] as const;
// Where the glints sit, and when each lights up.
const SPARKS = [['89%', '5%', 0], ['5%', '84%', 2.5], ['5%', '6%', 1.2], ['89%', '82%', 3.7]] as const;

/** How far a glow reaches past its box: the gap to the next one, so that it never lies on a neighbour. */
const REACH = 8;

export function Shine({ rarity, scene = rarity, color, radius = 16, children }: { rarity: number; /** Whose animation plays, in the colour of `rarity`. */ scene?: number; color: string; radius?: number; children: ReactNode }) {
  const off = useEffectsOff();
  if (rarity < 0 || off) return <>{children}</>;
  const [light, metal, shade] = METALS[rarity];
  const [size, alpha] = GLOW[rarity];
  // In its own colour a scene keeps its special shades; in another one it is tinted.
  const own = scene === rarity;
  const over: CSSProperties = { position: 'absolute', inset: 0, borderRadius: radius, pointerEvents: 'none' };
  // Only the rim of the box is painted.
  const rim: CSSProperties = {
    ...over,
    padding: scene === 6 ? 3 : 2,
    WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
    WebkitMaskComposite: 'xor',
    maskComposite: 'exclude',
  };
  return (
    <View style={{ flexGrow: 1, borderRadius: radius, boxShadow: `0 0 ${Math.min(size, REACH)}px ${metal}${alpha}` }}>
      {/* Behind the box, so that only what reaches past it shows. */}
      {scene === 6 && (
        <div data-effect="race" style={{ position: 'absolute', inset: -4, zIndex: -1, borderRadius: radius + 4, pointerEvents: 'none', filter: 'blur(3px)', background: `repeating-conic-gradient(from var(--badge-turn), ${own ? '#ffb020' : metal} 0deg 8deg, transparent 8deg 22deg, ${own ? '#ff5a1f' : shade} 22deg 28deg, transparent 28deg 45deg)`, animation: 'badge-race 14s linear infinite' }} />
      )}
      {children}
      <style>{CSS}</style>
      {scene === 3 && (
        <div style={{ ...over, overflow: 'hidden' }}>
          {[0, 1].map((n) => (
            <div key={n} data-effect="wave" style={{ position: 'absolute', left: 0, right: 0, bottom: -n * 6, height: '42%', background: `radial-gradient(60px 26px at 50% 100%, ${n ? (own ? '#67e8f9' : light) : metal}66, transparent 70%) repeat-x`, backgroundSize: '120px 100%', backgroundPosition: `${n * 60}px 0`, animation: `badge-wave ${n ? 5 : 8}s linear infinite ${n ? 'reverse' : ''}` }} />
          ))}
        </div>
      )}
      {(scene === 4 || scene === 6) && (
        <div style={{ ...over, overflow: 'hidden' }}>
          {scene === 4 && <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(0deg, ${metal}55, transparent 45%)` }} />}
          {EMBERS.map(([left, delay, dot]) => (
            <div key={left} data-effect="ember" style={{ position: 'absolute', left: `${left}%`, bottom: 2, width: dot, height: dot, borderRadius: dot, background: own ? (rarity === 6 ? '#ffe08a' : '#ff8a4c') : light, boxShadow: `0 0 ${dot * 2}px ${own ? (rarity === 6 ? '#ffb020' : '#ff3d1f') : metal}`, opacity: 0, animation: `badge-rise 3.2s ease-out ${delay}s infinite` }} />
          ))}
        </div>
      )}
      {scene === 5 && (
        <div style={{ ...over, overflow: 'hidden' }}>
          <div data-effect="drift" style={{ position: 'absolute', inset: '-10%', background: `radial-gradient(45% 55% at 20% 30%, ${metal}66, transparent 70%), radial-gradient(40% 50% at 80% 70%, ${own ? '#ec4899' : light}55, transparent 70%), radial-gradient(35% 45% at 70% 15%, ${own ? '#6366f1' : shade}55, transparent 70%)`, animation: 'badge-drift 11s ease-in-out infinite' }} />
          {STARS.map(([left, top, delay], n) => (
            <div key={left} data-effect="twinkle" style={{ position: 'absolute', left: `${left}%`, top: `${top}%`, width: n % 3 ? 2 : 3, height: n % 3 ? 2 : 3, borderRadius: 3, background: '#fff', boxShadow: '0 0 6px 1px ' + (own ? '#d8b4fe' : metal), opacity: 0.5, animation: `badge-twinkle 3s ease-in-out ${delay}s infinite` }} />
          ))}
        </div>
      )}
      {scene >= 1 && <div style={{ ...over, boxShadow: `inset 0 0 ${8 + scene}px ${metal}66` }} />}
      {scene >= 2 && <div data-effect="breathe" style={{ ...over, boxShadow: `0 0 ${REACH}px ${metal}`, animation: 'badge-breathe 5s ease-in-out infinite' }} />}
      {(scene === 4 || scene === 6) && (
        <div style={{ ...over, overflow: 'hidden' }}>
          <div data-effect="shine" style={{ position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent 38%, ${metal}33 45%, ${light}88 50%, ${metal}33 55%, transparent 62%)`, animation: 'badge-shine 7s ease-in-out infinite' }} />
        </div>
      )}
      <div style={{ ...rim, background: `linear-gradient(135deg, ${light}, ${metal} 25%, ${shade} 45%, ${metal} 60%, ${light} 75%, ${metal} 88%, ${shade})` }} />
      {scene >= 5 && <div style={{ position: 'absolute', inset: 4, borderRadius: radius - 4, border: `1px solid ${rarity === 6 ? '#ffc94d' : color}aa`, pointerEvents: 'none' }} />}
      {scene === 6 && <div data-effect="race" style={{ ...rim, background: `conic-gradient(from var(--badge-turn), transparent 55%, ${own ? '#ffd36b' : metal} 72%, #fff 78%, ${own ? '#ffd36b' : metal} 84%, transparent)`, animation: 'badge-race 8s linear infinite' }} />}
      {scene >= 5 &&
        SPARKS.slice(0, scene === 6 ? 4 : 2).map(([left, top, delay]) => (
          <div key={left + top} data-effect="spark" style={{ position: 'absolute', left, top, pointerEvents: 'none', color: light, textShadow: `0 0 6px ${shade}`, fontSize: scene === 6 ? 13 : 11, opacity: 0, animation: `badge-spark 5s ease-in-out ${delay}s infinite` }}>
            ✦
          </div>
        ))}
    </View>
  );
}
