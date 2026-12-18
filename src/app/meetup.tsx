// SPDX-License-Identifier: GPL-3.0-or-later
// A new plan: what, when and where. Friends get a notification, and answer yes, maybe or no.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import { t } from '@/lib/i18n';
import { getHome, getSpots } from '@/lib/prefs';
import { Button, Chip, Group, Input, Screen, T, useColors } from '@/ui';

/** The next full hour two hours from now, as `datetime-local` wants it. */
const suggestion = () => {
  const d = new Date(Date.now() + 2 * 3_600_000);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export default function NewMeetup() {
  const colors = useColors();
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [time, setTime] = useState(suggestion);
  // My places, to pick from: home and the saved ones.
  const [mine, setMine] = useState<{ icon: string; name: string }[]>([]);
  useEffect(() => {
    Promise.all([getHome(), getSpots()]).then(([home, spots]) =>
      setMine([...(home ? [{ icon: '🏠', name: t('Zuhause') }] : []), ...spots.map((s) => ({ icon: s.icon ?? '📍', name: s.name }))]),
    );
  }, []);
  return (
    <Screen>
      <Group title={t('Neue Verabredung')} info={<T dim>{t('Alle deine Freunde bekommen eine Benachrichtigung und können zusagen. Du siehst, wer kommt.')}</T>}>
        <Input placeholder={t('Was? z. B. Grillen')} value={title} onChangeText={setTitle} maxLength={60} />
        <Input placeholder={t('Wo? (freiwillig)')} value={place} onChangeText={setPlace} maxLength={60} />
        {mine.length > 0 && (
          <View style={{ gap: 6 }}>
            <T dim>{t('Meine Orte')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {mine.map((m) => (
                <Chip key={m.name} label={`${m.icon} ${m.name}`} selected={place === m.name} onPress={() => setPlace(place === m.name ? '' : m.name)} />
              ))}
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T>{t('Wann?')}</T>
          </View>
          <input
            type="datetime-local"
            aria-label={t('Wann?')}
            value={time}
            onChange={(e) => setTime(e.target.value)}
            style={{ fontSize: 16, padding: 12, borderRadius: 12, border: 0, background: colors.bg, color: colors.text }}
          />
        </View>
        <Button
          title={t('Verabreden')}
          onPress={async () => {
            await api.createMeetup({ title, place: place.trim() || undefined, startsAt: new Date(time).getTime() });
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
      </Group>
    </Screen>
  );
}
