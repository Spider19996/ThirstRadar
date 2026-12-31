// SPDX-License-Identifier: GPL-3.0-or-later
import { Pressable, Text } from 'react-native';

import { t } from '@/lib/i18n';
import { loadUpdate, useUpdate } from '@/lib/update';

/** Stays at the top while a newer version waits, also after "cancel", and says so while it loads. */
export function UpdateBar() {
  const state = useUpdate();
  if (!state) return null;
  const loading = state === 'loading';
  return (
    <Pressable accessibilityRole={loading ? 'alert' : 'button'} disabled={loading} onPress={() => void loadUpdate()} style={{ backgroundColor: '#dc2626', paddingVertical: 10, paddingHorizontal: 12 }}>
      <Text numberOfLines={1} style={{ color: '#fff', textAlign: 'center', fontWeight: '700', fontSize: 15 }}>
        {loading ? t('⏳ Lädt neue Version …') : t('⬆️ Neue Version: Hier tippen')}
      </Text>
    </Pressable>
  );
}
