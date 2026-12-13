// SPDX-License-Identifier: GPL-3.0-or-later
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from '@/data';
import type { Position } from '@/data/types';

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

export async function registerForPush() {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (Platform.OS === 'web' || api.demo || !projectId) return;
  // Android 13+ only shows the permission dialog once a channel exists.
  await Notifications.setNotificationChannelAsync('checkins', {
    name: 'Check-ins',
    // eslint-disable-next-line import/namespace -- re-exported through a barrel the rule cannot follow
    importance: Notifications.AndroidImportance.HIGH,
  });
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.registerPushToken(data);
}

export async function currentPosition(): Promise<Position> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('Kein Zugriff auf den Standort. Schalte ihn ab oder erlaube den Zugriff.');
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: coords.latitude, lng: coords.longitude };
}
