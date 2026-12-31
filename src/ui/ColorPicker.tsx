// SPDX-License-Identifier: GPL-3.0-or-later
// Our own colour picker: the browser's one looks different everywhere and cannot be styled.
import { useState, type PointerEvent } from 'react';

type Hsv = [h: number, s: number, v: number];

const toHsv = (hex: string): Hsv => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? d / v : 0, v];
};
const toHex = ([h, s, v]: Hsv) =>
  '#' + [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0');
  }).join('');

/** Where the finger is inside the element, from 0 to 1, for as long as it stays down. */
const dragged = (move: (x: number, y: number) => void) => {
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const part = (n: number) => Math.max(0, Math.min(1, n));
    move(part((e.clientX - box.left) / box.width), part((e.clientY - box.top) / box.height));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); },
  };
};

const knob = (left: string, top: string, color: string) => (
  <div style={{ position: 'absolute', left, top, width: 24, height: 24, margin: -12, borderRadius: 12, background: color, border: '3px solid #fff', boxSizing: 'border-box', boxShadow: '0 1px 5px rgba(0,0,0,0.6)', pointerEvents: 'none' }} />
);

export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // Kept here: a grey has no hue of its own, and the slider must not jump back to red.
  const [hsv, setHsv] = useState(() => toHsv(value));
  const [h, s, v] = hsv;
  const set = (next: Hsv) => {
    setHsv(next);
    onChange(toHex(next));
  };
  const hue = toHex([h, 1, 1]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, padding: '4px 0 8px' }}>
      <div {...dragged((x, y) => set([h, x, 1 - y]))} style={{ position: 'relative', height: 170, borderRadius: 14, touchAction: 'none', cursor: 'crosshair', background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hue})` }}>
        {knob(`${s * 100}%`, `${(1 - v) * 100}%`, toHex(hsv))}
      </div>
      <div {...dragged((x) => set([x * 359.9, s, v]))} style={{ position: 'relative', height: 16, margin: '0 12px', borderRadius: 8, touchAction: 'none', cursor: 'pointer', background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }}>
        {knob(`${h / 3.6}%`, '50%', hue)}
      </div>
    </div>
  );
}
