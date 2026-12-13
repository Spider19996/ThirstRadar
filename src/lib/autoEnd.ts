// SPDX-License-Identifier: GPL-3.0-or-later
// Ends a check-in when you walk away from it. Android only; needs location access "all the time".
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { api, ready } from '@/data';
import type { Position } from '@/data/types';

const TASK = 'auto-end';
const RADIUS = 200;

export const supported = true;

TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (error) return;
  const { eventType, region } = data as { eventType: Location.GeofencingEventType; region: Location.LocationRegion };
  if (eventType !== Location.GeofencingEventType.Exit || !region.identifier) return;
  await ready;
  await api.endCheckin(region.identifier);
  await stop();
});

const meters = (a: Position, b: Position) => {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
};

/** Home is kept on this device only and never sent to anyone. */
export const getHome = async (): Promise<Position | null> => JSON.parse((await AsyncStorage.getItem('home')) || 'null');
export const setHome = (p: Position | null) => AsyncStorage.setItem('home', JSON.stringify(p));
export const isEnabled = async () => (await AsyncStorage.getItem('autoEnd')) === '1';

export async function setEnabled(on: boolean) {
  if (on) {
    const first = await Location.requestForegroundPermissionsAsync();
    const always = first.granted && (await Location.requestBackgroundPermissionsAsync()).granted;
    if (!always) throw new Error('Dafür braucht die App den Standort „Immer zulassen“.');
  } else await stop();
  await AsyncStorage.setItem('autoEnd', on ? '1' : '');
}

export async function stop() {
  if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
}

export async function watch(checkinId: string, at: Position) {
  await stop();
  if (!(await isEnabled())) return;
  const home = await getHome();
  if (home && meters(home, at) < RADIUS) return;
  await Location.startGeofencingAsync(TASK, [
    { identifier: checkinId, latitude: at.lat, longitude: at.lng, radius: RADIUS, notifyOnEnter: false, notifyOnExit: true },
  ]);
}
