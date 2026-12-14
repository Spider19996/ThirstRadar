// SPDX-License-Identifier: GPL-3.0-or-later
import { scanFromURLAsync } from 'expo-camera';

/** The text of the QR code in a picture, or nothing. */
export async function readQr(uri: string): Promise<string | undefined> {
  return (await scanFromURLAsync(uri, ['qr']))[0]?.data;
}
