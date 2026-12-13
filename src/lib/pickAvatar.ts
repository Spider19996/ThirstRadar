// SPDX-License-Identifier: GPL-3.0-or-later
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Lets the user choose a picture and shrinks it to message size; re-encoding also drops its metadata. */
export async function pickAvatar(): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] });
  if (picked.canceled) return null;
  const image = await ImageManipulator.manipulate(picked.assets[0].uri).resize({ width: 128, height: 128 }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
  return saved.base64 ?? null;
}
