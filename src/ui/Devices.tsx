// SPDX-License-Identifier: GPL-3.0-or-later
// Signing in another device the way WhatsApp Web does it: it shows a code, the signed-in phone scans it.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';

import { api, publicKeyOf, startLink } from '@/data';
import { accountId, linkNumber } from '@/lib/fingerprint';
import { useSession } from '@/lib/session';
import { t } from '@/lib/i18n';
import { Button, confirm, Group, Input, notice, showError, T } from '.';
import { Scanner } from './Scanner';

/** On the new device. */
export function ShowLinkCode() {
  const [link, setLink] = useState(startLink);
  /** A key that arrived, and whose account the person has to recognise before it is used. */
  const [offer, setOffer] = useState<{ key: string; id: string }>();
  const [number, setNumber] = useState('');
  const { code } = link;
  useEffect(() => {
    let current = true;
    linkNumber(code).then((n) => current && setNumber(n));
    link.key
      .then(async (key) => {
        const id = key && publicKeyOf(key);
        if (current && key && id) setOffer({ key, id: await accountId(id) });
      })
      .catch(showError);
    return () => {
      current = false;
      link.stop();
    };
  }, [link, code]);
  if (offer)
    return (
      <View style={{ gap: 12, alignItems: 'center' }}>
        <T>{t('Anmelden als Konto')}</T>
        <T big>{offer.id}</T>
        <T dim>{t('Das Handy hat dir dieselbe Kennung beim Anmelden gezeigt. Nur wenn sie gleich ist, ist es dein Konto.')}</T>
        <Button title={t('Ja, die Kennung stimmt')} onPress={() => api.restoreAccount(offer.key).catch(showError)} />
        <Button title={t('Nein, neuen Code zeigen')} secondary onPress={() => { setOffer(undefined); setLink(startLink()); }} />
      </View>
    );
  return (
    <View style={{ gap: 12, alignItems: 'center' }}>
      <View style={{ backgroundColor: '#fff', padding: 12 }}>
        <QRCode value={code} size={220} />
      </View>
      <T big>{number}</T>
      <T dim>{t('Öffne DurstRadar auf dem Handy: Profil → Konto und Sicherung → „Anderes Gerät anmelden“, und scanne diesen Code. Das Handy zeigt dir dabei die Zahl von oben.')}</T>
      <Button title={t('Code kopieren')} secondary onPress={() => Clipboard.setStringAsync(code)} />
    </View>
  );
}

/** On the device that is signed in already. */
export function LinkDevice() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const me = useSession();
  const send = async (code: string) => {
    setOpen(false);
    const [number, mine] = await Promise.all([linkNumber(code), me ? accountId(me.id) : '']);
    confirm(
      t('Gerät anmelden?'),
      t('Das Gerät bekommt dein ganzes Konto. Bestätige nur, wenn du selbst davor sitzt und dort die Zahl {number} steht. Danach fragt es nach deiner Kennung {id}.', { number, id: mine }),
      t('Anmelden'),
      () => api.linkDevice(code),
    );
  };
  return (
    <Group title={t('Am PC anmelden')} info={<T dim>{t('Öffne dort die Web-App und wähle „Mit dem Handy anmelden“.')}</T>}>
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
