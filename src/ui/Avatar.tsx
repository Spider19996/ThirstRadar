// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { Image, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';

import { useAvatarsHidden } from '@/lib/avatars';
import { t } from '@/lib/i18n';
import { useColors } from '.';

/** `data` is a small JPEG in base64; without one there is the standard picture. A tap shows it large. */
export function Avatar({ data, size = 40 }: { data?: string; size?: number }) {
  const colors = useColors();
  const screen = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (useAvatarsHidden()) return null;
  if (!data)
    return (
      <View style={[round, { backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ fontSize: size * 0.55 }}>🍺</Text>
      </View>
    );
  const source = { uri: `data:image/jpeg;base64,${data}` };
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
          <Image source={source} style={{ width: large, height: large, borderRadius: 16 }} />
        </Pressable>
      </Modal>
    </>
  );
}
