// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { Image, Modal, Pressable, useWindowDimensions } from 'react-native';

import type { Picture } from '@/data/types';
import { useAvatarsHidden } from '@/lib/avatars';
import { t } from '@/lib/i18n';
import { usePicture } from './Photo';

/** `data` is a small JPEG in base64; without one there is the standard picture. A tap shows it large, sharp if there is a `big` one. */
export function Avatar({ data, big, size = 40, plain }: { data?: string; big?: Picture; size?: number; /** Inside a button: no tap of its own. */ plain?: boolean }) {
  const screen = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const round = { width: size, height: size, borderRadius: size / 2 };
  const hidden = useAvatarsHidden();
  // Fetched only once it is opened.
  const sharp = usePicture(open ? big : undefined);
  if (hidden) return null;
  const source = data ? { uri: `data:image/jpeg;base64,${data}` } : require('../../assets/images/avatar.jpg');
  if (plain) return <Image source={source} style={round} />;
  const large = Math.min(screen.width, screen.height, 560) - 32;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Profilbild vergrößern')} onPress={() => setOpen(true)}>
        <Image source={source} style={round} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Schließen')}
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center' }}>
          <Image source={sharp ? { uri: sharp } : source} style={{ width: large, height: large, borderRadius: 16 }} />
        </Pressable>
      </Modal>
    </>
  );
}
