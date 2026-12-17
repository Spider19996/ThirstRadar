// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api } from '@/data';
import { useSession } from '@/lib/session';
import { Button, Card, confirm, Input, showError, T, useColors } from '.';
import { Scanner } from './Scanner';

/** Everything for connecting with somebody: scan or type their code, or show your own. */
export function Invite({ onSent }: { onSent: () => unknown }) {
  const me = useSession()!;
  const colors = useColors();
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [short, setShort] = useState('');
  // A new code after each request, or a new one asked for, has to be published again.
  useEffect(() => {
    api.shareCode().then(setShort).catch(showError);
  }, [me.friendCode]);
  // With a published web app every link goes there, so iPhones can use it too.
  const web = process.env.EXPO_PUBLIC_WEB_URL;
  const link = web ? `${web}/add/${me.friendCode}` : Linking.createURL(`add/${me.friendCode}`);
  const message = () =>
    [
      t('Werde mein Freund bei DurstRadar!'),
      t('In der App: Freunde → Freund hinzufügen → Code {code}', { code: short }),
      web ? t('Noch keine App? {url}', { url: web }) : '',
    ].filter(Boolean).join('\n');
  const send = async (value: string) => {
    await api.requestFriend(value);
    setCode('');
    await onSent();
  };

  return (
    <>
      <Button title={scanning ? t('Abbrechen') : t('📷 Code scannen')} onPress={() => setScanning(!scanning)} />
      {scanning && (
        <Scanner
          onCode={(value) => {
            setScanning(false);
            send(value).catch(showError);
          }}
        />
      )}
      <Input placeholder={t('Code deines Freundes')} value={code} onChangeText={setCode} autoCapitalize="none" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button small title={t('Anfrage senden')} secondary onPress={() => send(code)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button small title={t('Einfügen und senden')} secondary onPress={async () => send(await Clipboard.getStringAsync())} />
        </View>
      </View>

      <Card>
        <T big>{t('Dein Einladungscode')}</T>
        <Text selectable style={{ color: colors.text, fontSize: 34, fontWeight: '700', letterSpacing: 3, textAlign: 'center' }}>{short || '…'}</Text>
        <T dim>{t('Dein Freund tippt ihn in der App ein oder scannt dort den QR-Code.')}{me.keepCode ? '' : ` ${t('Er gilt für eine Anfrage, danach entsteht ein neuer.')}`}</T>
        <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12 }}>
          <QRCode value={link} size={160} />
        </View>
        {!!short && <Button title={t('Einladung teilen')} onPress={() => ('share' in navigator ? Share.share({ message: message() }) : Clipboard.setStringAsync(message()))} />}
        {!!short && <Button title={t('Code kopieren')} secondary onPress={() => Clipboard.setStringAsync(short)} />}
        <Button
          title={t('Neuen Code erzeugen')}
          secondary
          onPress={() => confirm(t('Neuer Code?'), t('Der alte Einladungscode gilt dann nicht mehr.'), t('Neuen Code erzeugen'), () => api.renewCode())}
        />
      </Card>
    </>
  );
}
