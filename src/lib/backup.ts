// SPDX-License-Identifier: GPL-3.0-or-later
// A complete copy of this device's data as one file, and the way back. It never leaves the device
// unless you move the file yourself. It contains the secret key: whoever has the file is you.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { LOG_KEYS } from './errorLog';
import { t } from './i18n';

const FORMAT = 'durstradar-backup';

/** Everything the app keeps on this device: accounts, diary, places, settings. */
export async function collectBackup() {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => !LOG_KEYS.includes(key));
  const pairs = await AsyncStorage.multiGet(keys);
  return { format: FORMAT, version: 1, at: new Date().toISOString(), data: Object.fromEntries(pairs.filter(([, v]) => v !== null)) as Record<string, string> };
}

/** Throws a readable error if the text is not a backup of ours. */
export function parseBackup(text: string): Record<string, string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(t('Das ist keine Sicherungsdatei von DurstRadar.'));
  }
  const file = parsed as { format?: string; data?: Record<string, unknown> };
  if (file?.format !== FORMAT || !file.data || typeof file.data !== 'object') throw new Error(t('Das ist keine Sicherungsdatei von DurstRadar.'));
  const entries = Object.entries(file.data);
  if (!entries.every(([, v]) => typeof v === 'string')) throw new Error(t('Die Sicherungsdatei ist beschädigt.'));
  return Object.fromEntries(entries) as Record<string, string>;
}

/** Hands the browser a file to keep. */
export function downloadJson(name: string, json: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = `${name}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export async function downloadBackup() {
  const backup = await collectBackup();
  downloadJson(`durstradar-sicherung-${backup.at.slice(0, 10)}`, JSON.stringify(backup));
}

/** Lets the user pick a backup file; resolves with its content, never if nothing is picked. */
export const pickBackup = () =>
  new Promise<Record<string, string>>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      try {
        resolve(parseBackup(await input.files![0].text()));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });

/** Replaces what is on this device with the backup, then starts the app afresh. */
export async function restoreBackup(data: Record<string, string>) {
  await AsyncStorage.clear();
  await AsyncStorage.multiSet(Object.entries(data));
  location.reload();
}
