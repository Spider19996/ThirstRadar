// SPDX-License-Identifier: GPL-3.0-or-later
import type { Position } from '../data/types';

export function meters(a: Position, b: Position) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

/** The first entry of each person; with a list sorted newest first that is their latest. */
export const latestPerPerson = <T extends { userId: string }>(list: T[]) =>
  list.filter((entry, i) => list.findIndex((other) => other.userId === entry.userId) === i);

type Out = { userId: string; userName: string; drink: string; position?: Position; createdAt: string; responses: { userId: string; name: string; kind: string }[] };

/**
 * Where everybody had their latest drink, from check-ins sorted newest first. Whoever said they are
 * coming drinks at that spot too, without a check-in of their own.
 */
export const whereabouts = (checkins: Out[]) =>
  latestPerPerson(
    checkins.flatMap((c) => [
      { userId: c.userId, name: c.userName, drink: c.drink, position: c.position, joined: false },
      ...c.responses.filter((r) => r.kind === 'coming').map((r) => ({ userId: r.userId, name: r.name, drink: c.drink, position: c.position, joined: true })),
    ]),
  );

export type Spot = Position & { name: string };
export const SPOT_RADIUS = 100;
export const spotKey = (s: Spot) => `${s.lat},${s.lng}`;

/** `inside` holds the spots you were at last time, so that each visit is announced once. */
export function enterSpots(spots: Spot[], inside: string[], here: Position) {
  // Leaving takes a bit more than arriving: a jumping position must not announce twice.
  const now = spots.filter((s) => meters(s, here) <= SPOT_RADIUS * (inside.includes(spotKey(s)) ? 1.5 : 1));
  return { inside: now.map(spotKey), entered: now.filter((s) => !inside.includes(spotKey(s))) };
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
