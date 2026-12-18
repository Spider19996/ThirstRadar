// SPDX-License-Identifier: GPL-3.0-or-later
// A way back on every page above the tabs, also after a reload or a direct link, where there is no
// page to return to; then it leads to the tab the page belongs to.
import { router, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { t } from '@/lib/i18n';
import { useColors } from '.';
import { Chevron } from './Chevron';

export function Back({ parent }: { parent: Href }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Zurück')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(parent))}
      style={({ pressed }) => ({ marginHorizontal: 12, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, opacity: pressed ? 0.6 : 1 })}>
      <Chevron dir="left" color={colors.text} />
    </Pressable>
  );
}
