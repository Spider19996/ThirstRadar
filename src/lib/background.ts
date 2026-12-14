// SPDX-License-Identifier: GPL-3.0-or-later
// Stands in for push in the Android app: Android runs this every 15 minutes at the earliest, often later.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { allAccounts, ready } from '@/data';
import { t } from './i18n';
import { languageReady } from './language';

const TASK = 'check-friends';

if (Platform.OS !== 'web')
  TaskManager.defineTask(TASK, async () => {
    await ready;
    await languageReady;
    const seen: string[] = JSON.parse((await AsyncStorage.getItem('notified')) || '[]');
    for (const account of await allAccounts()) {
      const me = await account.backupKey();
      if (!me) continue;
      for (const c of await account.activeCheckins()) {
        if (!c.mine && !seen.includes(c.id)) {
          seen.push(c.id);
          await Notifications.scheduleNotificationAsync({
            content: { title: 'DurstRadar', body: t('{name} trinkt {drink}', { name: c.userName, drink: t(c.drink) }) },
            trigger: null,
          });
        }
      }
    }
    await AsyncStorage.setItem('notified', JSON.stringify(seen.slice(-200)));
    return BackgroundTask.BackgroundTaskResult.Success;
  });

export async function startBackgroundCheck() {
  if (Platform.OS !== 'web') await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
}
