// SPDX-License-Identifier: GPL-3.0-or-later
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Friend, Position } from '@/data/types';
import { currentPosition } from '@/lib/device';
import { DRINKS } from '@/lib/drinks';
import { mapHtml } from '@/lib/mapHtml';
import { parseWhen } from '@/lib/stats';
import { useData } from '@/lib/useData';
import { Button, Input, Row, Screen, T } from '@/ui';
import { Map } from '@/ui/Map';

const two = (n: number) => String(n).padStart(2, '0');
const day = (d: Date) => `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;

/** Adds something to the history afterwards. */
export default function Entry() {
  const [friends] = useData<Friend[]>(load, []);
  const [drink, setDrink] = useState<string>(DRINKS[0]);
  const [date, setDate] = useState(() => day(new Date()));
  const [time, setTime] = useState(() => `${two(new Date().getHours())}:${two(new Date().getMinutes())}`);
  const [hours, setHours] = useState(2);
  const [place, setPlace] = useState('');
  const [present, setPresent] = useState<string[]>([]);
  const [position, setPosition] = useState<Position>();
  const [page, setPage] = useState(() => mapHtml([], undefined, true));
  // Start the map where you are now; the spot itself still has to be tapped.
  useEffect(() => {
    currentPosition()
      .then((p) => p && setPage(mapHtml([], { ...p, label: '' }, true)))
      .catch(console.warn);
  }, []);
  const yesterday = () => setDate(day(new Date(Date.now() - 24 * 3600_000)));

  return (
    <Screen>
      <Row>
        {DRINKS.map((d) => (
          <Button key={d} title={d} secondary selected={d === drink} onPress={() => setDrink(d)} />
        ))}
      </Row>
      <Row>
        <Button title="Heute" secondary selected={date === day(new Date())} onPress={() => setDate(day(new Date()))} />
        <Button title="Gestern" secondary onPress={yesterday} />
      </Row>
      <Input placeholder="Datum, z. B. 12.12." value={date} onChangeText={setDate} />
      <Input placeholder="Uhrzeit, z. B. 20:30" value={time} onChangeText={setTime} />
      <T dim>Wie lange?</T>
      <Row>
        {[0.5, 1, 2, 3, 5, 8].map((h) => (
          <Button key={h} title={h < 1 ? '30 min' : `${h} h`} secondary selected={h === hours} onPress={() => setHours(h)} />
        ))}
      </Row>
      <Input placeholder="Wo? (optional)" value={place} onChangeText={setPlace} maxLength={60} />

      <View style={{ height: 300, borderRadius: 16, overflow: 'hidden' }}>
        <Map html={page} onPick={setPosition} />
      </View>
      <T dim>{position ? 'Ort gewählt.' : 'Wo war das? Auf die Stelle auf der Karte tippen.'}</T>

      {friends.some((f) => f.state === 'friend') && <T>Wer war dabei?</T>}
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

      <Button
        title="Speichern"
        onPress={async () => {
          const at = parseWhen(date, time);
          if (at === null) throw new Error('Bitte Datum (TT.MM.) und Uhrzeit (HH:MM) prüfen. Die Zukunft geht nicht.');
          if (!position) throw new Error('Bitte den Ort auf der Karte antippen.');
          await api.addEntry({ drink, at, until: at + hours * 3600_000, place: place.trim() || undefined, position, with: present });
          if (router.canGoBack()) router.back();
          else router.replace('/history');
        }}
      />
    </Screen>
  );
}

const load = () => api.friends();
