// SPDX-License-Identifier: GPL-3.0-or-later
// A picture from a Blossom server, shown from the device's own copy once it has been fetched.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, View, type ImageStyle, type StyleProp } from 'react-native';

import type { Picture } from '@/data/types';
import { pictureUrl } from '@/lib/blossom';
import { t } from '@/lib/i18n';
import { T, useColors } from '.';

/** The address to show it from: `undefined` while it loads, `null` if no server has it any more. */
export function usePicture(picture?: Picture) {
  // Kept with the picture it belongs to, so that another picture never shows the old one meanwhile.
  const [got, setGot] = useState<{ x: string; url: string | null }>();
  useEffect(() => {
    if (!picture) return;
    let stale = false;
    pictureUrl(picture).then((url) => !stale && setGot({ x: picture.x, url }), () => !stale && setGot({ x: picture.x, url: null }));
    return () => void (stale = true);
  }, [picture?.x]); // eslint-disable-line react-hooks/exhaustive-deps
  return picture && got?.x === picture.x ? got.url : undefined;
}

/** Fills `width`, as high as the picture's own proportions ask. */
export function Photo({ picture, width, style }: { picture: Picture; width: number; style?: StyleProp<ImageStyle> }) {
  const colors = useColors();
  const url = usePicture(picture);
  const height = Math.round((width * picture.h) / picture.w);
  if (!url)
    return (
      <View style={[{ width, height, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderRadius: 12 }, style as object]}>
        {url === null ? <T dim>{t('Das Bild ist nicht mehr verfügbar.')}</T> : <ActivityIndicator color={colors.accent} />}
      </View>
    );
  return <Image source={{ uri: url }} style={[{ width, height, borderRadius: 12 }, style]} accessibilityIgnoresInvertColors />;
}

/** Saves a picture: on a phone through the share sheet ("Save image"), otherwise as a download. */
export async function savePicture(picture: Picture, name: string) {
  const url = await pictureUrl(picture);
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (/Android|iPhone|iPad|iPod/.test(navigator.userAgent) && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
