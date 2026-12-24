// SPDX-License-Identifier: GPL-3.0-or-later
// What rings, and how.
import { t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/data';
import { NOTIFY_GROUPS, silenced, switchOff, type Friend, type NotifyWishes } from '@/data/types';
import { askForNotifications } from '@/lib/device';
import { getNotifyName, setNotifyName } from '@/lib/prefs';
import { canSetVolume, chooseSound, getVolume, hasSound, playSound, removeSound, setVolume } from '@/lib/sounds';
import { shareNotifyNames, webPushAllowed, webPushPossible } from '@/lib/webPush';
import { Button, Chip, Choices, Group, notice, T, Toggle, useColors } from '@/ui';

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
      <Wishes />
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

/**
 * What rings, for everybody or for one friend. The kinds are a short list; a tap opens one, with a switch for each
 * notification in it. Their apps hold back accordingly.
 */
function Wishes() {
  const colors = useColors();
  const [wishes, setWishes] = useState<NotifyWishes>({ noFree: false, everyMinutes: 0, oncePerPlace: false });
  const [friends, setFriends] = useState<Friend[]>([]);
  const [muted, setMuted] = useState<Record<string, string[]>>({});
  /** Whose switches are shown: a friend's id, or '' for everybody. */
  const [who, setWho] = useState('');
  const [open, setOpen] = useState('');
  useEffect(() => {
    api.notifyWishes().then(setWishes);
    api.friends().then((all) => setFriends(all.filter((f) => f.state === 'friend' && !f.id.startsWith('test'))));
    api.friendOff().then(setMuted);
  }, []);
  const change = async (part: Partial<NotifyWishes>) => {
    const next = { ...wishes, ...part };
    setWishes(next);
    await api.setNotifyWishes(next);
  };
  const off = who ? muted[who] : wishes.off;
  const setOff = async (next: string[]) => {
    if (!who) return change({ off: next });
    setMuted({ ...muted, [who]: next });
    await api.setFriendOff(who, next);
  };
  /** Off for everybody: then a friend's own switch changes nothing. */
  const offForAll = (kind: string) => !!who && silenced(wishes.off, kind);
  const rings = (kind: string) => !silenced(off, kind) && !offForAll(kind);
  return (
    <>
      <Group
        title={t('Was soll klingeln?')}
        info={[
          t('Was hier aus ist, siehst du trotzdem in der App, es klingelt nur nicht.'),
          t('Tippe auf eine Art mit Pfeil, um jede Benachrichtigung darin einzeln ein- oder auszuschalten.'),
          ...(friends.length ? [t('Oben wählst du, ob es für alle gilt oder nur für einen Freund. Was für alle aus ist, bleibt auch bei einzelnen Freunden aus. 🔕 heißt: Für diesen Freund ist etwas ausgeschaltet.')] : []),
        ]}>
        {friends.length > 0 && (
          <Choices value={who} options={[['', t('Alle Freunde')], ...friends.map((f) => [f.id, `${f.name}${muted[f.id]?.length ? ' 🔕' : ''}`] as const)]} onChange={setWho} />
        )}
        {NOTIFY_GROUPS.filter((g) => !who || !g.own).map((g) => {
          const on = g.kinds.filter(([kind]) => rings(kind)).length;
          const blocked = g.kinds.every(([kind]) => offForAll(kind));
          const more = g.kinds.length > 1;
          const shown = more && open === g.id;
          const toggle = (kind?: string) => {
            if (kind ? offForAll(kind) : blocked) return notice(t('Das ist für alle Freunde aus. Schalte es zuerst unter „Alle Freunde“ ein.'));
            return setOff(switchOff(off, g, kind ? !rings(kind) : !on, kind));
          };
          return (
            <View key={g.id} style={{ borderRadius: 12, borderWidth: 1, borderColor: shown ? colors.accent : `${colors.dim}40`, paddingHorizontal: 10, paddingVertical: 6, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Pressable
                  testID={`notify-${g.id}`}
                  disabled={!more}
                  accessibilityRole={more ? 'button' : undefined}
                  accessibilityState={more ? { expanded: shown } : undefined}
                  onPress={() => setOpen(shown ? '' : g.id)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
                  <T>{g.icon}</T>
                  <View style={{ flex: 1 }}>
                    <T>{t(g.name)}</T>
                    {more && on > 0 && on < g.kinds.length && <T dim>{t('{on} von {all} an', { on, all: g.kinds.length })}</T>}
                  </View>
                  {more && <T dim>{shown ? '▲' : '▼'}</T>}
                </Pressable>
                <Chip label={on ? t('An') : t('Aus')} selected={on > 0} dim={blocked} onPress={() => toggle()} />
              </View>
              {shown && g.kinds.map(([kind, name]) => (
                <View key={kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12 }}>
                  <View style={{ flex: 1 }}><T>{t(name)}</T></View>
                  <Chip testID={`notify-${g.id}-${kind}`} label={rings(kind) ? t('An') : t('Aus')} selected={rings(kind)} dim={offForAll(kind)} onPress={() => toggle(kind)} />
                </View>
              ))}
              {shown && !who && g.id === 'checkin' && rings('checkin') && (
                <View style={{ gap: 8, paddingLeft: 12 }}>
                  <T dim>{t('Wenn jemand etwas trinkt, klingelt es auch …')}</T>
                  <Toggle label={t('Bei Alkoholfreiem')} on={!wishes.noFree} onPress={() => change({ noFree: !wishes.noFree })} />
                  <Toggle label={t('Bei jedem Getränk am selben Ort')} on={!wishes.oncePerPlace} onPress={() => change({ oncePerPlace: !wishes.oncePerPlace })} />
                </View>
              )}
            </View>
          );
        })}
      </Group>
      <Group title={t('Pause dazwischen')} info={t('Damit ein Freund nicht ständig klingelt. Jede Art zählt für sich: Nach einem Check-in klingelt eine Einladung trotzdem.')}>
        <T dim>{t('Pro Freund und Art höchstens eine Benachrichtigung alle …')}</T>
        <Choices value={wishes.everyMinutes} options={[0, 15, 30, 60, 180].map((m) => [m, m === 0 ? t('immer') : m < 60 ? `${m} min` : `${m / 60} h`])} onChange={(everyMinutes) => change({ everyMinutes })} />
      </Group>
    </>
  );
}
