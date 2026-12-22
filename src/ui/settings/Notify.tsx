// SPDX-License-Identifier: GPL-3.0-or-later
// What rings, and how.
import { t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/data';
import { NOTIFY_GROUPS, type Friend, type NotifyWishes } from '@/data/types';
import { askForNotifications } from '@/lib/device';
import { getNotifyName, setNotifyName } from '@/lib/prefs';
import { canSetVolume, chooseSound, getVolume, hasSound, playSound, removeSound, setVolume } from '@/lib/sounds';
import { shareNotifyNames, webPushAllowed, webPushPossible } from '@/lib/webPush';
import { Button, Chip, Choices, Group, T, Toggle, useColors } from '@/ui';

function PushSettings() {
  return webPushPossible() ? <Notify /> : <Group title={t('Benachrichtigungen')} info={t('Damit dein Gerät klingelt, wenn Freunde etwas trinken oder dir antworten, musst du Benachrichtigungen einmal erlauben.')}><T dim>{/iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone
    ? t('Auf dem iPhone gibt es Benachrichtigungen nur in der App auf dem Home-Bildschirm (ab iOS 16.4): in Safari auf „Teilen“ → „Zum Home-Bildschirm“ tippen und DurstRadar von dort öffnen. Dort meldest du dich mit deinem Schlüssel neu an.')
    : t('Auf diesem Gerät sind keine Benachrichtigungen möglich.')}</T></Group>;
}

export function Notifications() {
  return (
    <>
      <PushSettings />
      <OwnSound />
    </>
  );
}

function Notify() {
  const [granted, setGranted] = useState(webPushAllowed);
  const [mode, setMode] = useState<'nickname' | 'username'>('nickname');
  useEffect(() => {
    getNotifyName().then(setMode);
  }, []);
  return (
    <>
      <Group title={t('Benachrichtigungen')} info={t('Damit dein Gerät klingelt, wenn Freunde etwas trinken oder dir antworten, musst du Benachrichtigungen einmal erlauben.')}>
        <T dim>{granted ? t('Erlaubt.') : t('Nicht erlaubt.')}</T>
        {!granted && (
          <Button
            title={t('Erlauben')}
            onPress={async () => {
              await askForNotifications();
              setGranted(true);
            }}
          />
        )}
      </Group>
      <Group title={t('Welcher Name steht in der Benachrichtigung?')} info={t('Gilt nur für Freunde, denen du einen Nickname gegeben hast.')}>
        <Choices
          value={mode}
          options={[['nickname', t('Nickname (von dir vergeben)')], ['username', t('Nutzername (den der Freund gewählt hat)')]]}
          onChange={async (value) => {
            setMode(value);
            await setNotifyName(value);
            await shareNotifyNames(await api.friends(), value);
          }}
        />
      </Group>
      <Wishes />
      <FriendWishes />
    </>
  );
}

/** A sound from this device for "Bescheid sagen". */
function OwnSound() {
  const [has, setHas] = useState(false);
  const [loudness, setLoudness] = useState(0.5);
  const colors = useColors();
  useEffect(() => {
    hasSound().then(setHas);
    getVolume().then(setLoudness);
  }, []);
  return (
    <Group title={t('Ton beim Bescheid sagen')} info={t('Eine Audiodatei von diesem Gerät, bis 1 MB. Sie bleibt auf diesem Gerät und wird nicht an Freunde geschickt.')}>
      <Button title={has ? t('Anderen Ton wählen') : t('Ton wählen')} secondary onPress={async () => setHas((await chooseSound(t('Die Datei ist zu groß. Nimm eine bis 1 MB.'), t('Das ist keine Audiodatei.'))) || has)} />
      {has && canSetVolume() && (
        <View style={{ gap: 4 }}>
          <T dim>{`${t('Lautstärke')}: ${Math.round(loudness * 100)} %`}</T>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(loudness * 100)}
            aria-label={t('Lautstärke')}
            onChange={(e) => {
              const value = Number(e.target.value) / 100;
              setLoudness(value);
              void setVolume(value);
            }}
            // Heard as soon as the finger lets go.
            onPointerUp={() => playSound()}
            style={{ width: '100%', accentColor: colors.accent }}
          />
        </View>
      )}
      {has && <Button title={t('▶ Anhören')} secondary onPress={() => playSound()} />}
      {has && <Button title={t('Ton entfernen')} secondary onPress={async () => (await removeSound(), setHas(false))} />}
    </Group>
  );
}

