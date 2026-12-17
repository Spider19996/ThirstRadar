// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { api } from '@/data';
import type { Checkin, Friend, Position, ResponseKind } from '@/data/types';
import { currentPosition, lastPosition } from '@/lib/device';
import { atOneSpot } from '@/lib/together';
import { mapHtml } from '@/lib/mapHtml';
import { getHome, getSpots, addSip, removeSipSince, getNotifyName } from '@/lib/prefs';
import { Map } from '@/ui/Map';
import { wornColor, wornLabel } from '@/lib/badges';
import { useSession } from '@/lib/session';
import { shareNotifyNames } from '@/lib/webPush';
import { useData } from '@/lib/useData';
import { whatsappUrl } from '@/lib/whatsapp';
import { Avatar } from '@/ui/Avatar';
import { DrinkPicker } from '@/ui/DrinkPicker';
import { useTestMode } from '@/lib/devMode';
import { Mood } from '@/ui/Mood';
import { InstallHint } from '@/ui/InstallHint';
import { Promille } from '@/ui/Promille';
import { useContentWidth, useWide } from '@/ui/layout';
import { Button, Card, Chip, confirm, notice, Screen, Strip, T, useColors } from '@/ui';

// Three wordings on trial, a different one from check-in to check-in.
const JOIN = ['🙋 Mittrinker erlaubt?', '🏃 Nachzügler erlaubt?', '🥲 Trinkst du immer alleine?'];
const joinLabel = (id: string) => JOIN[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % JOIN.length];

const time = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

