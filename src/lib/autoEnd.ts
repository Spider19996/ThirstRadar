// SPDX-License-Identifier: GPL-3.0-or-later
// Ends a check-in when you walk away from it. Android only; needs location access "all the time".
import { t } from '@/lib/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { api, ready } from '@/data';
import type { Position } from '@/data/types';
import { SettingsError } from './errors';
import { meters } from './geo';
import { getHome } from './prefs';

const TASK = 'auto-end';
const RADIUS = 200;
const MISSING = 'Für „Beim Verlassen beenden“ fehlt die Standort-Berechtigung „Immer zulassen“.';

export const supported = true;

TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (error) return;
  const { eventType, region } = data as { eventType: Location.GeofencingEventType; region: Location.LocationRegion };
  if (eventType !== Location.GeofencingEventType.Exit || !region.identifier) return;
  await ready;
  await api.endCheckin(region.identifier);
  await stop();
});

export const isEnabled = async () => (await AsyncStorage.getItem('autoEnd')) === '1';
const allowed = async () =>
  (await Location.getForegroundPermissionsAsync()).granted && (await Location.getBackgroundPermissionsAsync()).granted;

/** Throws if the feature is on but Android no longer lets it work. */
export async function verify() {
  if ((await isEnabled()) && !(await allowed())) throw new SettingsError(t(MISSING));
}

export async function setEnabled(on: boolean) {
  if (on) {
    const first = await Location.requestForegroundPermissionsAsync();
    const always = first.granted && (await Location.requestBackgroundPermissionsAsync()).granted;
    if (!always) throw new SettingsError(t(MISSING));
  } else await stop();
  await AsyncStorage.setItem('autoEnd', on ? '1' : '');
}

export async function stop() {
  // Without the permission Android refuses even the question whether something is running.
  if (!(await allowed())) return;
  if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
}

export async function watch(checkinId: string, at: Position) {
  if (!(await isEnabled())) return;
  await verify();
  await stop();
  const home = await getHome();
  if (home && meters(home, at) < RADIUS) return;
  await Location.startGeofencingAsync(TASK, [
    { identifier: checkinId, latitude: at.lat, longitude: at.lng, radius: RADIUS, notifyOnEnter: false, notifyOnExit: true },
  ]);
}
