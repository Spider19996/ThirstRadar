// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { clock } from '@/lib/dates';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState, useMemo } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { api } from '@/data';
import type { Checkin, Friend, Position } from '@/data/types';
import { currentPosition, keepPlace, lastPlace, lastPosition, type Place } from '@/lib/device';
import { drinkIcon } from '@/lib/drinks';
import { useEffectsOff } from '@/lib/effects';
import { atOneSpot, stillComing, withCompany } from '@/lib/together';
import { mapHtml } from '@/lib/mapHtml';
import { playSound } from '@/lib/sounds';
import { getHome, getSpots, addSip, removeSipSince, getNotifyName } from '@/lib/prefs';
import { Map } from '@/ui/Map';
import { wornColor, wornEffect, wornLabel, wornStory } from '@/lib/badges';
import { getEarned } from '@/lib/badgeState';
import { useSession } from '@/lib/session';
import { shareNotifyNames } from '@/lib/webPush';
import { useData } from '@/lib/useData';
import { whatsappUrl } from '@/lib/whatsapp';
import { Avatar } from '@/ui/Avatar';
import { EmojiPicker } from '@/ui/EmojiPicker';
import { DrinkPicker } from '@/ui/DrinkPicker';
import { Mood } from '@/ui/Mood';
import { InstallHint } from '@/ui/InstallHint';
import { RelayHint } from '@/ui/RelayHint';
import { Promille } from '@/ui/Promille';
import { useContentWidth, useWide } from '@/ui/layout';
import { Button, Card, celebrate, Chip, confirm, explain, notice, Screen, Grid, Tile, T, useColors } from '@/ui';
import { Chevron } from '@/ui/Chevron';
import { Meetups } from '@/ui/Meetups';
import { Feed } from '@/ui/Feed';
import { Loading, useLooking } from '@/ui/Loading';
import { Nobody } from '@/ui/Nobody';
import { onTourClose, setSubpage } from '@/lib/tour';
import { useView } from '@/lib/views';

const RED = '#ef4444';

const JOIN = '🥲 Trinkst du immer alleine?';


/** Your round as text, for any other app. The spot on the map stays out of it. */
async function shareStatus(c: Checkin, names: string[]) {
  const text = [
    t('🍻 Ich trinke gerade {drink}', { drink: t(c.drink) }),
    c.place ? `📍 ${c.place}` : '',
    names.length ? t('👥 mit {names}', { names: names.join(', ') }) : '',
    t('🕒 seit {time} Uhr', { time: clock(c.createdAt) }),
    process.env.EXPO_PUBLIC_WEB_URL ?? '',
  ].filter(Boolean).join('\n');
  if (!navigator.share) {
    await Clipboard.setStringAsync(text);
    return notice(t('Status kopiert.'));
  }
  // Closing the share sheet rejects, which is fine.
  await navigator.share({ text }).catch(() => {});
}

