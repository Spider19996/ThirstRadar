// SPDX-License-Identifier: GPL-3.0-or-later
import { Image, Text, View } from 'react-native';

import { useAvatarsHidden } from '@/lib/avatars';
import { useColors } from '.';

/** `data` is a small JPEG in base64; without one there is the standard picture. */
export function Avatar({ data, size = 40 }: { data?: string; size?: number }) {
  const colors = useColors();
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (useAvatarsHidden()) return null;
  if (data) return <Image source={{ uri: `data:image/jpeg;base64,${data}` }} style={round} />;
  return (
    <View style={[round, { backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ fontSize: size * 0.55 }}>🍺</Text>
    </View>
  );
}
