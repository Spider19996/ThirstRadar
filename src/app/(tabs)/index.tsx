// SPDX-License-Identifier: GPL-3.0-or-later
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api, isDemo } from '@/data';
import type { Checkin, Friend, ResponseKind } from '@/data/types';
import { currentPosition } from '@/lib/device';
import { useSession } from '@/lib/session';
import { useData } from '@/lib/useData';
import { whatsappUrl } from '@/lib/whatsapp';
import { Button, Card, confirm, Input, Row, Screen, T, useColors } from '@/ui';

const DRINKS = ['Bier', 'Radler', 'Wein', 'Cocktail', 'Alkoholfrei', 'Kaffee'];
const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export default function Home() {
  const me = useSession()!;
  const [checkins, reload] = useData<Checkin[]>(load, []);
  const [friends] = useData<Friend[]>(loadFriends, []);
  const [drink, setDrink] = useState(DRINKS[0]);
  const [place, setPlace] = useState('');
  const [share, setShare] = useState(!isDemo());
  const [more, setMore] = useState(false);
  const colors = useColors();

  // The last drink becomes the usual one, ready for a single tap next time.
  useEffect(() => {
    AsyncStorage.getItem('usualDrink').then((d) => d && setDrink(d));
  }, []);

  const act = async (p: Promise<void>) => {
    await p;
    await reload();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        <Screen>
          {isDemo() && <T dim>Demo: Verbindet euch unter „Freunde“. Beenden über Profil → Abmelden.</T>}
      <T big>Gerade unterwegs</T>
      {checkins.length === 0 && <T dim>Noch niemand. Mach den Anfang!</T>}
      {checkins.map((c) => {
        const mine = c.userId === me.id;
        const answer = c.responses.find((r) => r.userId === me.id)?.kind;
        const phone = friends.find((f) => f.id === c.userId)?.phone;
        const reply = (kind: ResponseKind) => act(api.respond(c.id, kind));
        return (
          <Card key={c.id}>
            <T big>{mine ? 'Du' : c.userName}: {c.drink}</T>
            <T dim>
              {c.place ? `${c.place} · ` : ''}seit {time(c.createdAt)} Uhr
            </T>
            {c.responses.map((r) => (
              <T key={r.userId}>{r.kind === 'coming' ? `🏃 ${r.name} ist dabei` : `🍻 ${r.name} sagt Prost`}</T>
            ))}
            <Row>
              {!mine && <Button title="Bin dabei" secondary selected={answer === 'coming'} onPress={() => reply('coming')} />}
              {!mine && <Button title="Prost" secondary selected={answer === 'cheers'} onPress={() => reply('cheers')} />}
              {!mine && phone && <Button title="💬 WhatsApp" secondary onPress={() => Linking.openURL(whatsappUrl(phone))} />}
              {c.position && (
                <Button
                  title="Karte"
                  secondary
                  onPress={() => router.push({ pathname: '/map', params: { focus: c.id } })}
                />
              )}
              {mine ? (
                <Button title="Beenden" secondary onPress={() => act(api.endCheckin(c.id))} />
              ) : (
                <Button title="Ausblenden" secondary onPress={() => confirm('Ausblenden?', 'Dieser Check-in verschwindet bei dir.', 'Ausblenden', () => act(api.report(c.id)))} />
              )}
            </Row>
          </Card>
        );
      })}
        </Screen>
      </View>

      <View style={{ backgroundColor: colors.card, padding: 10, gap: 8, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        {more && (
          <>
            <Row>
              {DRINKS.map((d) => (
                <Button key={d} title={d} secondary selected={d === drink} onPress={() => setDrink(d)} />
              ))}
            </Row>
            <Input placeholder="Wo? (optional)" value={place} onChangeText={setPlace} maxLength={60} />
            <Button title={share ? '📍 Standort wird geteilt' : 'Standort nicht teilen'} secondary onPress={() => setShare(!share)} />
          </>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              title={`🍻 ${drink}${share ? ' 📍' : ''} · Bescheid sagen`}
              onPress={async () => {
                const position = share ? await currentPosition() : undefined;
                await act(api.checkIn({ drink, place: place.trim() || undefined, position }));
                await AsyncStorage.setItem('usualDrink', drink);
                setPlace('');
                setMore(false);
              }}
            />
          </View>
          <Button title={more ? '▾' : '▴'} secondary onPress={() => setMore(!more)} />
        </View>
      </View>
    </View>
  );
}

const load = () => api.activeCheckins();
const loadFriends = () => api.friends();
