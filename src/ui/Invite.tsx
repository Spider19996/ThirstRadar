// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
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
  // With a published web app every link goes there, so iPhones can use it too.
  const web = process.env.EXPO_PUBLIC_WEB_URL;
  const link = web ? `${web}/add/${me.friendCode}` : Linking.createURL(`add/${me.friendCode}`);
  const send = async (value: string) => {
    await api.requestFriend(value);
    setCode('');
    await onSent();
  };

  return (
    <>
      <Input placeholder={t('Code oder Link deines Freundes')} value={code} onChangeText={setCode} autoCapitalize="none" />
      <Button title={t('Anfrage senden')} onPress={() => send(code)} />
      <Button title={t('📋 Einfügen und senden')} secondary onPress={async () => send(await Clipboard.getStringAsync())} />
      <Button title={scanning ? t('Abbrechen') : t('📷 Code scannen')} secondary onPress={() => setScanning(!scanning)} />
      {scanning && (
        <Scanner
          onCode={(value) => {
            setScanning(false);
            send(value).catch(showError);
          }}
        />
      )}

      <Card>
        <T big>{t('Dein Einladungscode')}</T>
        <T dim>{t('Deine Freunde scannen ihn mit der Handykamera, oder du schickst ihn.')}{me.keepCode ? '' : ` ${t('Er gilt für eine Anfrage, danach entsteht ein neuer.')}`}</T>
        <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12 }}>
          <QRCode value={link} size={160} />
        </View>
        <Text selectable style={{ color: colors.dim, fontSize: 12 }}>{link}</Text>
        <Button title={t('Code teilen')} secondary onPress={() => Share.share({ message: `${t('Werde mein Freund bei DurstRadar:')}\n${link}` })} />
        <Button
          title={t('Neuen Code erzeugen')}
          secondary
          onPress={() => confirm(t('Neuer Code?'), t('Der alte Einladungscode gilt dann nicht mehr.'), t('Neuen Code erzeugen'), () => api.renewCode())}
        />
      </Card>
    </>
  );
}
