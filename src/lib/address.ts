// SPDX-License-Identifier: GPL-3.0-or-later
// The address of a pin (OpenStreetMap Nominatim), kept on this device so each place is looked up once.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Position } from '@/data/types';

const KEY = 'addresses';
const key = (p: Position) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
let cache: Record<string, string> | undefined;
// Nominatim allows one request a second: lookups wait in line.
let line: Promise<unknown> = Promise.resolve();

const load = async () => (cache ??= JSON.parse((await AsyncStorage.getItem(KEY)) || '{}'));

/** A street with number and town, or the first parts of what the map calls it. Empty when unknown. */
export async function addressOf(p: Position): Promise<string> {
  const known = (await load())[key(p)];
  if (known) return known;
  const result = line.then(async () => {
    const row = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${p.lat}&lon=${p.lng}`)).json();
    const a = row?.address ?? {};
    const street = [a.road ?? a.pedestrian ?? a.footway ?? a.path, a.house_number].filter(Boolean).join(' ');
    const town = [a.postcode, a.city ?? a.town ?? a.village ?? a.municipality].filter(Boolean).join(' ');
    const text = [street || a.amenity || a.leisure || a.building, town].filter(Boolean).join(', ') || String(row?.display_name ?? '').split(', ').slice(0, 3).join(', ');
    if (text) {
      (await load())[key(p)] = text;
      await AsyncStorage.setItem(KEY, JSON.stringify(cache));
    }
    await new Promise((r) => setTimeout(r, 1100));
    return text;
  });
  line = result.catch(() => {});
  return result;
}

/** The address of `p`, once it is known. */
export function useAddress(p: Position | null | undefined) {
  const [text, setText] = useState('');
  useEffect(() => {
    setText('');
    if (!p) return;
    let stale = false;
    addressOf(p).then((a) => !stale && setText(a), () => {});
    return () => void (stale = true);
  }, [p?.lat, p?.lng]);
  return text;
}

/** Where an address is (OpenStreetMap Nominatim); null when the map does not know it. */
export async function findAddress(query: string): Promise<Position | null> {
  const [row] = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`)).json();
  return row ? { lat: Number(row.lat), lng: Number(row.lon) } : null;
}
