// SPDX-License-Identifier: GPL-3.0-or-later
// Signing in another device the way WhatsApp Web does it: it shows a code, the signed-in phone scans it.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';

import { api, startLink } from '@/data';
import { newPin, readPin, showPin } from '@/lib/pin';
import { t } from '@/lib/i18n';
import { Button, confirm, Group, Input, notice, showError, T } from '.';
import { Scanner } from './Scanner';

/** On the new device. */
export function ShowLinkCode() {
  const [link, setLink] = useState(startLink);
  /** A key that arrived; it is used once the person types the code that the phone shows. */
  const [offer, setOffer] = useState<{ key: string; pin: string }>();
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(0);
  const { code } = link;
  useEffect(() => {
    let current = true;
    link.offer.then((o) => current && o && setOffer(o)).catch(showError);
    return () => {
      current = false;
      link.stop();
    };
  }, [link]);
  const check = () => {
    if (offer && readPin(typed) === offer.pin) return api.restoreAccount(offer.key).catch(showError);
    setTyped('');
    if (wrong + 1 < 3) return setWrong(wrong + 1), showError(new Error(t('Der Code stimmt nicht.')));
    setWrong(0);
    setOffer(undefined);
    setLink(startLink());
    showError(new Error(t('Zu viele Versuche. Hier ist ein neuer Code.')));
  };
  if (offer)
    return (
      <View style={{ gap: 12, alignItems: 'center' }}>
        <T>{t('Tippe den sechsstelligen Code ein, den dein Handy jetzt zeigt.')}</T>
        <Input placeholder={t('Code vom Handy')} value={typed} onChangeText={setTyped} keyboardType="number-pad" autoCapitalize="none" />
        <Button title={t('Anmelden')} onPress={check} />
      </View>
    );
  return (
    <View style={{ gap: 12, alignItems: 'center' }}>
      <View style={{ backgroundColor: '#fff', padding: 12 }}>
        <QRCode value={code} size={220} />
      </View>
      <T dim>{t('Öffne DurstRadar auf dem Handy: Profil → Geräte und Konten → „Anderes Gerät anmelden“, und scanne diesen Code. Das Handy zeigt dir danach einen sechsstelligen Code.')}</T>
      <Button title={t('Code kopieren')} secondary onPress={() => Clipboard.setStringAsync(code)} />
    </View>
  );
}

/** On the device that is signed in already. */
export function LinkDevice() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  /** Shown after sending, until the new device has it. */
  const [pin, setPin] = useState('');
  const send = (code: string) => {
    setOpen(false);
    const next = newPin();
    confirm(
      t('Gerät anmelden?'),
      t('Das Gerät bekommt dein ganzes Konto. Bestätige nur, wenn du selbst davor sitzt und den Code gerade dort geöffnet hast. Danach zeigt dein Handy einen Code, den du dort eintippst.'),
      t('Anmelden'),
      async () => {
        await api.linkDevice(code, next);
        setPin(next);
      },
    );
  };
  return (
    <Group title={t('Andere Geräte')} info={t('Öffne auf dem anderen Gerät die Web-App und wähle „Mit dem Handy anmelden“. Dann tippe hier auf „Anderes Gerät anmelden“ und scanne den Code.')}>
      {!!pin && (
        <>
          <T big>{showPin(pin)}</T>
          <T dim>{t('Tippe diesen Code am neuen Gerät ein.')}</T>
        </>
      )}
      <Button title={open ? t('Abbrechen') : t('📷 Anderes Gerät anmelden')} secondary={open} onPress={() => setOpen(!open)} />
      {open && (
        <>
          <Scanner onCode={send} />
          <Input placeholder={t('Oder den Code hier einfügen')} value={typed} onChangeText={setTyped} autoCapitalize="none" />
          <Button title={t('Weiter')} onPress={() => send(typed)} />
        </>
      )}
      <Button
        title={t('🚪 Alle anderen Geräte abmelden')}
        secondary
        onPress={() =>
          confirm(
            t('Alle anderen Geräte abmelden?'),
            t('Jedes andere Gerät mit diesem Konto meldet sich ab, sobald es online ist. Das ist keine Sperre: Wer deinen Schlüssel kopiert hat, kann sich neu anmelden. Hast du den Verdacht, dass er in falsche Hände geraten ist, richte ein neues Konto ein.'),
            t('Abmelden'),
            async () => {
              await api.signOutOthers();
              notice(t('Die anderen Geräte werden abgemeldet.'));
            },
          )
        }
      />
    </Group>
  );
}
