// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { Image, Switch, View } from 'react-native';

import { api, cancelSetup } from '@/data';
import { isRude } from '@/lib/badwords';
import { t } from '@/lib/i18n';
import { downloadKey, offerToSave } from '@/lib/passwords';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Screen, T, useColors } from '@/ui';

/** An icon next to a title and what it means; `children` sits at the right edge. */
function Point({ icon, title, text, children }: { icon: string; title: string; text: string; children?: React.ReactNode }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <T big>{icon}</T>
        <View style={{ flex: 1, gap: 2 }}>
          <T>{title}</T>
          <T dim>{text}</T>
        </View>
        {children}
      </View>
    </Card>
  );
}

export default function Onboarding() {
  const colors = useColors();
  const me = useSession();
  const [name, setName] = useState(me?.name ?? '');
  const [share, setShare] = useState(me?.shareHistory ?? true);
  // Somebody who was set up before and has no name now: the filter took it away.
  const removed = !!me?.ageOk && !me.name;
  // Fetched ahead: browsers only download and ask to save right after a tap, not seconds later.
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    api.backupKey().then(setKey);
  }, []);
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Image source={require('@/assets/images/logo-app.webp')} style={{ width: 120, height: 120 }} />
        <T big>{t('DurstRadar')}</T>
        <T dim>{t('Willkommen')}</T>
        <T big>{t('Wie heißt du?')}</T>
        <T dim>{t('So sehen dich deine Freunde.')}</T>
        {removed && <T dim>{t('Dein bisheriger Name wurde entfernt, weil er ein Schimpfwort enthält.')}</T>}
      </View>
      <Input placeholder={t('Dein Name')} value={name} onChangeText={setName} maxLength={40} />
      <Point icon="📖" title={t('Verlauf teilen')} text={t('Freunde sehen, wann, wo und mit wem du angestoßen hast.')}>
        <Switch value={share} onValueChange={setShare} accessibilityLabel={t('Verlauf teilen')} trackColor={{ true: colors.accent, false: colors.dim }} {...{ activeThumbColor: '#fff' }} />
      </Point>
      <Point icon="🔑" title={t('Dein Schlüssel')} text={t('Er wird gleich als Datei heruntergeladen. Nur damit kommst du wieder in dein Konto.')} />
      <Button
        title={t('Los geht\'s')}
        onPress={async () => {
          if (!name.trim()) throw new Error(t('Bitte einen Namen eingeben.'));
          // Before anything is downloaded under that name.
          if (isRude(name)) throw new Error(t('Bitte wähle einen anderen Namen, dieser enthält ein Schimpfwort.'));
          if (key) {
            downloadKey(name.trim(), key);
            // Not every browser can offer to keep it, and saying no is fine.
            offerToSave(name.trim(), key).catch(console.warn);
          }
          // Talks to the relays and can take a while, so it comes after the two above.
          await api.setShareHistory(share);
          await api.saveProfile(name);
        }}
      />
      <Button title={t('← Zurück')} secondary onPress={cancelSetup} />
    </Screen>
  );
}
