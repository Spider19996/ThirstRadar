// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Image, Platform } from 'react-native';

import { api, listAccounts, removeSlot, startDemo } from '@/data';
import { getCloudKey } from '@/lib/cloudKey';
import { readQr } from '@/lib/readQr';
import { Button, Input, Screen, showError, T } from '@/ui';
import { Scanner } from '@/ui/Scanner';

export default function SignIn() {
  const [key, setKey] = useState('');
  const [restore, setRestore] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cloud, setCloud] = useState<string | null>(null);
  const [others, setOthers] = useState(false);
  useEffect(() => {
    getCloudKey().then(setCloud);
    listAccounts().then((list) => setOthers(list.length > 1));
  }, []);

  /** Reads the key from a screenshot of the QR code. */
  const fromPicture = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    if (picked.canceled) return;
    const found = await readQr(picked.assets[0].uri);
    if (!found) throw new Error(t('Auf dem Bild ist kein QR-Code zu erkennen.'));
    await api.restoreAccount(found);
  };

  return (
    <Screen>
      <Image source={require('@/assets/images/logo.png')} style={{ width: 220, height: 220, alignSelf: 'center' }} />
      <T big>DurstRadar</T>
      <T dim>{t('Kein Konto bei irgendwem: Dein Schlüssel bleibt auf diesem Handy.')}</T>
      {others && <Button title={t('Zurück zu meinem anderen Konto')} secondary onPress={removeSlot} />}
      {cloud && <Button title={t('Konto aus Google-Sicherung zurückholen')} onPress={() => api.restoreAccount(cloud, true)} />}
      <Button title={t('Neu anfangen')} onPress={() => api.createAccount()} />
      <Button title={t('Konto wiederherstellen')} secondary onPress={() => setRestore(!restore)} />
      {restore && (
        <>
          <Button title={t('🖼️ Screenshot des QR-Codes wählen')} secondary onPress={fromPicture} />
          {Platform.OS !== 'web' && (
            <>
              <Button title={scanning ? t('Scannen abbrechen') : t('📷 QR-Code scannen')} secondary onPress={() => setScanning(!scanning)} />
              {scanning && (
                <Scanner
                  onCode={async (value) => {
                    setScanning(false);
                    await api.restoreAccount(value).catch(showError);
                  }}
                />
              )}
              <T dim>{t('Oder den Schlüssel als Text einfügen:')}</T>
            </>
          )}
          <Input placeholder={t('Sicherungsschlüssel (nsec1…)')} value={key} onChangeText={setKey} autoCapitalize="none" secureTextEntry />
          <Button title={t('Wiederherstellen')} onPress={() => api.restoreAccount(key)} />
        </>
      )}
      <Button title={t('Demo starten')} secondary onPress={startDemo} />
      <T dim>{t('Zum Vorführen: Wegwerf-Konten auf zwei Geräten, die nur untereinander gehen.')}</T>
    </Screen>
  );
}
