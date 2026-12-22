// SPDX-License-Identifier: GPL-3.0-or-later
import { drinkIcon } from './drinks.ts';
import { t } from './i18n.ts';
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

type Out = { userId: string; userName: string; drink: string; position?: Position; createdAt: string; responses: { userId: string; name: string; kind: string; at?: number }[] };

/**
 * Where everybody is now: what they reported last wins, whether that was a check-in of their own or
 * saying they are coming to somebody else's.
 */
export const whereabouts = (checkins: Out[]) =>
  latestPerPerson(
    checkins
      .flatMap((c) => {
        const started = Date.parse(c.createdAt);
        return [
          { userId: c.userId, name: c.userName, drink: c.drink, position: c.position, joined: false, at: started },
          ...c.responses
            .filter((r) => r.kind === 'coming')
            .map((r) => ({ userId: r.userId, name: r.name, drink: c.drink, position: c.position, joined: true, at: r.at ?? started })),
        ];
      })
      .sort((a, b) => b.at - a.at),
  );

export type Spot = Position & { name: string; icon?: string };
export const SPOT_RADIUS = 100;
export const spotKey = (s: Spot) => `${s.lat},${s.lng}`;

/** The closest of your places that you are at, if any. */
export const spotAt = (spots: Spot[], here: Position) =>
  spots.filter((s) => meters(s, here) <= SPOT_RADIUS).sort((a, b) => meters(a, here) - meters(b, here))[0];

/** `inside` holds the spots you were at last time, so that each visit is announced once. */
export function enterSpots(spots: Spot[], inside: string[], here: Position) {
  // Leaving takes a bit more than arriving: a jumping position must not announce twice.
  const now = spots.filter((s) => meters(s, here) <= SPOT_RADIUS * (inside.includes(spotKey(s)) ? 1.5 : 1));
  return { inside: now.map(spotKey), entered: now.filter((s) => !inside.includes(spotKey(s))) };
}

/** A marker is either a finished line of text, or somebody and what they drink. */
export type Marker = Position & ({ label: string; icon?: string; name?: never; drink?: never } | { name: string; drink: string; label?: never; icon?: never });

/** "Micha, Robin trinken Bier": one line for each drink. */
function drinkLines(people: Marker[]) {
  const drinks = [...new Set(people.map((p) => p.drink!))];
  return drinks.map((drink) => {
    const names = people.filter((p) => p.drink === drink).map((p) => p.name!);
    return t(names.length > 1 ? '{name} trinken {drink}' : '{name} trinkt {drink}', { name: names.join(', '), drink: t(drink) });
  });
}

/** Markers closer than `radius` become one. */
export function groupMarkers(markers: Marker[], radius = 100) {
  const groups: (Position & { all: Marker[] })[] = [];
  for (const m of markers) {
    const near = groups.find((g) => meters(g, m) <= radius);
    if (near) near.all.push(m);
    else groups.push({ lat: m.lat, lng: m.lng, all: [m] });
  }
  return groups.map(({ lat, lng, all }) => ({
    lat,
    lng,
    count: all.length,
    // One drink for everybody here shows as that drink; a mix shows the toast.
    icon: [...new Set(all.map((m) => m.icon ?? drinkIcon(m.drink)))].length === 1 ? (all[0].icon ?? drinkIcon(all[0].drink)) : '🍻',
    labels: [...drinkLines(all.filter((m) => m.name !== undefined)), ...all.flatMap((m) => (m.label !== undefined ? [m.label] : []))],
  }));
}
