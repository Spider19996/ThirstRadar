// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useState } from 'react';

import { api } from '@/data';
import { downloadKey, offerToSave } from '@/lib/passwords';
import { useSession } from '@/lib/session';
import { Button, Input, Screen, T } from '@/ui';

export default function Onboarding() {
  const [name, setName] = useState(useSession()?.name ?? '');
  const [share, setShare] = useState(true);
  return (
    <Screen>
      <T big>{t('Wie heißt du?')}</T>
      <Input placeholder={t('Dein Name')} value={name} onChangeText={setName} maxLength={40} />
      <Button title={share ? t('✓ Freunde sehen meinen Verlauf (Zeit und Ort)') : t('Mein Verlauf bleibt privat')} secondary selected={share} onPress={() => setShare(!share)} />
      <T dim>{t('Dein Schlüssel wird dabei als Datei heruntergeladen. Heb sie gut auf, nur damit kommst du wieder in dein Konto.')}</T>
      <Button
        title={t('Los geht\'s')}
        onPress={async () => {
          if (!name.trim()) throw new Error(t('Bitte einen Namen eingeben.'));
          // Privacy first: by the time the profile makes the app usable, the choice is already stored.
          const key = await api.backupKey();
          await api.setShareHistory(share);
          // Offers to keep the key; not every browser can, and saying no is fine.
          if (key) {
            downloadKey(name.trim(), key);
            offerToSave(name.trim(), key).catch(console.warn);
          }
          await api.saveProfile(name);
        }}
      />
    </Screen>
  );
}
