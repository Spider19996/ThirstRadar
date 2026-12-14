// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from '@/data';
import type { Position } from '@/data/types';
import { SettingsError } from './errors';
import { subscribe, webPushAllowed, webPushPossible } from './webPush';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export const notificationsAllowed = async () =>
  Platform.OS === 'web' ? webPushAllowed() : (await Notifications.getPermissionsAsync()).granted;

/** On the web this has to follow a tap, or iPhones refuse. */
export async function askForNotifications() {
  if (Platform.OS === 'web') {
    if (!webPushPossible() || (await Notification.requestPermission()) !== 'granted') return false;
    await registerForPush();
    return true;
  }
  // Android 13+ only shows the permission dialog once a channel exists.
  await Notifications.setNotificationChannelAsync('checkins', {
    name: 'Check-ins',
    // eslint-disable-next-line import/namespace -- re-exported through a barrel the rule cannot follow
    importance: Notifications.AndroidImportance.HIGH,
  });
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** The web app can be rung; the Android app looks for news in the background instead. */
export async function registerForPush() {
  if (Platform.OS !== 'web') return void (await askForNotifications());
  if (!api.demo && webPushAllowed()) await api.registerPushToken(await subscribe());
}

export async function currentPosition(): Promise<Position> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new SettingsError(t('Die Berechtigung für den Standort fehlt. Erlaube sie in den Einstellungen oder teile den Standort nicht.'));
  if (!(await Location.hasServicesEnabledAsync()))
    throw new Error(t('Der Standort (GPS) ist auf diesem Gerät ausgeschaltet. Schalte ihn ein oder teile den Standort nicht.'));
  try {
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: coords.latitude, lng: coords.longitude };
  } catch {
    throw new Error(t('Der Standort ließ sich nicht bestimmen. Versuch es gleich noch einmal oder teile ihn nicht.'));
  }
}

/** Hands the spot to an installed navigation app; Android asks which one. */
export function navigateTo({ lat, lng }: Position) {
  Linking.openURL(Platform.OS === 'web' ? `https://www.openstreetmap.org/directions?to=${lat},${lng}` : `geo:0,0?q=${lat},${lng}`)
    .catch(() => {});
}
