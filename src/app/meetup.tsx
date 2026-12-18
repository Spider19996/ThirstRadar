// SPDX-License-Identifier: GPL-3.0-or-later
// A new plan: what, when and where. Friends get a notification, and answer yes, maybe or no.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Position } from '@/data/types';
import { t } from '@/lib/i18n';
import { currentPosition, lastPosition } from '@/lib/device';
import { mapHtml } from '@/lib/mapHtml';
import { getHome, getSpots } from '@/lib/prefs';
import { useSession } from '@/lib/session';
import { Map } from '@/ui/Map';
import { Button, Chip, Group, Input, Screen, T, useColors } from '@/ui';

/** The next full hour two hours from now, as `datetime-local` wants it. */
const suggestion = () => {
  const d = new Date(Date.now() + 2 * 3_600_000);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const local = (at: number) => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export default function NewMeetup() {
  const colors = useColors();
  // With a key, a plan of yours is changed instead of a new one made.
  const { key } = useLocalSearchParams<{ key?: string }>();
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [time, setTime] = useState(suggestion);
  // My places, to pick from: home and the saved ones.
  // Friends see what is typed, so home goes out as "Bei <name>", not as "Zuhause".
  const me = useSession();
  const [mine, setMine] = useState<{ icon: string; name: string; label?: string; position: Position }[]>([]);
  // Set when one of my places is picked, so that friends can open it in their maps app.
  const [position, setPosition] = useState<Position>();
  // The map to put a pin on, for a place that is not saved.
  const [page, setPage] = useState<string>();
  const openMap = async () => {
    const start = await currentPosition().catch(() => lastPosition().then((p) => p ?? getHome()));
    setPage(mapHtml([], start ? { ...start, label: '' } : undefined, { pick: true, pin: !!start }));
  };
  useEffect(() => {
    if (!key) return;
    api.meetups().then((list) => {
      const m = list.find((o) => o.key === key);
      if (!m) return;
      setTitle(m.title);
      setPlace(m.place ?? '');
      setPosition(m.position);
      setTime(local(m.startsAt));
    });
  }, [key]);
  useEffect(() => {
    Promise.all([getHome(), getSpots()]).then(([home, spots]) =>
      setMine([...(home ? [{ icon: '🏠', name: t('Bei {name}', { name: me?.name ?? '' }), label: t('Zuhause'), position: home }] : []), ...spots.map((s) => ({ icon: s.icon ?? '📍', name: s.name, position: { lat: s.lat, lng: s.lng } }))]),
    );
  }, [me?.name]);
  return (
    <Screen>
      <Group title={key ? t('Verabredung ändern') : t('Neue Verabredung')} info={<T dim>{t('Alle deine Freunde bekommen eine Benachrichtigung und können zusagen. Du siehst, wer kommt.')}</T>}>
        <Input placeholder={t('Was? z. B. Grillen')} value={title} onChangeText={setTitle} maxLength={60} />
        {(
          <View style={{ gap: 6 }}>
            <T dim>{t('Wo? (freiwillig)')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {mine.map((m) => (
                <Chip key={m.name} label={`${m.icon} ${m.label ?? m.name}`} selected={place === m.name} onPress={() => (setPage(undefined), setPlace(place === m.name ? '' : m.name), setPosition(place === m.name ? undefined : m.position))} />
              ))}
              <Chip label={`🗺️ ${t('Karte')}`} selected={!!page} onPress={() => (page ? setPage(undefined) : openMap())} />
            </View>
            {!!page && (
              <>
                <View style={{ height: 260, borderRadius: 16, overflow: 'hidden' }}>
                  <Map html={page} onPick={(p) => (setPosition(p), setPlace(t('Ort auf der Karte')))} />
                </View>
                <T dim>{position ? t('Zieh den Pin an die richtige Stelle oder suche einen Ort.') : t('Tippe auf die Karte oder suche einen Ort, um den Pin zu setzen.')}</T>
              </>
            )}
            {!!position && <T dim>{t('Deine Freunde sehen den Ort und können ihn in ihrer Karten-App öffnen.')}</T>}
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
          title={key ? t('Speichern') : t('Verabreden')}
          onPress={async () => {
            const plan = { title, place: place.trim() || undefined, position, startsAt: new Date(time).getTime() };
            await (key ? api.editMeetup(key, plan) : api.createMeetup(plan));
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
      </Group>
    </Screen>
  );
}
