// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { api } from '@/data';
import type { Friend } from '@/data/types';
import { wornColor, wornEffect, wornLabel, wornStory } from '@/lib/badges';
import { useEffectsOff } from '@/lib/effects';
import { getNotifyName } from '@/lib/prefs';
import { shareNotifyNames } from '@/lib/webPush';
import { setSubpage } from '@/lib/tour';
import { useView } from '@/lib/views';
import { useContentWidth, useWide } from '@/ui/layout';
import { useData } from '@/lib/useData';
import { canPickContact, pickContactNumber, whatsappUrl } from '@/lib/whatsapp';
import { Button, Card, Chip, confirm, explain, Input, notice, Plus, Screen, T, useColors } from '@/ui';
import { Avatar } from '@/ui/Avatar';
import { Invite } from '@/ui/Invite';

export default function Friends() {
  // Undefined until read, so that an empty list is not mistaken for one that is still coming.
  const [loaded, reload] = useData<Friend[] | undefined>(load, undefined);
  const friends = loaded ?? [];
  const [number, setNumber] = useState<{ id: string; phone: string }>();
  const [menu, setMenu] = useState<Friend>();
  const colors = useColors();
  const noEffects = useEffectsOff();
  // Friends, and adding one: two views of their own, as in the log.
  const [view, setView] = useView<'list' | 'add'>('friends', 'list');
  const wide = useWide();
  const contentWidth = useContentWidth();
  useFocusEffect(
    useCallback(() => {
      setSubpage(view === 'add' ? 'add' : '');
      return () => setSubpage('');
    }, [view]),
  );
  const [editing, setEditing] = useState<{ id: string; nickname: string }>();
  const act = async (p: Promise<void>) => {
    await p;
    await reload();
  };

  if (!loaded) return <Screen><T dim>{t('Lädt …')}</T></Screen>;

  // At the bottom, where a thumb reaches, and drawn like the bar of the log.
  const tabs = wide ? null : (
    <View testID="tour-friend-tabs" accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.card, paddingTop: 6, paddingBottom: 4 }}>
      {([['list', '👥', 'Freunde'], ['add', '＋', 'Freund hinzufügen']] as const).map(([v, icon, label]) => (
        <Pressable key={v} testID={`tour-tab-friends-${v}`} accessibilityRole="tab" accessibilityState={{ selected: v === view }} onPress={() => setView(v)} style={{ flex: 1, alignItems: 'center', gap: 2, opacity: v === view ? 1 : 0.55 }}>
          {icon === '＋' ? <View style={{ height: 27, justifyContent: 'center' }}><Plus color={colors.text} /></View> : <Text style={{ fontSize: 20 }}>{icon}</Text>}
          <Text style={{ color: colors.text, fontSize: 11, fontWeight: v === view ? '700' : '400' }}>{t(label)}</Text>
        </Pressable>
      ))}
    </View>
  );

  if (view === 'add')
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flex: 1 }}>
          <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ flexGrow: 1, padding: 16, gap: 12, width: '100%', maxWidth: contentWidth, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
            <Invite fill onSent={() => { reload(); setView('list'); }} />
          </ScrollView>
        </View>
        {tabs}
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <View style={{ flex: 1 }}>
    <Screen>
      <View testID="tour-friendlist">
        <T big>{t('Freundesliste ({n})', { n: friends.filter((f) => f.state === 'friend').length })}</T>
      </View>
      {friends.length === 0 && <T dim>{t('Noch niemand da. Scanne unter „Freund hinzufügen“ einen Code oder teile deinen.')}</T>}

      {sorted(friends).map((f) => (
        <Card key={f.id} effect={wornEffect(f.badges, f.unlocked)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar data={f.avatar} big={f.avatarBig} />
            <View style={{ flex: 1 }}>
              {/* A nickname keeps their own name beside it. */}
              <Text numberOfLines={2} style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{f.name}
                {!!f.ownName && <Text style={{ fontWeight: '300', color: colors.dim }}>{` (${f.ownName})`}</Text>}
              </Text>
              {!!wornLabel(f.badges) && <Text numberOfLines={1} accessibilityRole="button" onPress={() => { const story = wornStory(f.badges, f.unlocked)!; explain(story.title, story.text); }} style={{ color: wornColor(f.badges, f.unlocked) ?? colors.text, fontSize: 13, fontWeight: '700', textShadowColor: wornColor(f.badges, f.unlocked), textShadowRadius: !noEffects && (wornEffect(f.badges, f.unlocked)?.rarity ?? 0) >= 4 ? 8 : 0 }}>{wornLabel(f.badges)}</Text>}
              {!!details(f, friends) && <Text numberOfLines={2} style={{ color: colors.dim, fontSize: 13 }}>{details(f, friends)}</Text>}
            </View>
          </View>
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
              {canPickContact() && (
                <Button
                  title={t('📇 Aus Kontakten wählen')}
                  secondary
                  onPress={async () => {
                    const phone = await pickContactNumber();
                    if (phone) setNumber({ id: f.id, phone });
                  }}
                />
              )}
              <T dim>{t('Nur deine eigenen Geräte bekommen sie. Leer speichern entfernt die Nummer.')}</T>
              <Button
                title={t('Nummer speichern')}
                onPress={async () => {
                  await act(api.setPhone(f.id, number.phone));
                  setNumber(undefined);
                }}
              />
            </>
          )}
          {f.state === 'incoming' && <Button title={t('Annehmen')} onPress={() => act(api.acceptFriend(f.id))} />}
          {(editing?.id === f.id || number?.id === f.id) && (
            <Button title={t('Abbrechen')} secondary onPress={() => { setEditing(undefined); setNumber(undefined); }} />
          )}
          {/* Below the text: on phones the buttons would cover it. */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {f.state === 'friend' && f.phone && <Chip wide label="💬 WhatsApp" onPress={() => Linking.openURL(whatsappUrl(f.phone!))} />}
            {f.state === 'friend' && (
              <Chip wide testID="tour-scold" label={`👆 ${t('Tadeln')}`} onPress={() => confirm(t('{name} tadeln?', { name: f.name }), t('{name} bekommt eine Nachricht, dass du auf ein Getränk wartest.', { name: f.name }), t('Tadeln'), async () => { await api.scold(f.id); notice(t('{name} wurde getadelt.', { name: f.name })); })} />
            )}
            <Chip icon="⋯" label={t('Mehr')} onPress={() => setMenu(f)} />
          </View>
        </Card>
      ))}
      {menu && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setMenu(undefined)}>
          <Pressable onPress={() => setMenu(undefined)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
            <Pressable style={{ backgroundColor: colors.card, borderRadius: 24, padding: 22, gap: 10, width: '100%', maxWidth: 360 }}>
              <T big>{menu.name}</T>
              {menu.state === 'friend' && (
                <>
                  <Button title={t('📖 Verlauf')} secondary onPress={() => { setMenu(undefined); router.push({ pathname: '/friend/[id]', params: { id: menu.id } }); }} />
                  <Button
                    title={menu.phone ? `💬 ${t('Nummer ändern')}` : t('💬 WhatsApp einrichten')}
                    secondary
                    onPress={() => { setMenu(undefined); setEditing(undefined); setNumber({ id: menu.id, phone: menu.phone ? `+${menu.phone}` : '' }); }}
                  />
                </>
              )}
              {menu.state === 'friend' && (
                <Button
                  title={t('🫥 Zimmermann gemacht')}
                  secondary
                  onPress={() => {
                    const { id, name } = menu;
                    setMenu(undefined);
                    confirm(t('{name} auszeichnen?', { name }), t('{name} ist abgehauen, ohne was zu sagen? Alle deine Freunde sehen das, und es zählt für die Zimmermann-Abzeichen.', { name }), t('Auszeichnen'), async () => { await api.zimmermann(id); notice(t('{name} wurde ausgezeichnet.', { name })); });
                  }}
                />
              )}
              <Button
                title={`✏️ ${t('Umbenennen')}`}
                secondary
                onPress={() => { setMenu(undefined); setNumber(undefined); setEditing({ id: menu.id, nickname: menu.ownName === undefined ? '' : menu.name }); }}
              />
              <Button
                title={`🗑️ ${t('Entfernen')}`}
                secondary
                onPress={() => {
                  setMenu(undefined);
                  confirm(t('{name} entfernen?', { name: menu.name }), t('Ihr seht eure Check-ins dann nicht mehr.'), t('Entfernen'), () => act(api.removeFriend(menu.id)));
                }}
              />
              <Button title={`✖️ ${t('Abbrechen')}`} onPress={() => setMenu(undefined)} />
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </Screen>
    </View>
    {tabs}
    </View>
  );
}

const load = async () => {
  const friends = await api.friends();
  shareNotifyNames(friends, await getNotifyName()).catch(console.warn);
  return friends;
};

/** The line under a name: the state of a request, the badge, and what tells people apart. */
const details = (f: Friend, all: Friend[]) =>
  [
    f.state === 'incoming' ? t('Möchte dein Freund sein') : f.state === 'outgoing' ? t('Anfrage gesendet') : '',
    // Names are free to choose; the end of the key tells namesakes apart.
    all.some((o) => o.id !== f.id && o.name === f.name) ? t('Kennung {id}', { id: f.id.slice(-6) }) : '',
  ].filter(Boolean).join(' · ');

// Open requests first, then friends by name.
const ORDER = { incoming: 0, friend: 1, outgoing: 2 };
const sorted = (list: Friend[]) => [...list].sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name));
