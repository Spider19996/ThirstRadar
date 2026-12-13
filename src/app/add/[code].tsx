// SPDX-License-Identifier: GPL-3.0-or-later
import { router, useLocalSearchParams } from 'expo-router';

import { api } from '@/data';
import { Button, Screen, T } from '@/ui';

export default function AddFriend() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <Screen>
      <T big>Freundschaftsanfrage an Code {code}?</T>
      <Button
        title="Anfrage senden"
        onPress={async () => {
          await api.requestFriend(code);
          router.replace('/friends');
        }}
      />
      <Button title="Abbrechen" secondary onPress={() => router.replace('/')} />
    </Screen>
  );
}
