// SPDX-License-Identifier: GPL-3.0-or-later
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api } from '@/data';
import type { Friend } from '@/data/types';
import { useSession } from '@/lib/session';
import { useData } from '@/lib/useData';
import { Button, Card, confirm, Input, Row, Screen, showError, T, useColors } from '@/ui';
import { Scanner } from '@/ui/Scanner';

export default function Friends() {
  const me = useSession()!;
  const colors = useColors();
  const [friends, reload] = useData<Friend[]>(load, []);
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [editing, setEditing] = useState<{ id: string; nickname: string }>();
  const link = Linking.createURL(`add/${me.friendCode}`);
  const act = async (p: Promise<void>) => {
    await p;
    await reload();
  };

  return (
    <Screen>
      <T big>{`Freundesliste (${friends.filter((f) => f.state === 'friend').length})`}</T>
      {friends.length === 0 && <T dim>Noch niemand da. Scanne unten einen Code oder teile deinen.</T>}
      {sorted(friends).map((f) => (
        <Card key={f.id}>
          <T big>{f.name}</T>
          {!!f.ownName && <T dim>nennt sich {f.ownName}</T>}
          {editing?.id === f.id && (
            <>
              <Input
                placeholder="Spitzname, nur für dich (leer = eigener Name)"
                value={editing.nickname}
                onChangeText={(nickname) => setEditing({ id: f.id, nickname })}
                maxLength={40}
                autoFocus
              />
              <Button
                title="Spitzname speichern"
                onPress={async () => {
                  await act(api.setNickname(f.id, editing.nickname));
                  setEditing(undefined);
                }}
              />
            </>
          )}
          {f.state !== 'friend' && <T dim>{f.state === 'incoming' ? 'Möchte dein Freund sein' : 'Anfrage gesendet'}</T>}
          <Row>
            {f.state === 'incoming' && <Button title="Annehmen" onPress={() => act(api.acceptFriend(f.id))} />}
            <Button
              title={editing?.id === f.id ? 'Abbrechen' : 'Umbenennen'}
              secondary
              onPress={() => setEditing(editing?.id === f.id ? undefined : { id: f.id, nickname: f.ownName === undefined ? '' : f.name })}
            />
            <Button title="Entfernen" secondary onPress={() => confirm(`${f.name} entfernen?`, 'Ihr seht eure Check-ins dann nicht mehr.', 'Entfernen', () => act(api.removeFriend(f.id)))} />
            <Button title="Blockieren" secondary onPress={() => confirm(`${f.name} blockieren?`, 'Anfragen und Nachrichten dieser Person werden ignoriert.', 'Blockieren', () => act(api.blockUser(f.id)))} />
          </Row>
        </Card>
      ))}

      <T big>Freund hinzufügen</T>
      {Platform.OS !== 'web' && (
        <Button title={scanning ? 'Scannen abbrechen' : '📷 QR-Code scannen'} secondary onPress={() => setScanning(!scanning)} />
      )}
      {scanning && (
        <Scanner
          onCode={async (value) => {
            setScanning(false);
            await act(api.requestFriend(value)).catch(showError);
          }}
        />
      )}
      <Input placeholder="Code oder Link deines Freundes" value={code} onChangeText={setCode} autoCapitalize="none" />
      <Button
        title="Anfrage senden"
        onPress={async () => {
          await act(api.requestFriend(code));
          setCode('');
        }}
      />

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
    </Screen>
  );
}

const load = () => api.friends();

// Open requests first, then friends by name.
const ORDER = { incoming: 0, friend: 1, outgoing: 2 };
const sorted = (list: Friend[]) => [...list].sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name));
