// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Friend } from '@/data/types';
import { wornLabel } from '@/lib/badges';
import { useData } from '@/lib/useData';
import { whatsappUrl } from '@/lib/whatsapp';
import { Button, Card, confirm, Input, Row, Screen, T } from '@/ui';
import { Avatar } from '@/ui/Avatar';
import { Invite } from '@/ui/Invite';

export default function Friends() {
  const [friends, reload] = useData<Friend[]>(load, []);
  const [number, setNumber] = useState<{ id: string; phone: string }>();
  const [editing, setEditing] = useState<{ id: string; nickname: string }>();
  const act = async (p: Promise<void>) => {
    await p;
    await reload();
  };

  return (
    <Screen>
      <T big>{t('Freundesliste ({n})', { n: friends.filter((f) => f.state === 'friend').length })}</T>
      {friends.length === 0 ? (
        <>
          <T dim>{t('Noch niemand da. Scanne einen Code oder teile deinen.')}</T>
          <Invite onSent={reload} />
        </>
      ) : (
        <Button title={t('➕ Freund hinzufügen')} onPress={() => router.push('/invite')} />
      )}

      {sorted(friends).map((f) => (
        <Card key={f.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar data={f.avatar} />
            <View style={{ flex: 1 }}>
              <T big>{f.name}</T>
              {!!wornLabel(f.badges) && <T>{wornLabel(f.badges)}</T>}
              {/* Names are free to choose; the end of the key tells namesakes apart. */}
              {friends.some((o) => o.id !== f.id && o.name === f.name) && <T dim>{t('Kennung {id}', { id: f.id.slice(-6) })}</T>}
            </View>
          </View>
          {!!f.ownName && <T dim>{t('nennt sich {name}', { name: f.ownName })}</T>}
          {editing?.id === f.id && (
            <>
              <Input
                placeholder={t('Spitzname, nur für dich (leer = eigener Name)')}
                value={editing.nickname}
                onChangeText={(nickname) => setEditing({ id: f.id, nickname })}
                maxLength={40}
                autoFocus
              />
              <Button
                title={t('Spitzname speichern')}
                onPress={async () => {
                  await act(api.setNickname(f.id, editing.nickname));
                  setEditing(undefined);
                }}
              />
            </>
          )}
          {number?.id === f.id && (
            <>
              <Input
                placeholder={t('Handynummer, z. B. 0170 1234567')}
                value={number.phone}
                onChangeText={(phone) => setNumber({ id: f.id, phone })}
                keyboardType="phone-pad"
                autoFocus
              />
              <T dim>{t('Bleibt nur auf diesem Gerät. Leer speichern entfernt die Nummer.')}</T>
              <Button
                title={t('Nummer speichern')}
                onPress={async () => {
                  await act(api.setPhone(f.id, number.phone));
                  setNumber(undefined);
                }}
              />
            </>
          )}
          {f.state !== 'friend' && <T dim>{f.state === 'incoming' ? t('Möchte dein Freund sein') : t('Anfrage gesendet')}</T>}
          <Row>
            {f.state === 'incoming' && <Button title={t('Annehmen')} onPress={() => act(api.acceptFriend(f.id))} />}
            {f.state === 'friend' && <Button title={t('📖 Verlauf')} secondary onPress={() => router.push({ pathname: '/friend/[id]', params: { id: f.id } })} />}
            {f.state === 'friend' && f.phone && <Button title="💬 WhatsApp" onPress={() => Linking.openURL(whatsappUrl(f.phone!))} />}
            {f.state === 'friend' && (
              <Button
                title={number?.id === f.id ? t('Abbrechen') : f.phone ? t('Nummer ändern') : t('💬 WhatsApp einrichten')}
                secondary
                onPress={() => setNumber(number?.id === f.id ? undefined : { id: f.id, phone: f.phone ? `+${f.phone}` : '' })}
              />
            )}
            <Button
              title={editing?.id === f.id ? t('Abbrechen') : t('Umbenennen')}
              secondary
              onPress={() => setEditing(editing?.id === f.id ? undefined : { id: f.id, nickname: f.ownName === undefined ? '' : f.name })}
            />
            <Button title={t('Entfernen')} secondary onPress={() => confirm(t('{name} entfernen?', { name: f.name }), t('Ihr seht eure Check-ins dann nicht mehr.'), t('Entfernen'), () => act(api.removeFriend(f.id)))} />
            <Button title={t('Blockieren')} secondary onPress={() => confirm(t('{name} blockieren?', { name: f.name }), t('Anfragen und Nachrichten dieser Person werden ignoriert.'), t('Blockieren'), () => act(api.blockUser(f.id)))} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}

const load = () => api.friends();

// Open requests first, then friends by name.
const ORDER = { incoming: 0, friend: 1, outgoing: 2 };
const sorted = (list: Friend[]) => [...list].sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name));
