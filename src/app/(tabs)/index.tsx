// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { api } from '@/data';
import type { Checkin, Friend, ResponseKind } from '@/data/types';
import { currentPosition } from '@/lib/device';
import { wornLabel } from '@/lib/badges';
import { addSip, removeSipSince } from '@/lib/prefs';
import { useSession } from '@/lib/session';
import { useData } from '@/lib/useData';
import { whatsappUrl } from '@/lib/whatsapp';
import { Avatar } from '@/ui/Avatar';
import { DrinkPicker } from '@/ui/DrinkPicker';
import { InstallHint } from '@/ui/InstallHint';
import { Promille } from '@/ui/Promille';
import { useContentWidth, useWide } from '@/ui/layout';
import { Button, Card, Chip, confirm, Input, Row, Screen, T, useColors } from '@/ui';

const time = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

export default function Home() {
  const me = useSession()!;
  const [checkins, reload] = useData<Checkin[]>(load, []);
  const [friends] = useData<Friend[]>(loadFriends, []);
  const [drink, setDrink] = useState('Bier');
  const [place, setPlace] = useState('');
  const [share, setShare] = useState(true);
  const [hours, setHours] = useState(4);
  const [more, setMore] = useState(false);
  const colors = useColors();
  const maxWidth = useContentWidth();
  const wide = useWide();
  const [counted, setCounted] = useState(0);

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
      <InstallHint />
      <Promille changed={counted} />
      <T big>{t('Gerade unterwegs')}</T>
      {checkins.length === 0 && <T dim>{t('Noch niemand. Mach den Anfang!')}</T>}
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
                  {mine ? t('Du') : c.userName} · {t(c.drink)}
                </Text>
                {!!wornLabel(c.badges) && <Text numberOfLines={1} style={{ color: colors.text, fontSize: 13 }}>{wornLabel(c.badges)}</Text>}
                <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>
                  {c.place ? `${c.place} · ` : ''}{t('seit {from} Uhr · bis {to}', { from: time(c.createdAt), to: time(c.expiresAt) })}
                </Text>
              </View>
              {!mine && phone && <Chip icon="💬" label="WhatsApp" onPress={() => Linking.openURL(whatsappUrl(phone))} />}
              {c.position && <Chip icon="🗺️" label={t('Auf der Karte zeigen')} onPress={() => router.push({ pathname: '/map', params: { focus: c.id } })} />}
              {mine ? (
                <Chip icon="✕" label={t('Beenden')} onPress={() => act(api.endCheckin(c.id))} />
              ) : (
                <Chip icon="✕" label={t('Ausblenden')} onPress={() => confirm(t('Ausblenden?'), t('Dieser Check-in verschwindet bei dir.'), t('Ausblenden'), () => act(api.report(c.id)))} />
              )}
            </View>
            {c.responses.length > 0 && (
              <Text style={{ color: colors.text, fontSize: 13 }}>
                {c.responses.map((r) => `${r.kind === 'coming' ? '🏃' : '🍻'} ${r.name}`).join('   ')}
              </Text>
            )}
            {mine && (
              <Chip
                label={t('↩ Zurücknehmen')}
                onPress={() =>
                  confirm(t('Zurücknehmen?'), t('Der Check-in verschwindet auch aus dem Verlauf, und das Getränk wird nicht gezählt.'), t('Zurücknehmen'), async () => {
                    await act(api.retractCheckin(c.id));
                    await removeSipSince(Date.parse(c.createdAt));
                    setCounted((n) => n + 1);
                  })
                }
              />
            )}
            {!mine && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip wide label={t('Bin dabei')} selected={answer === 'coming'} onPress={() => reply('coming')} />
                <Chip wide label={t('Prost')} selected={answer === 'cheers'} onPress={() => reply('cheers')} />
              </View>
            )}
          </Card>
        );
      })}
        </Screen>
      </View>

      <View style={{ backgroundColor: colors.card, padding: 10, gap: 8, width: '100%', maxWidth, alignSelf: 'center', maxHeight: '75%', borderRadius: wide ? 20 : 0, marginBottom: wide ? 16 : 0 }}>
        {more && (
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
            <DrinkPicker value={drink} onChange={setDrink} />
            <Button title={t('Nur für mich zählen: {drink}', { drink: t(drink) })} secondary onPress={async () => { await addSip(drink); setCounted((n) => n + 1); }} />
            <T dim>{t('Sichtbar für')}</T>
            <Row>
              {[1, 2, 4, 8].map((h) => (
                <Button key={h} title={`${h} h`} secondary selected={h === hours} onPress={() => setHours(h)} />
              ))}
            </Row>
            <Input placeholder={t('Wo? (optional)')} value={place} onChangeText={setPlace} maxLength={60} />
            <Button title={share ? t('📍 Standort wird geteilt') : t('Standort nicht teilen')} secondary onPress={() => setShare(!share)} />
          </ScrollView>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              title={`🍻 ${t(drink)}${share ? ' 📍' : ''} · ${t('Bescheid sagen')}`}
              onPress={async () => {
                const position = share ? await currentPosition() : undefined;
                await act(api.checkIn({ drink, place: place.trim() || undefined, position, hours }));
                await addSip(drink);
                setCounted((n) => n + 1);
                await AsyncStorage.setItem('shareHours', String(hours));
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
