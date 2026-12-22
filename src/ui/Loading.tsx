// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { api } from '@/data';
import { t } from '@/lib/i18n';
import { T, useColors } from '.';

/** True until the relays have been asked, after opening the app and after coming back to it. */
export function useLooking() {
  const [looking, setLooking] = useState(() => !api.looked());
  useEffect(() => {
    const check = () => setLooking(!api.looked());
    check();
    return api.onSynced(check);
  }, []);
  return looking;
}

/** In place of "nothing here", as long as that is not certain. */
export function Loading({ text }: { text: string }) {
  const colors = useColors();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={text} style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }}>
      <ActivityIndicator size="large" color={colors.accent} />
      <T dim>{text}</T>
    </View>
  );
}

/** Beside a heading while the list below is already there but may be behind. */
export function Updating() {
  const colors = useColors();
  return useLooking() ? <ActivityIndicator size="small" color={colors.accent} accessibilityLabel={t('Wird aktualisiert …')} /> : null;
}
