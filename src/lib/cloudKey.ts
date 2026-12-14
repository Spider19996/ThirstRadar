// SPDX-License-Identifier: GPL-3.0-or-later
// Android's own backup copies the app's storage into the user's Google account. The keystore does
// not travel with it, so whoever wants the account back that way has to put the key into storage.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { accountId } from '@/data';

const name = () => `cloudKey${accountId()}`;
export const getCloudKey = () => AsyncStorage.getItem(name());
export const setCloudKey = (key: string | null) => (key ? AsyncStorage.setItem(name(), key) : AsyncStorage.removeItem(name()));
