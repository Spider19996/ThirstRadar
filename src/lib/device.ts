// SPDX-License-Identifier: GPL-3.0-or-later
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

import { api } from '@/data';
import type { Position } from '@/data/types';
import { t } from '@/lib/i18n';
import { subscribe, webPushAllowed, webPushPossible } from './webPush';

/** Tells friends where to ring, if notifications are already allowed. */
export async function registerForPush() {
  if (webPushAllowed()) await api.registerPushToken(await subscribe());
}

/** Has to follow a tap, or iPhones refuse. */
export async function askForNotifications() {
  if (!webPushPossible() || (await Notification.requestPermission()) !== 'granted')
    throw new Error(t('Benachrichtigungen sind in den Einstellungen gesperrt.'));
  await registerForPush();
}

/**
 * An address this device is fixed to, for a PC whose browser cannot tell where it is. Never synced:
 * the phone keeps finding itself.
 */
export async function fixedPosition(): Promise<Position | null> {
  return JSON.parse((await AsyncStorage.getItem('fixedPosition')) || 'null');
}

export async function setFixedPosition(p: Position | null) {
  await (p ? AsyncStorage.setItem('fixedPosition', JSON.stringify(p)) : AsyncStorage.removeItem('fixedPosition'));
}

export async function currentPosition(): Promise<Position> {
  const fixed = await fixedPosition();
  if (fixed) return fixed;
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error(t('Die Berechtigung für den Standort fehlt. Erlaube sie in den Einstellungen.'));
  try {
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const here = { lat: coords.latitude, lng: coords.longitude };
    AsyncStorage.setItem('lastPosition', JSON.stringify(here)).catch(console.warn);
    return here;
  } catch {
    throw new Error(t('Der Standort ließ sich nicht bestimmen. Ist die Ortung an deinem Gerät an? Versuch es gleich noch einmal.'));
  }
}

/** Opens the maps app: Android asks for it with `geo:`, elsewhere Google Maps links do. */
export function navigateTo({ lat, lng }: Position) {
  if (/Android/.test(navigator.userAgent)) window.location.href = `geo:${lat},${lng}?q=${lat},${lng}`;
  else window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank', 'noopener');
}

/** Where you were last time the position could be found; the start for a map when it cannot be now. */
export async function lastPosition(): Promise<Position | null> {
  return JSON.parse((await AsyncStorage.getItem('lastPosition')) || 'null');
}
