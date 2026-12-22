// SPDX-License-Identifier: GPL-3.0-or-later
// Your own places, which remind you when you get there. They are never sent to friends.
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Position } from '@/data/types';
import { useAddress } from '@/lib/address';
import { currentPosition } from '@/lib/device';
import { spotKey, type Spot } from '@/lib/geo';
import { t } from '@/lib/i18n';
import { mapHtml } from '@/lib/mapHtml';
import { getInside, getSpots, getVisitHours, setInside, setSpots, setVisitHours } from '@/lib/prefs';
import { Button, Chip, Choices, Group, Input, showError, T } from '.';
import { EmojiPicker } from './EmojiPicker';
import { Map } from './Map';

export function Spots() {
  const [spots, setList] = useState<Spot[]>([]);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('📍');
  const [page, setPage] = useState<string>();
  // Editing a place: a new name, and the pin can be moved on the map.
  const [edit, setEdit] = useState<{ spot: Spot; name: string; icon: string; position: Position; map: boolean }>();
  const [hours, setHours] = useState(8);
  useEffect(() => {
    getSpots().then(setList);
    getVisitHours().then(setHours);
  }, []);

  const save = async (next: Spot[]) => {
    await setSpots(next);
    setList(next);
    await api.syncSettings();
  };
  const add = async (p: Position, here: boolean) => {
    if (!name.trim()) throw new Error(t('Bitte zuerst einen Namen für den Ort eingeben.'));
    const spot = { name: name.trim(), icon, lat: p.lat, lng: p.lng };
    // You are standing there right now, no need to say so.
    if (here) await setInside([...(await getInside()), spotKey(spot)]);
    setName('');
    setPage(undefined);
    await save([...spots, spot]);
  };

  return (
    <>
      <Group title={t('Meine Orte')} info={[
        t('Diese Orte stehen auch beim Nachtragen zur Schnellauswahl bereit, zum Beispiel „Bei Anna“.'),
        t('Kommst du an einem deiner Orte an, fragt dich die App, was du trinkst, und sagt auf Wunsch deinen Freunden Bescheid. Das geht nur, solange sie geöffnet ist: Im Hintergrund darf eine Web-App deinen Standort nicht sehen.'),
        t('Bei dir zu Hause fragt die App nie.'),
      ]}>
      {spots.length === 0 && <T dim>{t('Noch keine Orte gespeichert.')}</T>}
      {spots.map((s) => (
        <View key={spotKey(s)} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <T>{`${s.icon ?? '📍'} ${s.name}`}</T>
              <Address at={s} />
            </View>
            <Chip icon="✏️" label={t('Bearbeiten')} onPress={() => setEdit({ spot: s, name: s.name, icon: s.icon ?? '📍', position: { lat: s.lat, lng: s.lng }, map: false })} />
            <Chip icon="❌" label={t('Entfernen')} onPress={() => save(spots.filter((o) => o !== s))} />
          </View>
          {edit?.spot === s && (
            <>
              <Input placeholder={t('Name des Ortes')} value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={60} />
              <Icons value={edit.icon} onChange={(i) => setEdit({ ...edit, icon: i })} />
              <Button title={edit.map ? t('Karte schließen') : t('📍 Auf der Karte verschieben')} secondary onPress={() => setEdit({ ...edit, map: !edit.map })} />
              {edit.map && (
                <View style={{ height: 300, borderRadius: 16, overflow: 'hidden' }}>
                  <Map html={mapHtml([], { ...edit.position, label: '' }, { pick: true, pin: true })} onPick={(position) => setEdit((e) => e && { ...e, position })} />
                </View>
              )}
              <Button
                title={t('Speichern')}
                onPress={async () => {
                  if (!edit.name.trim()) throw new Error(t('Bitte zuerst einen Namen für den Ort eingeben.'));
                  await save(spots.map((o) => (o === s ? { name: edit.name.trim(), icon: edit.icon, lat: edit.position.lat, lng: edit.position.lng } : o)));
                  setEdit(undefined);
                }}
              />
              <Button title={t('Abbrechen')} secondary onPress={() => setEdit(undefined)} />
            </>
          )}
        </View>
      ))}
      </Group>
      <Group title={t('Ort hinzufügen')} info={t('Gib dem Ort einen Namen und ein Emoji. Dann nimm deinen jetzigen Standort oder tippe die Stelle auf der Karte an.')}>
      <Input placeholder={t('Name des Ortes, z. B. Stammkneipe')} value={name} onChangeText={setName} maxLength={60} />
      <Icons value={icon} onChange={setIcon} />
      <Button title={t('📍 Ich bin gerade dort')} onPress={async () => add(await currentPosition(), true)} />
      <Button
        title={page ? t('Karte schließen') : t('Auf der Karte wählen')}
        secondary
        onPress={async () => {
          if (page) return setPage(undefined);
          const here = await currentPosition().catch(() => undefined);
          setPage(mapHtml([], here && { ...here, label: '' }, { pick: true }));
        }}
      />
      {page && (
        <View style={{ height: 300, borderRadius: 16, overflow: 'hidden' }}>
          <Map html={page} onPick={(p) => add(p, false).catch(showError)} />
        </View>
      )}
      </Group>
      <Group title={t('Frage beim Ankommen')} info={t('So lange muss die App dich nicht an einem Ort gesehen haben, bis sie dort wieder fragt.')}>
        <T dim>{t('Erneut fragen nach')}</T>
        <Choices<number>
          value={hours}
          options={[...[4, 8, 12, 24].map((h): [number, string] => [h, `${h} h`]), [0, t('Nie')]]}
          onChange={async (h) => {
            setHours(h);
            await setVisitHours(h);
            await api.syncSettings();
          }}
        />
      </Group>
    </>
  );
}

/** The address under a pin; nothing while it is not known. */
export function Address({ at }: { at: Position }) {
  const text = useAddress(at);
  return text ? <T dim>{text}</T> : null;
}

/** The chosen emoji; a tap shows all of them. */
function Icons({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button title={`${value} ${t('Emoji wählen')}`} secondary onPress={() => setOpen(!open)} />
      {open && <EmojiPicker store="spotFavorites" selected={(i) => i === value} onPick={(i) => { onChange(i); setOpen(false); }} />}
    </>
  );
}
