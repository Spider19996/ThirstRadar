// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';

import { api } from '@/data';
import { useSession } from '@/lib/session';
import { Button, Input, Screen, T } from '@/ui';

export default function Onboarding() {
  const [name, setName] = useState(useSession()?.name ?? '');
  const [ageOk, setAgeOk] = useState(false);
  return (
    <Screen>
      <T big>Wie heißt du?</T>
      <Input placeholder="Dein Name" value={name} onChangeText={setName} maxLength={40} />
      <Button title={ageOk ? '✓ Ich bin mindestens 16' : 'Ich bin mindestens 16'} secondary selected={ageOk} onPress={() => setAgeOk(!ageOk)} />
      <T dim>Du bist selbst dafür verantwortlich, was du teilst und trinkst.</T>
      <Button
        title="Los geht's"
        onPress={() => {
          if (!name.trim() || !ageOk) throw new Error('Name eingeben und Alter bestätigen.');
          return api.saveProfile(name);
        }}
      />
    </Screen>
  );
}
