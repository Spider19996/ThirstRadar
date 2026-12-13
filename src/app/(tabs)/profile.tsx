// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api } from '@/data';
import { useSession } from '@/lib/session';
import { Button, Card, confirm, Input, Screen, T } from '@/ui';

export default function ProfileScreen() {
  const me = useSession()!;
  const [name, setName] = useState(me.name);
  const [backup, setBackup] = useState<string | null>(null);
  const [relays, setRelays] = useState('');

  useEffect(() => {
    api.getRelays().then((r) => setRelays(r.join(' ')));
  }, []);

  return (
    <Screen>
      <Input placeholder="Dein Name" value={name} onChangeText={setName} maxLength={40} />
      <Button
        title="Name speichern"
        onPress={() => {
          if (!name.trim()) throw new Error('Bitte einen Namen eingeben.');
          return api.saveProfile(name);
        }}
      />

      <Card>
        <T big>Konto sichern</T>
        <T dim>Nur mit diesem Schlüssel kommst du nach einer Neuinstallation zurück. Wer ihn hat, ist du. Niemand kann ihn zurücksetzen.</T>
        <Button title={backup ? 'Schlüssel verbergen' : 'Schlüssel anzeigen'} secondary onPress={async () => setBackup(backup ? null : await api.backupKey())} />
        {backup && (
          <>
            <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12 }}>
              <QRCode value={backup} size={180} />
            </View>
            <Button title="In Passwortmanager speichern" secondary onPress={() => Share.share({ message: backup })} />
          </>
        )}
      </Card>

      <Card>
        <T big>Eigener Briefkasten</T>
        <T dim>Freiwillig: Adresse eines eigenen Nostr-Relays (wss://…), zusätzlich zu den eingebauten.</T>
        <Input placeholder="wss://…" value={relays} onChangeText={setRelays} autoCapitalize="none" />
        <Button title="Speichern" secondary onPress={() => api.setRelays(relays.split(/\s+/).filter(Boolean))} />
      </Card>

      <Button title="Abmelden" secondary onPress={() => confirm('Abmelden?', 'Ohne gesicherten Schlüssel ist dein Konto danach weg.', 'Abmelden', () => api.signOut())} />
      <Button title="Konto löschen" secondary onPress={() => confirm('Konto löschen?', 'Es wird auf diesem Handy gelöscht und bei deinen Freunden ausgetragen.', 'Endgültig löschen', () => api.deleteAccount())} />
      <T dim>DurstRadar ist freie Software unter der GPL-3.0-or-later, ohne jede Gewährleistung.</T>
    </Screen>
  );
}
