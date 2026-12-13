// SPDX-License-Identifier: GPL-3.0-or-later
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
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
  const link = Linking.createURL(`add/${me.friendCode}`);
  const send = async (value: string) => {
    await api.requestFriend(value);
    setCode('');
    await onSent();
  };

  return (
    <>
      {Platform.OS !== 'web' && (
        <Button title={scanning ? 'Scannen abbrechen' : '📷 QR-Code scannen'} secondary onPress={() => setScanning(!scanning)} />
      )}
      {scanning && (
        <Scanner
          onCode={async (value) => {
            setScanning(false);
            await send(value).catch(showError);
          }}
        />
      )}
      <Input placeholder="Code oder Link deines Freundes" value={code} onChangeText={setCode} autoCapitalize="none" />
      <Button title="Anfrage senden" onPress={() => send(code)} />

      <Card>
        <T big>Dein Einladungscode</T>
        <T dim>Deine Freunde scannen ihn mit der Handykamera, oder du schickst ihn.</T>
        <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12 }}>
          <QRCode value={link} size={160} />
        </View>
        <Text selectable style={{ color: colors.dim, fontSize: 12 }}>{link}</Text>
        <Button title="Code teilen" secondary onPress={() => Share.share({ message: `Werde mein Freund bei DurstRadar:\n${link}` })} />
        <Button
          title="Neuen Code erzeugen"
          secondary
          onPress={() => confirm('Neuer Code?', 'Der alte Einladungscode gilt dann nicht mehr.', 'Neuen Code erzeugen', () => api.renewCode())}
        />
      </Card>
    </>
  );
}
