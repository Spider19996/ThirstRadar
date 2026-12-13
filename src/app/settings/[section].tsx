// SPDX-License-Identifier: GPL-3.0-or-later
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api } from '@/data';
import { setAvatarsHidden, useAvatarsHidden } from '@/lib/avatars';
import { pickAvatar } from '@/lib/pickAvatar';
import { useSession } from '@/lib/session';
import { Button, confirm, Input, Row, Screen, T } from '@/ui';
import { Avatar } from '@/ui/Avatar';

const SECTIONS = { profile: Me, privacy: Privacy, account: Account, advanced: Advanced };
const TITLES: Record<string, string> = { profile: 'Name und Bild', privacy: 'Privatsphäre', account: 'Konto und Sicherung', advanced: 'Erweitert' };

export default function Settings() {
  const { section } = useLocalSearchParams<{ section: keyof typeof SECTIONS }>();
  const Section = SECTIONS[section] ?? Me;
  return (
    <Screen>
      <Stack.Screen options={{ title: TITLES[section] ?? TITLES.profile }} />
      <Section />
    </Screen>
  );
}

function Me() {
  const me = useSession()!;
  const [name, setName] = useState(me.name);
  return (
    <>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Avatar data={me.avatar} size={96} />
        <Row>
          <Button
            title="Profilbild wählen"
            secondary
            onPress={async () => {
              const picture = await pickAvatar();
              if (picture) await api.setAvatar(picture);
            }}
          />
          {me.avatar && <Button title="Entfernen" secondary onPress={() => api.setAvatar(null)} />}
        </Row>
      </View>
      <Input placeholder="Dein Name" value={name} onChangeText={setName} maxLength={40} />
      <Button
        title="Name speichern"
        onPress={() => {
          if (!name.trim()) throw new Error('Bitte einen Namen eingeben.');
          return api.saveProfile(name);
        }}
      />
    </>
  );
}

function Privacy() {
  const me = useSession()!;
  const hidden = useAvatarsHidden();
  return (
    <>
      <T big>Verlauf teilen</T>
      <T dim>Freunde sehen deine letzten 50 Einträge mit Getränk, Zeit und Ort. Schaltest du das ab, wird die Liste auch bei ihnen geleert.</T>
      <Button title={me.shareHistory ? '✓ Freunde sehen meinen Verlauf' : 'Verlauf ist privat'} secondary selected={me.shareHistory} onPress={() => api.setShareHistory(!me.shareHistory)} />
      <T big>Profilbilder</T>
      <Button title={hidden ? 'Werden ausgeblendet' : 'Werden angezeigt'} secondary onPress={() => setAvatarsHidden(!hidden)} />
    </>
  );
}

function Account() {
  const [backup, setBackup] = useState<string | null>(null);
  return (
    <>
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
      <Button title="Abmelden" secondary onPress={() => confirm('Abmelden?', 'Ohne gesicherten Schlüssel ist dein Konto danach weg.', 'Abmelden', () => api.signOut())} />
      <Button title="Konto löschen" secondary onPress={() => confirm('Konto löschen?', 'Es wird auf diesem Handy gelöscht und bei deinen Freunden ausgetragen.', 'Endgültig löschen', () => api.deleteAccount())} />
    </>
  );
}

function Advanced() {
  const [relays, setRelays] = useState('');
  useEffect(() => {
    api.getRelays().then((r) => setRelays(r.join(' ')));
  }, []);
  return (
    <>
      <T big>Eigener Briefkasten</T>
      <T dim>Freiwillig: Adresse eines eigenen Nostr-Relays (wss://…), zusätzlich zu den eingebauten.</T>
      <Input placeholder="wss://…" value={relays} onChangeText={setRelays} autoCapitalize="none" />
      <Button title="Speichern" secondary onPress={() => api.setRelays(relays.split(/\s+/).filter(Boolean))} />
    </>
  );
}