/** The same choices for one friend alone: what rings from them. */
function FriendWishes() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [off, setOff] = useState<Record<string, string[]>>({});
  useEffect(() => {
    api.friends().then((all) => setFriends(all.filter((f) => f.state === 'friend' && !f.id.startsWith('test'))));
    api.friendOff().then(setOff);
  }, []);
  if (friends.length === 0) return null;
  return (
    <Group title={t('Pro Freund')} info={t('Hier kannst du für einzelne Freunde Arten von Benachrichtigungen ausschalten. Es gilt zusätzlich zu den Einstellungen oben.')}>
      {friends.map((f) => (
        <View key={f.id} style={{ gap: 6 }}>
          <T>{f.name}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {NOTIFY_GROUPS.map((g) => {
              const muted = off[f.id]?.includes(g[0]);
              return (
                <Chip
                  key={g[0]}
                  label={`${muted ? '❌' : '✓'} ${g[1]} ${t(g[2])}`}
                  selected={!muted}
                  onPress={async () => {
                    const next = muted ? off[f.id].filter((o) => o !== g[0]) : [...(off[f.id] ?? []), g[0]];
                    setOff({ ...off, [f.id]: next });
                    await api.setFriendOff(f.id, next);
                  }}
                />
              );
            })}
          </View>
        </View>
      ))}
    </Group>
  );
}

/** Which of your friends' check-ins should ring. Their apps hold back accordingly. */
function Wishes() {
  const [wishes, setWishes] = useState<NotifyWishes>({ noFree: false, everyMinutes: 0, oncePerPlace: false, noMood: false });
  useEffect(() => {
    api.notifyWishes().then(setWishes);
  }, []);
  const change = async (part: Partial<NotifyWishes>) => {
    const next = { ...wishes, ...part };
    setWishes(next);
    await api.setNotifyWishes(next);
  };
  return (
    <Group title={t('Wann soll es klingeln?')} info={t('Gilt für alle Freunde. Was hier aus ist, siehst du trotzdem in der App, es klingelt nur nicht.')}>
      <Toggle label={t('Bei Alkoholfreiem')} on={!wishes.noFree} onPress={() => change({ noFree: !wishes.noFree })} />
      <Toggle label={t('Bei jedem Getränk am selben Ort')} on={!wishes.oncePerPlace} onPress={() => change({ oncePerPlace: !wishes.oncePerPlace })} />
      <Toggle label={t('Bei neuer Stimmung')} on={!wishes.noMood} onPress={() => change({ noMood: !wishes.noMood })} />
      <T dim>{t('Welche Arten klingeln?')}</T>
      <Choices
        value=""
        options={NOTIFY_GROUPS.map((g) => [g[0], `${wishes.off?.includes(g[0]) ? '❌' : '✓'} ${g[1]} ${t(g[2])}`] as const)}
        onChange={(id) => change({ off: wishes.off?.includes(id) ? wishes.off.filter((o) => o !== id) : [...(wishes.off ?? []), id] })}
      />
      <T dim>{t('Pro Freund und Art höchstens eine Benachrichtigung alle …')}</T>
      <Choices value={wishes.everyMinutes} options={[0, 15, 30, 60, 180].map((m) => [m, m === 0 ? t('immer') : m < 60 ? `${m} min` : `${m / 60} h`])} onChange={(everyMinutes) => change({ everyMinutes })} />
    </Group>
  );
}
