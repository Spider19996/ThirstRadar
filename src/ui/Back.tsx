// SPDX-License-Identifier: GPL-3.0-or-later
// A way back on every page above the tabs, also after a reload or a direct link, where there is no
// page to return to; then it leads to the tab the page belongs to.
import { router, type Href } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { t } from '@/lib/i18n';
import { useColors } from '.';

export function Back({ parent }: { parent: Href }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Zurück')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(parent))}
      style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
      <Text style={{ color: colors.text, fontSize: 24 }}>←</Text>
    </Pressable>
  );
}
