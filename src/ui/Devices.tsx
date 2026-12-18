// SPDX-License-Identifier: GPL-3.0-or-later
// Signing in another device the way WhatsApp Web does it: it shows a code, the signed-in phone scans it.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';

import { api, startLink } from '@/data';
import { t } from '@/lib/i18n';
import { Button, confirm, Group, Input, showError, T } from '.';
import { Scanner } from './Scanner';

/** On the new device. */
export function ShowLinkCode() {
  const [link] = useState(startLink);
  useEffect(() => {
    link.key.then((key) => (key ? api.restoreAccount(key) : undefined)).catch(showError);
    return link.stop;
  }, [link]);
  const { code } = link;
  return (
    <View style={{ gap: 12, alignItems: 'center' }}>
      <View style={{ backgroundColor: '#fff', padding: 12 }}>
        <QRCode value={code} size={220} />
      </View>
      <T dim>{t('Öffne DurstRadar auf dem Handy: Profil → Konto und Sicherung → „Anderes Gerät anmelden“, und scanne diesen Code.')}</T>
      <Button title={t('Code kopieren')} secondary onPress={() => Clipboard.setStringAsync(code)} />
    </View>
  );
}

/** On the device that is signed in already. */
export function LinkDevice() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const send = (code: string) => {
    setOpen(false);
    confirm(
      t('Gerät anmelden?'),
      t('Das Gerät bekommt dein ganzes Konto. Bestätige nur, wenn du selbst davor sitzt und den Code gerade dort geöffnet hast.'),
      t('Anmelden'),
      () => api.linkDevice(code),
    );
  };
  return (
    <Group title={t('Am PC anmelden')} info={<T dim>{t('Öffne dort die Web-App und wähle „Mit dem Handy anmelden“.')}</T>}>
      <Button title={open ? t('Abbrechen') : t('📷 Anderes Gerät anmelden')} secondary onPress={() => setOpen(!open)} />
      {open && (
        <>
          <Scanner onCode={send} />
          <Input placeholder={t('Oder den Code hier einfügen')} value={typed} onChangeText={setTyped} autoCapitalize="none" />
          <Button title={t('Weiter')} onPress={() => send(typed)} />
        </>
      )}
    </Group>
  );
}