export default function Home() {
  const me = useSession()!;
  const [checkins, reload] = useData<Checkin[]>(load, []);
  const [friends] = useData<Friend[]>(loadFriends, []);
  const [drink, setDrink] = useState('Bier');
  const [hours, setHours] = useState(4);
  const [more, setMore] = useState(false);
  const colors = useColors();
  const maxWidth = useContentWidth();
  const wide = useWide();
  const [counted, setCounted] = useState(0);
  const testing = useTestMode();
  const [scolded, setScolded] = useState<string[]>([]);
  useEffect(() => {
    api.scolds().then((s) => setScolded(s.today)).catch(console.warn);
  }, [checkins]);
  // A spot chosen by hand: either because the position cannot be found, or because it should be elsewhere.
  const [picked, setPicked] = useState<Position>();
  const [page, setPage] = useState<string>();
  const [placeName, setPlaceName] = useState<string>();
  const [saved, setSaved] = useState<{ name: string; icon: string; position: Position }[]>([]);
  const [home, setHomePos] = useState<Position | null>(null);
  useEffect(() => {
    if (!more) return;
    getSpots().then((spots) => setSaved(spots.map((s) => ({ name: s.name, icon: s.icon ?? '📍', position: { lat: s.lat, lng: s.lng } }))));
    getHome().then(setHomePos);
  }, [more]);
  const choose = (name: string, position: Position) => {
    setPlaceName(name);
    setPicked(position);
    setPage(mapHtml([], { ...position, label: '' }, { pick: true, pin: true }));
  };
  const openMap = async () => {
    setPlaceName(undefined);
    const start = await currentPosition().catch(() => lastPosition().then((p) => p ?? getHome()));
    setPicked(start ?? undefined);
    setPage(mapHtml([], start ? { ...start, label: '' } : undefined, { pick: true, pin: !!start }));
    setMore(true);
  };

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
      {scolded.length > 0 && <T>{t('👆 {names} tadelt dich: Trag dein Getränk ein!', { names: scolded.join(', ') })}</T>}
      <Promille changed={counted} />
      <Mood />
      <T big>{t('Gerade unterwegs')}</T>
      {checkins.length === 0 && !testing && <T dim>{t('Noch niemand. Mach den Anfang!')}</T>}
      {testing && checkins.length === 0 && (
        <Card>
          <T dim>{t('Beispiel (nur im Testmodus, niemand hat etwas eingetragen)')}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Avatar />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{`Max Muster · ${t('Bier')}`}</Text>
              <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>{t('Stammkneipe · seit 20:15 Uhr · bis 00:15')}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip wide label={t(JOIN[0])} onPress={() => {}} />
            <Chip wide label={t('Prost')} onPress={() => {}} />
          </View>
        </Card>
      )}
      {atOneSpot(checkins.filter((c, i, all) => all.findIndex((o) => o.userId === c.userId) === i)).map((group) => {
        const cards = group.map((c) => {
        const mine = c.userId === me.id;
        const answer = c.responses.find((r) => r.userId === me.id)?.kind;
        const phone = friends.find((f) => f.id === c.userId)?.phone;
        const reply = (kind: ResponseKind) => act(api.respond(c.id, answer === kind ? null : kind));
        return (
          <Card key={c.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Avatar data={c.avatar} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
                  {mine ? t('Du') : c.userName} · {t(c.drink)}
                </Text>
                {!!wornLabel(c.badges) && <Text numberOfLines={1} style={{ color: wornColor(c.badges) ?? colors.text, fontSize: 13, fontWeight: '700', textShadowColor: wornColor(c.badges), textShadowRadius: ['#ef4444', '#a855f7', '#f97316'].includes(wornColor(c.badges) ?? '') ? 8 : 0 }}>{wornLabel(c.badges)}</Text>}
                <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>
                  {c.place ? `${c.place} · ` : ''}{t('seit {from} Uhr · bis {to}', { from: time(c.createdAt), to: time(c.expiresAt) })}
                </Text>
              </View>
            </View>
            {/* Below the text: on phones the buttons would cover it. */}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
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
                {c.responses.filter((r) => r.kind === 'coming' || r.kind === 'cheers').map((r) => `${r.kind === 'coming' ? '🏃' : '🍻'} ${r.name}`).join('   ')}
              </Text>
            )}
            {mine && c.responses.filter((r) => r.kind === 'ask').map((r) => (
              <View key={r.userId} style={{ gap: 8 }}>
                <T>{t('🙋 {name} will mittrinken', { name: r.name })}</T>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Chip wide label={t('Komm ran')} selected onPress={() => act(api.decide(c.id, r.userId, true))} />
                  <Chip wide label={t('Heute nicht')} onPress={() => act(api.decide(c.id, r.userId, false))} />
                </View>
              </View>
            ))}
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
                <Chip
                  wide
                  label={t(answer === 'coming' ? '✓ Du bist dabei' : answer === 'ask' ? '⏳ Angefragt' : answer === 'declined' ? '🙅 Heute nicht' : joinLabel(c.id))}
                  selected={answer === 'coming' || answer === 'ask'}
                  onPress={() => (answer === 'declined' ? undefined : act(api.respond(c.id, answer === 'coming' || answer === 'ask' ? null : 'ask')))}
                />
                <Chip wide label={t('Prost')} selected={answer === 'cheers'} onPress={() => reply('cheers')} />
              </View>
            )}
          </Card>
        );
        });
        if (group.length < 2) return cards;
        return (
          <View key={`group-${group[0].id}`} style={{ gap: 8, borderWidth: 2, borderColor: colors.accent, borderRadius: 20, padding: 8 }}>
            <T>{t('🤝 Zusammen unterwegs: {names}', { names: group.map((c) => (c.userId === me.id ? t('Du') : c.userName)).join(', ') })}</T>
            {cards}
          </View>
        );
      })}
        </Screen>
      </View>

      <View style={{ backgroundColor: colors.card, padding: 10, gap: 8, width: '100%', maxWidth, alignSelf: 'center', maxHeight: '75%', borderRadius: wide ? 20 : 0, marginBottom: wide ? 16 : 0 }}>
        {more && (
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
            <T dim>{t('Getränk')}</T>
            <DrinkPicker compact value={drink} onChange={setDrink} />
            <T dim>{t('Sichtbar für Freunde')}</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[1, 2, 4, 8].map((h) => (
                <Chip key={h} wide label={`${h} h`} selected={h === hours} onPress={() => setHours(h)} />
              ))}
            </View>
            <T dim>{t('Ort')}</T>
            <Strip>
              <Button title={t('📡 Auto')} secondary selected={!picked && !page} onPress={() => { setPage(undefined); setPicked(undefined); setPlaceName(undefined); }} />
              {home && <Button title={t('🏠 Zuhause')} secondary selected={placeName === t('Zuhause')} onPress={() => choose(t('Zuhause'), home)} />}
              {saved.map((s) => (
                <Button key={`${s.name}${s.position.lat}`} title={`${s.icon} ${s.name}`} secondary selected={placeName === s.name} onPress={() => choose(s.name, s.position)} />
              ))}
              <Button title={t('🗺️ Karte')} secondary selected={!!page && !placeName} onPress={() => openMap()} />
              {!home && <Button title={t('➕ Zuhause')} secondary onPress={() => router.push({ pathname: '/settings/[section]', params: { section: 'spots' } })} />}
            </Strip>
            {page && (
              <>
                <View style={{ height: 260, borderRadius: 16, overflow: 'hidden' }}>
                  <Map html={page} onPick={(p) => (setPlaceName(undefined), setPicked(p))} />
                </View>
                <T dim>{picked ? t('Zieh den Pin an die richtige Stelle oder suche einen Ort.') : t('Tippe auf die Karte oder suche einen Ort, um den Pin zu setzen.')}</T>
              </>
            )}
          </ScrollView>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              title={`🍻 ${t(drink)} · ${t('Bescheid sagen')}`}
              onPress={async () => {
                // Always with the spot, or friends could not find you; without one nothing is sent.
                let position = picked;
                if (!position) {
                  try {
                    position = await currentPosition();
                  } catch {
                    // No spot found: show the map to put the pin on.
                    await openMap();
                    notice(t('Standort nicht gefunden. Setze den Pin auf der Karte und sag dann noch einmal Bescheid.'));
                    return;
                  }
                }
                await act(api.checkIn({ drink, place: placeName, position, hours }));
                await addSip(drink);
                setCounted((n) => n + 1);
                await AsyncStorage.setItem('shareHours', String(hours));
                await AsyncStorage.setItem('usualDrink', drink);
                setMore(false);
                setPage(undefined);
                setPicked(undefined);
                setPlaceName(undefined);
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
const loadFriends = async () => {
  const friends = await api.friends();
  shareNotifyNames(friends, await getNotifyName()).catch(console.warn);
  return friends;
};
