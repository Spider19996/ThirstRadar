// SPDX-License-Identifier: GPL-3.0-or-later
import * as ImagePicker from 'expo-image-picker';

import { cropPicture } from '@/ui/Cropper';

/** Lets the user choose a picture and the square to keep. Resolves to a small JPEG in base64, or null. */
export async function pickAvatar(): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  return picked.canceled ? null : cropPicture(picked.assets[0].uri);
}
