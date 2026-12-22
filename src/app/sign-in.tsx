// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import { api, listAccounts, removeSlot } from '@/data';
import { Button, Screen, T } from '@/ui';
import { keyFromFile } from '@/lib/passwords';
import { ShowLinkCode } from '@/ui/Devices';
import { KeyForm } from '@/ui/KeyForm';

export default function SignIn() {
  const [restore, setRestore] = useState(false);
  const [link, setLink] = useState(false);
  const [others, setOthers] = useState(false);
  useEffect(() => {
    listAccounts().then((list) => setOthers(list.length > 1));
  }, []);

  return (
    <Screen>
      <Image source={require('@/assets/images/logo-app.webp')} style={{ width: 220, height: 220, alignSelf: 'center' }} />
      <View style={{ alignItems: 'center', gap: 4 }}>
        <T big>{t('DurstRadar')}</T>
        <T dim>{t('Sehen, wer Durst hat.')}</T>
      </View>
      {others && <Button title={t('Zurück zu meinem anderen Konto')} secondary onPress={removeSlot} />}
      <Button title={t('Neu anfangen')} onPress={() => api.createAccount()} />
      <Button title={t('📱 Mit dem Handy anmelden')} secondary selected={link} onPress={() => setLink(!link)} />
      {link && <ShowLinkCode />}
      <Button title={t('Konto wiederherstellen')} secondary onPress={() => setRestore(!restore)} />
      {restore && (
        <>
          <T dim>{t('Oder mit dem Passwortmanager ausfüllen oder als Text einfügen:')}</T>
          <Button title={t('📄 Schlüsseldatei wählen')} secondary onPress={async () => api.restoreAccount(await keyFromFile())} />
          <KeyForm onKey={(key) => api.restoreAccount(key)} />
        </>
      )}
    </Screen>
  );
}
