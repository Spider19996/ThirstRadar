// SPDX-License-Identifier: GPL-3.0-or-later
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { api, isDemo } from '@/data';
import type { Checkin, Friend, ResponseKind } from '@/data/types';
import * as autoEnd from '@/lib/autoEnd';
import { currentPosition } from '@/lib/device';
import { DRINKS } from '@/lib/drinks';
import { useSession } from '@/lib/session';
import { useData } from '@/lib/useData';
import { whatsappUrl } from '@/lib/whatsapp';
import { Avatar } from '@/ui/Avatar';
import { Button, Card, Chip, confirm, Input, Row, Screen, showError, T, useColors } from '@/ui';

const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export default function Home() {
  const me = useSession()!;
  const [checkins, reload] = useData<Checkin[]>(load, []);
  const [friends] = useData<Friend[]>(loadFriends, []);
  const [drink, setDrink] = useState<string>(DRINKS[0]);
  const [place, setPlace] = useState('');
  const [share, setShare] = useState(!isDemo());
  const [hours, setHours] = useState(4);
  const [more, setMore] = useState(false);
  const colors = useColors();

  // The last drink becomes the usual one, ready for a single tap next time.
  useEffect(() => {
    AsyncStorage.getItem('usualDrink').then((d) => d && setDrink(d));
    AsyncStorage.getItem('shareHours').then((h) => h && setHours(Number(h)));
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Avatar data={c.avatar} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
                  {mine ? 'Du' : c.userName} {c.badges?.join('')} · {c.drink}
                </Text>
                <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>
                  {c.place ? `${c.place} · ` : ''}seit {time(c.createdAt)} Uhr · bis {time(c.expiresAt)}
                </Text>
              </View>
              {!mine && phone && <Chip icon="💬" label="WhatsApp" onPress={() => Linking.openURL(whatsappUrl(phone))} />}
              {c.position && <Chip icon="🗺️" label="Auf der Karte zeigen" onPress={() => router.push({ pathname: '/map', params: { focus: c.id } })} />}
              {mine ? (
                <Chip icon="✕" label="Beenden" onPress={() => act(api.endCheckin(c.id).then(autoEnd.stop))} />
              ) : (
                <Chip icon="✕" label="Ausblenden" onPress={() => confirm('Ausblenden?', 'Dieser Check-in verschwindet bei dir.', 'Ausblenden', () => act(api.report(c.id)))} />
              )}
            </View>
            {c.responses.length > 0 && (
              <Text style={{ color: colors.text, fontSize: 13 }}>
                {c.responses.map((r) => `${r.kind === 'coming' ? '🏃' : '🍻'} ${r.name}`).join('   ')}
              </Text>
            )}
            {!mine && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip wide label="Bin dabei" selected={answer === 'coming'} onPress={() => reply('coming')} />
                <Chip wide label="Prost" selected={answer === 'cheers'} onPress={() => reply('cheers')} />
              </View>
            )}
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
            <T dim>Sichtbar für</T>
            <Row>
              {[1, 2, 4, 8].map((h) => (
                <Button key={h} title={`${h} h`} secondary selected={h === hours} onPress={() => setHours(h)} />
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
                await act(api.checkIn({ drink, place: place.trim() || undefined, position, hours }));
                await AsyncStorage.setItem('shareHours', String(hours));
                const own = (await api.activeCheckins()).find((c) => c.userId === me.id);
                if (own && position) await autoEnd.watch(own.id, position).catch(showError);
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
