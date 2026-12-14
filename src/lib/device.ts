// SPDX-License-Identifier: GPL-3.0-or-later
import * as Linking from 'expo-linking';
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

export async function currentPosition(): Promise<Position> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error(t('Die Berechtigung für den Standort fehlt. Erlaube sie in den Einstellungen oder teile den Standort nicht.'));
  try {
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: coords.latitude, lng: coords.longitude };
  } catch {
    throw new Error(t('Der Standort ließ sich nicht bestimmen. Versuch es gleich noch einmal oder teile ihn nicht.'));
  }
}

/** Opens the maps app: Android asks for it with `geo:`, elsewhere Google Maps links do. */
export function navigateTo({ lat, lng }: Position) {
  if (/Android/.test(navigator.userAgent)) window.location.href = `geo:${lat},${lng}?q=${lat},${lng}`;
  else Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`).catch(() => {});
}
