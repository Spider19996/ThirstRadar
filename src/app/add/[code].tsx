// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { router, useLocalSearchParams } from 'expo-router';

import { api } from '@/data';
import { Button, Screen, T } from '@/ui';

export default function AddFriend() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <Screen>
      <T big>{t('Freundschaftsanfrage an Code {code}?', { code })}</T>
      <Button
        title={t('Anfrage senden')}
        onPress={async () => {
          await api.requestFriend(code);
          router.replace('/friends');
        }}
      />
      <Button title={t('Abbrechen')} secondary onPress={() => router.replace('/')} />
    </Screen>
  );
}
