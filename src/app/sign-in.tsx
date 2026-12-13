// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { Image } from 'react-native';

import { api, startDemo } from '@/data';
import { Button, Input, Screen, T } from '@/ui';

export default function SignIn() {
  const [key, setKey] = useState('');
  const [restore, setRestore] = useState(false);

  return (
    <Screen>
      <Image source={require('@/assets/images/logo.png')} style={{ width: 220, height: 220, alignSelf: 'center' }} />
      <T big>DurstRadar</T>
      <T dim>Kein Konto bei irgendwem: Dein Schlüssel bleibt auf diesem Handy.</T>
      <Button title="Neu anfangen" onPress={() => api.createAccount()} />
      <Button title="Konto wiederherstellen" secondary onPress={() => setRestore(!restore)} />
      {restore && (
        <>
          <Input placeholder="Sicherungsschlüssel (nsec1…)" value={key} onChangeText={setKey} autoCapitalize="none" secureTextEntry />
          <Button title="Wiederherstellen" onPress={() => api.restoreAccount(key)} />
        </>
      )}
      <Button title="Demo starten" secondary onPress={startDemo} />
      <T dim>Zum Vorführen: Wegwerf-Konten auf zwei Geräten, die nur untereinander gehen.</T>
    </Screen>
  );
}
