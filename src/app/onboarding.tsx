// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { Linking } from 'react-native';

import { api } from '@/data';
import { useSession } from '@/lib/session';
import { Button, Input, Screen, T } from '@/ui';

export default function Onboarding() {
  const [name, setName] = useState(useSession()?.name ?? '');
  const [ageOk, setAgeOk] = useState(false);
  const [share, setShare] = useState(true);
  const [rules, setRules] = useState(false);
  return (
    <Screen>
      <T big>{t('Wie heißt du?')}</T>
      <Input placeholder={t('Dein Name')} value={name} onChangeText={setName} maxLength={40} />
      <Button title={ageOk ? t('✓ Ich bin mindestens 16') : t('Ich bin mindestens 16')} secondary selected={ageOk} onPress={() => setAgeOk(!ageOk)} />
      <Button title={share ? t('✓ Freunde sehen meinen Verlauf (Zeit und Ort)') : t('Mein Verlauf bleibt privat')} secondary selected={share} onPress={() => setShare(!share)} />
      <Button title={rules ? t('✓ Ich halte mich an die Regeln') : t('Ich halte mich an die Regeln')} secondary selected={rules} onPress={() => setRules(!rules)} />
      <T dim>{t('Regeln: keine beleidigenden, sexuellen oder illegalen Namen, Bilder, Orte und Getränke. Wer stört, wird blockiert und kann gemeldet werden. Niemanden zum Trinken drängen, nie betrunken fahren.')}</T>
      <Button title={t('Datenschutzerklärung')} secondary onPress={() => Linking.openURL('https://github.com/Spider19996/ThirstRadar/blob/main/PRIVACY.md')} />
      <T dim>{t('Du bist selbst dafür verantwortlich, was du teilst und trinkst.')}</T>
      <Button
        title={t('Los geht\'s')}
        onPress={() => {
          if (!name.trim() || !ageOk || !rules) throw new Error(t('Name eingeben, Alter und Regeln bestätigen.'));
          // Privacy first: by the time the profile makes the app usable, the choice is already stored.
          return api.setShareHistory(share).then(() => api.saveProfile(name));
        }}
      />
    </Screen>
  );
}
