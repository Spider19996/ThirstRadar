// SPDX-License-Identifier: GPL-3.0-or-later
import type { Position } from '../data/types';

export function meters(a: Position, b: Position) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

export type Marker = { lat: number; lng: number; label: string };

/** Markers closer than `radius` become one, with a line for each. */
export function groupMarkers(markers: Marker[], radius = 50) {
  const groups: { lat: number; lng: number; labels: string[] }[] = [];
  for (const m of markers) {
    const near = groups.find((g) => meters(g, m) <= radius);
    if (near) near.labels.push(m.label);
    else groups.push({ lat: m.lat, lng: m.lng, labels: [m.label] });
  }
  return groups;
}