export default function Home() {
  const { width } = useWindowDimensions();
  const noEffects = useEffectsOff();
  const me = useSession()!;
  const [earned, setEarned] = useState<string[]>([]);
  const [loaded, reload] = useData<Checkin[] | undefined>(load, undefined);
  const checkins = useMemo(() => loaded ?? [], [loaded]);
  const looking = useLooking();
  const [friends] = useData<Friend[]>(loadFriends, []);
  // The check-in whose emoji menu is open.
  const [cheering, setCheering] = useState<string>();
  const [gone, reloadGone] = useData<{ userId: string; name: string; at: number; mine: boolean }[]>(loadGone, []);
  const [drink, setDrink] = useState('Bier');
  const [more, setMore] = useState(false);
  const colors = useColors();
  const maxWidth = useContentWidth();
  const wide = useWide();
  const [counted, setCounted] = useState(0);
  // Who is out, and the plans: two views of their own, as in the log, so that a phone screen is not crowded.
  const [view, setView] = useView<'now' | 'plans' | 'feed'>('now', 'now');
  useFocusEffect(
    useCallback(() => {
      setSubpage(view === 'now' ? '' : view);
      return () => setSubpage('');
    }, [view]),
  );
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
  // A device that has never found itself cannot use "Auto": the place chosen last stays chosen.
  const [kept, setKept] = useState<Place | null>(null);
  const [blind, setBlind] = useState(false);
  useEffect(() => {
    if (!more) return;
    lastPlace().then(setKept);
    lastPosition().then((seen) => (seen ? setBlind(false) : currentPosition().then(() => setBlind(false), () => setBlind(true))));
  }, [more]);
  useEffect(() => {
    getEarned().then((e) => setEarned(Object.keys(e ?? {})));
  }, [loaded]);
  // The tour opens this menu when it points at the arrow; its own buttons close it again.
  useEffect(() => onTourClose(() => setMore(false)), []);
  const choose = (name: string, position: Position) => {
    setPlaceName(name);
    setPicked(position);
    keepPlace({ name, position }).catch(console.warn);
    setPage(mapHtml([], { ...position, label: '' }, { pick: true, pin: true }));
  };
  const shownPlace = placeName ?? (blind && !picked && !page ? kept?.name : undefined);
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
  }, []);

  const act = async (p: Promise<void>) => {
    await p;
    await reload();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        <Screen>
      <Promille changed={counted} />
      <InstallHint />
      <RelayHint />
      {scolded.length > 0 && (
        <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 2, borderColor: RED, backgroundColor: `${RED}1f`, padding: 14 }}>
          <Text style={{ fontSize: 28 }}>👆</Text>
          <Text style={{ flex: 1, color: RED, fontSize: 16, fontWeight: '700' }}>{t('{names} tadelt dich: Trag dein Getränk ein!', { names: scolded.join(', ') })}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Verstanden')} hitSlop={12} onPress={() => { setScolded([]); api.dismissScolds().catch(console.warn); }}>
            <Text style={{ color: RED, fontSize: 20 }}>✕</Text>
          </Pressable>
        </View>
      )}
      {gone.length > 0 && (
        <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 2, borderColor: RED, backgroundColor: `${RED}1f`, padding: 14 }}>
          <Text style={{ fontSize: 28 }}>🫥</Text>
          <Text style={{ flex: 1, color: RED, fontSize: 16, fontWeight: '700' }}>{goneText(gone, me.id)}</Text>
          {gone.some((g) => g.mine) && (
            <Chip
              label={t('Zurücknehmen')}
              onPress={() =>
                confirm(t('Zurücknehmen?'), t('Deine Meldung über {names} verschwindet bei allen und zählt nicht mehr für die Abzeichen.', { names: gone.filter((g) => g.mine).map((g) => g.name).join(', ') }), t('Zurücknehmen'), () => act(api.ungone().then(reloadGone)))
              }
            />
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={t('Verstanden')} hitSlop={12} onPress={() => act(api.dismissGone().then(reloadGone))}>
            <Text style={{ color: RED, fontSize: 20 }}>✕</Text>
          </Pressable>
        </View>
      )}
      {/* Somebody waiting for your answer belongs at the top, not inside your own card. */}
      {checkins.filter((c) => c.userId === me.id).flatMap((c) => c.responses.filter((r) => r.kind === 'ask').map((r) => (
        <View key={`${c.id}-${r.userId}`} accessibilityRole="alert" style={{ gap: 10, borderRadius: 16, borderWidth: 2, borderColor: RED, backgroundColor: `${RED}1f`, padding: 14 }}>
          {/* Two texts side by side: the question moves to the next line as a whole, never word by word. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 4 }}>
            <Text style={{ color: RED, fontSize: 16, fontWeight: '700' }}>{t('🥲 {name} fragt:', { name: r.name })}</Text>
            <Text style={{ color: RED, fontSize: 16 }}>{t('Trinkst du immer alleine?')}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip wide label={t('🍺 Dein Bier wartet')} color="#15803d" onPress={() => act(api.decide(c.id, r.userId, true))} />
            <Chip wide label={t('🔒 Jap, Privatparty')} color="#dc2626" onPress={() => act(api.decide(c.id, r.userId, false))} />
          </View>
        </View>
      )))}
      {view === 'plans' && <Meetups />}
      {view === 'feed' && <Feed />}
      {view === 'now' && (
        <View testID="tour-feed">
          <Mood title={t('Gerade unterwegs')} busy={checkins.length > 0} onOpen={() => setMore(false)}>{!checkins.length && (looking || !loaded ? <Loading text={t('Schaue nach, wer unterwegs ist …')} /> : <Nobody />)}</Mood>
        </View>
      )}
      {view === 'now' && atOneSpot(checkins.filter((c, i, all) => all.findIndex((o) => o.userId === c.userId) === i)).map((group) => {
        const cards = group.map((c) => {
        const mine = c.userId === me.id;
        // What its wearer has reached: the finest level of the worn badge's series dresses it.
        const have = mine ? earned : friends.find((f) => f.id === c.userId)?.unlocked;
        const responses = withCompany(c, checkins);
        const answer = responses.find((r) => r.userId === me.id)?.kind;
        // Still yours from an earlier drink: nothing to take back on this one.
        const carried = answer === 'coming' && !c.responses.some((r) => r.userId === me.id);
        const phone = friends.find((f) => f.id === c.userId)?.phone;
        const there = responses.filter((r) => r.kind === 'coming' || r.kind === 'cheers');
        const shown = stillComing(there, c, checkins);
        // Whoever is coming or checked in at the same spot, by the name they chose: nicknames are only for you.
        const along = [...new Set([...there.filter((r) => r.kind === 'coming').map((r) => r.userId), ...group.map((o) => o.userId)])]
          .filter((id) => id !== c.userId)
          .map((id) => friends.find((f) => f.id === id))
          .flatMap((f) => (f ? [f.ownName ?? f.name] : []));
        const sent = answer === 'cheers' ? responses.find((r) => r.userId === me.id)?.emoji : undefined;
        const mug = sent ?? '🍺';
        const cheers = (emoji?: string) => {
          setCheering(undefined);
          return act(api.respond(c.id, answer === 'cheers' && sent === emoji ? null : 'cheers', emoji));
        };
        return (
          <Card key={c.id} effect={wornEffect(c.badges, have)}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Avatar data={c.avatar} big={c.avatarBig} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
                  {mine ? t('Du') : c.userName}
                  <Text style={{ color: colors.dim, fontSize: 14, fontWeight: '400' }}>{` (${clock(c.createdAt)})`}</Text>
                </Text>
                {!!wornLabel(c.badges) && <Text numberOfLines={1} accessibilityRole="button" onPress={() => { const story = wornStory(c.badges, have)!; explain(story.title, story.text); }} style={{ color: wornColor(c.badges, have) ?? colors.text, fontSize: 12, fontWeight: '700', textShadowColor: wornColor(c.badges, have), textShadowRadius: !noEffects && (wornEffect(c.badges, have)?.rarity ?? 0) >= 4 ? 8 : 0 }}>{wornLabel(c.badges)}</Text>}
                <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, marginTop: 4 }}>{`${drinkIcon(c.drink)} ${t(c.drink)}${c.place ? ` · ${c.place}` : ''}`}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={mine ? t('Zurücknehmen') : t('Ausblenden')}
                hitSlop={10}
                onPress={() =>
                  mine
                    ? confirm(t('Zurücknehmen?'), t('Der Check-in verschwindet auch aus dem Verlauf, und das Getränk wird nicht gezählt.'), t('Zurücknehmen'), async () => {
                        await act(api.retractCheckin(c.id));
                        await removeSipSince(Date.parse(c.createdAt));
                        setCounted((n) => n + 1);
                      })
                    : confirm(t('Ausblenden?'), t('Dieser Check-in verschwindet bei dir.'), t('Ausblenden'), () => act(api.report(c.id)))
                }>
                <Text style={{ color: colors.dim, fontSize: 18 }}>✕</Text>
              </Pressable>
            </View>
            {shown.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {shown.map((r) => (
                  <View key={r.userId} style={{ borderRadius: 999, backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: colors.text, fontSize: 13 }}>{`${r.kind === 'coming' ? '🏃' : r.emoji ?? '🍻'} ${r.name}`}</Text>
                  </View>
                ))}
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
                {mine && <Chip wide label={`📤 ${t('Status teilen')}`} onPress={() => shareStatus(c, along)} />}
                {!mine && (
                  <>
                    <Chip
                      wide
                      label={t(answer === 'coming' ? '✓ Du bist dabei' : answer === 'ask' ? '⏳ Angefragt' : answer === 'declined' ? '🔒 Jap, Privatparty' : JOIN)}
                      selected={answer === 'coming' || answer === 'ask'}
                      onPress={() => (answer === 'declined' || carried ? undefined : act(api.respond(c.id, answer === 'coming' || answer === 'ask' ? null : 'ask')))}
                    />
                    {/* Narrow phones keep just the mug when other buttons share the row. */}
                    <CheersChip
                      mug={mug}
                      label={t('Prost')}
                      compact={width < 460 && !!(phone || c.position)}
                      selected={answer === 'cheers'}
                      open={cheering === c.id}
                      onPress={() => (answer === 'cheers' ? act(api.respond(c.id, null)) : cheers())}
                      onMore={() => setCheering(cheering === c.id ? undefined : c.id)}
                    />
                    {phone && <Chip icon="💬" label="WhatsApp" onPress={() => Linking.openURL(whatsappUrl(phone))} />}
                  </>
                )}
                {c.position && <Chip icon="🗺️" label={t('Auf der Karte zeigen')} onPress={() => router.push({ pathname: '/map', params: { focus: c.id } })} />}
            </View>
            {cheering === c.id && <EmojiPicker store="cheersFavorites" initial={CHEERS} selected={(emoji) => sent === emoji} onPick={cheers} />}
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
        {/* The bar below reaches up over the list, so its round corners show the list and not a black gap. */}
        {wide && view === 'now' && <View style={{ height: 20 }} />}
        </Screen>
      </View>

      {view === 'now' && (
      <View style={{ backgroundColor: colors.card, padding: 10, gap: 8, width: '100%', maxWidth, alignSelf: 'center', maxHeight: '100%', borderRadius: wide ? 20 : 0, marginTop: wide ? -20 : 0, marginBottom: wide ? 16 : 0 }}>
        {/* As tall as its content; it only scrolls when even the whole screen is too small. */}
        {more && (
          <ScrollView style={{ flexShrink: 1, flexGrow: 0 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
            <DrinkPicker label={t('Getränk')} compact value={drink} onChange={setDrink} />
            <T dim>{t('Ort')}</T>
            <Grid>
              <Tile icon="📡" label={t('Auto')} dim={blind} selected={!blind && !picked && !page} onPress={() => {
                // Greyed out it only says why.
                if (blind) return notice(t('„Auto“ geht auf diesem Gerät nicht: Es konnte seinen Standort nie bestimmen, am PC ohne GPS ist das normal. Wähle einen Ort, er bleibt ausgewählt.'));
                setPage(undefined); setPicked(undefined); setPlaceName(undefined);
              }} />
              {home ? (
                <Tile icon="🏠" label={t('Zuhause')} selected={shownPlace === t('Zuhause')} onPress={() => choose(t('Zuhause'), home)} />
              ) : (
                <Tile icon="＋" label={t('Zuhause')} onPress={() => router.push({ pathname: '/settings/[section]', params: { section: 'spots' } })} />
              )}
              {saved.map((s) => (
                <Tile key={`${s.name}${s.position.lat}`} icon={s.icon} label={s.name} selected={shownPlace === s.name} onPress={() => choose(s.name, s.position)} />
              ))}
              <Tile icon="🗺️" label={t('Karte')} selected={(!!page && !placeName) || (blind && !picked && !page && !!kept && !kept.name)} onPress={() => openMap()} />
            </Grid>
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
        {/* One button in two halves: announce the usual, or open the arrow for something else. */}
        <View style={{ flexDirection: 'row', alignItems: 'stretch', borderRadius: 999, backgroundColor: colors.accent }}>
          <View testID="tour-checkin" style={{ flex: 1 }}>
            <Button
              title={`🍻 ${t(drink)} · ${t('Bescheid sagen')}`}
              onPress={async () => {
                playSound();
                // Always with the spot, or friends could not find you; without one nothing is sent.
                let position = picked;
                let place = placeName;
                // Never found itself: the place chosen last counts.
                const before = !position && !(await lastPosition()) ? await lastPlace() : null;
                if (!position) {
                  try {
                    position = await currentPosition();
                  } catch {
                    if (before) ({ position, name: place } = before);
                  }
                  if (!position) {
                    // No spot found: show the map to put the pin on.
                    await openMap();
                    notice(t('Standort nicht gefunden. Setze den Pin auf der Karte und sag dann noch einmal Bescheid.'));
                    return;
                  }
                }
                const hours = Number(await AsyncStorage.getItem('visibleHours')) || 2;
                await act(api.checkIn({ drink, place, position, hours }));
                await keepPlace({ name: place, position });
                celebrate(drinkIcon(drink));
                await addSip(drink);
                setCounted((n) => n + 1);
                await AsyncStorage.setItem('usualDrink', drink);
                setMore(false);
                setPage(undefined);
                setPicked(undefined);
                setPlaceName(undefined);
              }}
            />
          </View>
          <View style={{ width: 1, marginVertical: 10, backgroundColor: colors.onAccent, opacity: 0.35 }} />
          <Pressable
            accessibilityRole="button"
            testID="tour-more"
            accessibilityLabel={t('Mehr Getränke')}
            accessibilityState={{ expanded: more }}
            onPress={() => setMore(!more)}
            style={({ pressed }) => ({ width: 52, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <Chevron dir={more ? 'down' : 'up'} color={colors.onAccent} />
          </Pressable>
        </View>
      </View>
      )}

      {/* At the bottom, where a thumb reaches, and drawn like the bar of the log. */}
      {!wide && (
      <View testID="tour-nowtabs" accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.card, paddingTop: 6, paddingBottom: 4 }}>
        {([['now', '🍻', 'Gerade unterwegs'], ['plans', '📅', 'Verabredungen'], ['feed', '🖼️', 'Bilder']] as const).map(([v, icon, label]) => (
          <Pressable key={v} testID={`tour-tab-now-${v}`} accessibilityRole="tab" accessibilityState={{ selected: v === view }} onPress={() => setView(v)} style={{ flex: 1, alignItems: 'center', gap: 2, opacity: v === view ? 1 : 0.55 }}>
            <Text style={{ fontSize: 20 }}>{icon}</Text>
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: v === view ? '700' : '400' }}>{t(label)}</Text>
          </Pressable>
        ))}
      </View>
      )}
    </View>
  );
}

const load = () => api.activeCheckins();
const loadGone = () => api.gone();

/** One sentence for everybody who has left: "A, B und C haben den Zimmermann gemacht". */
function goneText(gone: { userId: string; name: string }[], me: string) {
  const mine = gone.some((g) => g.userId === me);
  if (gone.length === 1) return mine ? t('Du hast den Zimmermann gemacht') : t('{name} hat den Zimmermann gemacht', { name: gone[0].name });
  // You come first, as in "Du und Lena habt …".
  const names = gone.filter((g) => g.userId !== me).map((g) => g.name);
  if (mine) names.unshift(t('Du'));
  const last = names.pop()!;
  const list = t('{names} und {last}', { names: names.join(', '), last });
  return mine ? t('{names} habt den Zimmermann gemacht', { names: list }) : t('{names} haben den Zimmermann gemacht', { names: list });
}

/** One button in two halves: a tap sends the cheers, the arrow picks another emoji. */
function CheersChip({ mug, label, compact, selected, open, onPress, onMore }: { mug: string; label: string; compact: boolean; selected: boolean; open: boolean; onPress: () => unknown; onMore: () => unknown }) {
  const colors = useColors();
  const ink = selected ? colors.onAccent : colors.text;
  const half = (pressed: boolean) => ({ minHeight: 36, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 }) as const;
  const text = { color: ink, fontSize: 15, fontWeight: '600' } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 10, backgroundColor: selected ? colors.accent : colors.bg }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [half(pressed), { minWidth: 40, paddingHorizontal: 10 }]}>
        <Text style={text}>{compact ? mug : `${mug} ${label}`}</Text>
      </Pressable>
      <View style={{ width: 1, height: 20, backgroundColor: ink, opacity: 0.3 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('Emoji zum Prost wählen')} accessibilityState={{ expanded: open }} onPress={onMore} style={({ pressed }) => [half(pressed), { minWidth: 32 }]}>
        <Chevron dir={open ? 'down' : 'up'} color={ink} size={18} />
      </Pressable>
    </View>
  );
}
const CHEERS = ['🍺', '🍻', '🥂', '🍷', '🍹', '🥃', '🎉', '🔥', '❤️', '😂', '👍', '💪', '🤮', '😴', '🫡', '👀'];
const loadFriends = async () => {
  const friends = await api.friends();
  shareNotifyNames(friends, await getNotifyName()).catch(console.warn);
  return friends;
};
