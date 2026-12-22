// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Friend, Position } from '@/data/types';
import { drinkIcon } from '@/lib/drinks';
import { getSpots } from '@/lib/prefs';
import { currentPosition } from '@/lib/device';
import { mapHtml } from '@/lib/mapHtml';
import { parseWhen } from '@/lib/stats';
import { useData } from '@/lib/useData';
import { Button, Card, celebrate, Chip, Input, Row, Screen, T } from '@/ui';
import { DrinkPicker } from '@/ui/DrinkPicker';
import { Map } from '@/ui/Map';

const two = (n: number) => String(n).padStart(2, '0');
const day = (d: Date) => `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;

/** Adds something to the history afterwards. */
export default function Entry() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const [friends] = useData<Friend[]>(load, []);
  const [drink, setDrink] = useState('Bier');
  const [date, setDate] = useState(() => day(new Date()));
  const [time, setTime] = useState(() => `${two(new Date().getHours())}:${two(new Date().getMinutes())}`);
  const [hours, setHours] = useState(0.5);
  const [count, setCount] = useState(1);
  const [saved, setSaved] = useState(0);
  const [place, setPlace] = useState('');
  const [present, setPresent] = useState<string[]>([]);
  const [position, setPosition] = useState<Position>();
  const [page, setPage] = useState(() => mapHtml([], undefined, { pick: true }));
  // Start the map where you are now; the spot itself still has to be tapped.
  useEffect(() => {
    currentPosition()
      .then((p) => p && setPage(mapHtml([], { ...p, label: '' }, { pick: true })))
      .catch(console.warn);
  }, []);
  // Editing: start from what is there.
  useEffect(() => {
    if (!key) return;
    api.history().then((log) => {
      const e = log.find((x) => x.key === key);
      if (!e) return;
      const from = new Date(e.at);
      setDrink(e.drink);
      setDate(day(from));
      setTime(`${two(from.getHours())}:${two(from.getMinutes())}`);
      if (e.until && e.until > e.at) setHours((e.until - e.at) / 3600_000);
      setPlace(e.place ?? '');
      setPosition(e.position);
      if (e.position) setPage(mapHtml([], { ...e.position, label: '' }, { pick: true }));
    });
  }, [key]);
  // Quick choice: your own places (for example at friends') and the places you used before.
  const [quick, setQuick] = useState<{ name: string; icon: string; position: Position }[]>([]);
  useEffect(() => {
    Promise.all([getSpots(), api.history()]).then(([spots, log]) => {
      const list = spots.map((s) => ({ name: s.name, icon: s.icon ?? '📍', position: { lat: s.lat, lng: s.lng } }));
      for (const e of [...log].sort((a, b) => b.at - a.at))
        if (e.place && e.position && !list.some((q) => q.name.toLowerCase() === e.place!.trim().toLowerCase())) list.push({ name: e.place.trim(), icon: '🕘', position: e.position });
      setQuick(list.slice(0, 12));
    });
  }, []);
  const yesterday = () => setDate(day(new Date(Date.now() - 24 * 3600_000)));

  return (
    <Screen>
      {key && <Stack.Screen options={{ title: t('Eintrag bearbeiten') }} />}
      <Card>
        <DrinkPicker label={t('Was?')} compact value={drink} onChange={setDrink} />
        {!key && <T dim>{t('Wie viele nacheinander?')}</T>}
        {!key && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Chip key={n} wide label={`${n}×`} selected={n === count} onPress={() => setCount(n)} />
            ))}
          </View>
        )}
      </Card>
      <Card>
        <T>{t('Wann?')}</T>
        <Row>
          <Button title={t('Heute')} secondary selected={date === day(new Date())} onPress={() => setDate(day(new Date()))} />
          <Button title={t('Gestern')} secondary selected={date === day(new Date(new Date().getTime() - 24 * 3600_000))} onPress={yesterday} />
        </Row>
        <Input placeholder={t('Datum, z. B. 12.12.')} value={date} onChangeText={setDate} />
        <Input placeholder={t('Uhrzeit, z. B. 20:30')} value={time} onChangeText={setTime} />
        <T dim>{t('Wie lange pro Getränk?')}</T>
        <Row>
          {[0.5, 1, 2, 3].map((h) => (
            <Button key={h} title={h < 1 ? '30 min' : `${h} h`} secondary selected={h === hours} onPress={() => setHours(h)} />
          ))}
        </Row>
      </Card>
      <Card>
        <T>{t('Wo?')}</T>
        {quick.length > 0 && (
          <>
            <T dim>{t('Schnellauswahl (Meine Orte und zuletzt benutzt)')}</T>
            <Row>
              {quick.map((q) => (
                <Button
                  key={q.name}
                  title={`${q.icon} ${q.name}`}
                  secondary
                  selected={place === q.name}
                  onPress={() => {
                    setPlace(q.name);
                    setPosition(q.position);
                    setPage(mapHtml([], { ...q.position, label: '' }, { pick: true }));
                  }}
                />
              ))}
            </Row>
          </>
        )}
        <Input placeholder={t('Name des Ortes (optional)')} value={place} onChangeText={setPlace} maxLength={60} />
        <View style={{ height: 260, borderRadius: 16, overflow: 'hidden' }}>
          <Map html={page} onPick={setPosition} />
        </View>
        <T dim>{position ? t('Ort gewählt.') : t('Wo war das? Auf die Stelle auf der Karte tippen.')}</T>
      </Card>
      {!key && friends.some((f) => f.state === 'friend') && (
        <Card>
          <T>{t('Wer war dabei?')}</T>
          <Row>
            {friends
              .filter((f) => f.state === 'friend')
              .map((f) => (
                <Button
                  key={f.id}
                  title={f.name}
                  secondary
                  selected={present.includes(f.id)}
                  onPress={() => setPresent((p) => (p.includes(f.id) ? p.filter((id) => id !== f.id) : [...p, f.id]))}
                />
              ))}
          </Row>
        </Card>
      )}
      {saved > 0 && <T dim>{t('{n} Einträge gespeichert. Du kannst gleich weitere nachtragen.', { n: saved })}</T>}
      {!key && <Button title={t('Speichern und noch eins')} secondary onPress={() => save(false)} />}
      <Button title={t('Speichern')} onPress={() => save(true)} />
    </Screen>
  );

  async function save(leave: boolean) {
    const at = parseWhen(date, time);
    if (at === null) throw new Error(t('Bitte Datum (TT.MM.) und Uhrzeit (HH:MM) prüfen. Die Zukunft geht nicht.'));
    if (!position) throw new Error(t('Bitte den Ort auf der Karte antippen.'));
    if (key) {
      await api.editEntry(key, { drink, at, until: at + hours * 3600_000, place: place.trim() || undefined, position });
      celebrate(drinkIcon(drink), t('Änderung gespeichert.'));
      if (router.canGoBack()) router.back();
      else router.replace('/history');
      return;
    }
    // Several in a row follow each other, each one after the one before.
    for (let i = 0; i < count; i++) {
      const from = at + i * hours * 3600_000;
      await api.addEntry({ drink, at: from, until: from + hours * 3600_000, place: place.trim() || undefined, position, with: present });
    }
    celebrate(drinkIcon(drink), count === 1 ? t('{drink} eingetragen.', { drink: t(drink) }) : t('{n}× {drink} eingetragen.', { n: count, drink: t(drink) }));
    if (leave) {
      if (router.canGoBack()) router.back();
      else router.replace('/history');
      return;
    }
    // Ready for the next one: starts where this series ended.
    const next = new Date(at + count * hours * 3600_000);
    setDate(day(next));
    setTime(`${two(next.getHours())}:${two(next.getMinutes())}`);
    setCount(1);
    setSaved((n) => n + count);
  }
}

const load = () => api.friends();
