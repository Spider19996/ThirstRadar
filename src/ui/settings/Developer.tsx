// SPDX-License-Identifier: GPL-3.0-or-later
// Trying things out: test friends, notifications, location. And logs as a file, yours and what friends share.
import { t } from '@/lib/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api } from '@/data';
import { type LogEntry, type Position } from '@/data/types';
import { downloadJson } from '@/lib/backup';
import { colorSamples } from '@/lib/badges';
import { dateTime } from '@/lib/dates';
import { logFile } from '@/lib/logFile';
import { getSpots } from '@/lib/prefs';
import { PushNote } from '@/data/push';
import { addTestFriend, checkedIn, getTestFriends, removeTestFriend, setTestFriend, type TestFriend } from '@/data/testFriend';
import { setTestMode, useTestMode } from '@/lib/devMode';
import { isLogging, setLogging } from '@/lib/errorLog';
import { useSession } from '@/lib/session';
import { useData } from '@/lib/useData';
import { DEBUG_KEY } from '@/lib/oldBrowsers';
import { EmojiPicker } from '@/ui/EmojiPicker';
import { DrinkPicker } from '@/ui/DrinkPicker';
import { ringMyself, webPushPossible } from '@/lib/webPush';
import { Button, Card, Chip, Choices, confirm, Group, Input, notice, T, Toggle, useColors } from '@/ui';
import { MenuGroup } from '@/ui/Menu';
import { Address } from '@/ui/Spots';
import { RefineTest } from '@/ui/RefineTest';
import { testArrival } from '@/ui/SpotWatch';
import { meters, SPOT_RADIUS, spotKey, type Spot } from '@/lib/geo';

const flip = (since: number) => (since ? 0 : Date.now());

/** Rings this device a few seconds later, as the test friend. */
async function testRing(kind: PushNote['kind'], friend: TestFriend) {
  const rang = await ringMyself({ kind, from: friend.id, name: friend.name, drink: kind === 'mood' ? friend.mood || '🥳' : friend.drink, place: friend.place, at: Date.now() });
  if (!rang) notice(t('Für eine Test-Benachrichtigung erlaube erst Benachrichtigungen.'));
}

/** A tab with its own minus for removing: two buttons side by side in one box. */
function FriendTab({ name, selected, onPress, onRemove }: { name: string; selected: boolean; onPress: () => void; onRemove?: () => unknown }) {
  const c = useColors();
  const text = { color: selected ? c.onAccent : c.text, fontSize: 15, fontWeight: '600' as const };
  return (
    <View style={{ flexDirection: 'row', borderRadius: 10, backgroundColor: selected ? c.accent : c.bg }}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={{ minHeight: 36, justifyContent: 'center', paddingLeft: 10, paddingRight: onRemove ? 4 : 10 }}>
        <Text style={text}>{name}</Text>
      </Pressable>
      {onRemove && (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('Test-Freund entfernen')}: ${name}`} onPress={onRemove} style={{ minWidth: 32, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={[text, { fontSize: 20 }]}>−</Text>
        </Pressable>
      )}
    </View>
  );
}

export function TestFriendSettings() {
  const [friends, setFriends] = useState<TestFriend[]>([]);
  const [tab, setTab] = useState('test');
  const [part, setPart] = useState<'checkin' | 'reacts' | 'badge' | 'mood'>('checkin');
  const quiet = useTestMode();
  useEffect(() => {
    getTestFriends().then(setFriends);
  }, []);
  const friend = friends.find((f) => f.id === tab) ?? friends[0];
  if (!friend) return null;
  const change = async (c: Partial<TestFriend>) => setFriends(await setTestFriend(friend.id, c));
  // What would ring from a real friend rings from this one too.
  const ring = (kind: PushNote['kind']) => testRing(kind, friend);
  return (
    <>
      {!quiet && (
        <Card>
          <T dim>{t('Test-Freunde siehst du nur im Testmodus.')}</T>
          <Toggle label={t('Testmodus')} on={quiet} onPress={() => setTestMode(!quiet)} />
        </Card>
      )}
      <Group title={t('Test-Freund')} info={t('Den gibt es nur auf diesem Gerät. Stell ein, was er gerade tut, und probier es unter „Übersicht“ und „Freunde“ aus. Jede Aktion benachrichtigt dich nach 5 Sekunden, wie bei einem echten Freund.')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {friends.map((f, i) => (
            <FriendTab
              key={f.id}
              name={f.name || '…'}
              selected={f.id === friend.id}
              onPress={() => setTab(f.id)}
              // The first one stays.
              onRemove={i ? async () => { setFriends(await removeTestFriend(f.id)); if (f.id === friend.id) setTab(friends[0].id); } : undefined}
            />
          ))}
          <Chip
            label="＋"
            onPress={async () => {
              const next = await addTestFriend();
              setFriends(next);
              setTab(next[next.length - 1].id);
            }}
          />
        </View>
        <Input key={friend.id} value={friend.name} placeholder={t('Name')} onChangeText={(name) => change({ name })} />
      </Group>
      <Choices value={part} options={[['checkin', '🍻 ' + t('Check-in')], ['reacts', '💬 ' + t('Reaktionen')], ['badge', '🏅 ' + t('Abzeichen')], ['mood', '🙂 ' + t('Stimmung')]]} onChange={setPart} />
      {part === 'checkin' && (
        <Group title={t('Check-in')} info={[t('Was er trinkt und wo. Beim Einchecken klingelt es bei dir.'), `${t('Steht bei dir')}: ${t('Er steht dort, wo dein eigener Check-in ist, und erscheint unter „Übersicht“ mit dir als Gruppe. Checke dich also selbst auch ein.')}`]}>
          <Toggle label={t('Ist gerade eingecheckt')} on={checkedIn(friend)} onPress={async () => { const on = checkedIn(friend); await change({ since: flip(on ? friend.since : 0), answer: undefined }); if (!on) await ring('checkin'); }} />
          <DrinkPicker compact value={friend.drink} onChange={(drink) => change({ drink })} />
          <Input key={`place-${friend.id}`} value={friend.place} placeholder={t('Ort')} onChangeText={(place) => change({ place })} />
          <Toggle label={t('Steht bei dir')} on={!!friend.together} onPress={() => change({ together: !friend.together })} />
          {checkedIn(friend) && <Button title={t('↩ Nimmt den Check-in zurück')} secondary onPress={async () => { await change({ since: 0 }); await ring('retract'); }} />}
        </Group>
      )}
      {part === 'reacts' && (
        <Group title={t('Reaktionen')} info={t('Wie er auf deinen Check-in und deine Fragen reagiert.')}>
          <T dim>{t('Auf deinen Check-in')}</T>
          <Choices
            value={friend.reacts ?? ''}
            options={[['', t('Nichts')], ['coming', t('🏃 Ist dabei')], ['cheers', t('🍻 Prostet dir zu')]]}
            onChange={async (reacts) => {
              await change({ reacts: reacts || undefined, asks: false });
              if (reacts) await ring(reacts);
            }}
          />
          <T dim>{t('Wenn du fragst, ob du mitkommen darfst')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['open', 'yes', 'no'] as const).map((says) => (
              <Chip key={says} wide label={t(says === 'open' ? 'Offen' : says === 'yes' ? '🍺 Dein Bier wartet' : '🔒 Jap, Privatparty')} selected={friend.says === says} onPress={() => change({ says })} />
            ))}
          </View>
          <Toggle label={t('Will bei dir mittrinken')} on={friend.asks} onPress={async () => { await change({ asks: !friend.asks, decided: undefined }); if (!friend.asks) await ring('ask'); }} />
          <Toggle label={t('Tadelt dich')} on={friend.scolds} onPress={async () => { await change({ scolds: !friend.scolds }); if (!friend.scolds) await ring('scold'); }} />
        </Group>
      )}
      {part === 'badge' && (
        <Group title={t('Abzeichen')} info={t('Was er am Namen trägt. Mit erfundenem Alter und erfundenen Punkten probierst du das Veredeln aus, deine eigenen Punkte bleiben unberührt.')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label={t('Nichts')} selected={!friend.badge} onPress={() => change({ badge: undefined, refine: undefined })} />
            {colorSamples().map((b) => (
              <Chip key={b.icon} label={`${b.icon} ${b.title}`} color={b.color} selected={friend.badge === b.icon} onPress={() => change({ badge: b.icon, refine: undefined })} />
            ))}
          </View>
          {!!friend.badge && <RefineTest name={friend.nickname || friend.name} icon={friend.badge} trial={friend.refine} onChange={(refine) => change({ refine })} />}
        </Group>
      )}
      {part === 'mood' && (
        <Group title={t('Stimmung')} info={t('Das Emoji an seinem Namen. Ein neues klingelt bei dir.')}>
          {!!friend.mood && <Chip label={`${friend.mood} ❌`} selected onPress={() => change({ mood: '' })} />}
          {/* The same menu as for your own mood. */}
          <EmojiPicker store="moodFavorites" selected={(emoji) => friend.mood === emoji} onPick={async (emoji) => {
            const mood = friend.mood === emoji ? '' : emoji;
            await change({ mood });
            if (mood) await testRing('mood', { ...friend, mood });
          }} />
        </Group>
      )}
    </>
  );
}

export function Developer() {
  const quiet = useTestMode();
  const set = setTestMode;
  const debugView = !!localStorage.getItem(DEBUG_KEY);
  return (
    <>
      <Group title={t('Testmodus')} info={t('Im Testmodus sehen deine Freunde nichts von dem, was du auf diesem Gerät tust: keine Check-ins, keine Einträge, keine Stimmung, keine Benachrichtigungen.')}>
        <Toggle label={t('Vor Freunden verbergen')} on={quiet} onPress={() => set(!quiet)} />
      </Group>
      <MenuGroup
        heading="Ausprobieren"
        entries={[
          ['testfriend', '🧑‍🤝‍🧑', 'Test-Freunde', 'Check-ins, Reaktionen, Abzeichen und Veredeln'],
          ['testnotify', '🔔', 'Benachrichtigung testen', 'Direkt oder über den Push-Server'],
          ['testlocation', '📡', 'Standort testen', 'Position, Entfernung und Ankunft'],
        ]}
      />
      <MenuGroup heading="Verbindung" entries={[['relays', '🛰️', 'Relays', 'Erreichbarkeit, Tempo und Kopien'], ['pictures', '🖼️', 'Bildserver', 'Wo die großen Bilder liegen']]} />
      <MenuGroup entries={[['errors', '🐞', 'Fehlersuche', isLogging() ? 'Zeichnet gerade auf' : 'Protokoll über Tage und Anzeige auf dem Bildschirm'], ['logs', '📤', 'Verläufe exportieren', 'Deinen und die geteilten deiner Freunde als Datei speichern']]} />
      <Button
        title={t('Entwickler-Menü deaktivieren')}
        secondary
        onPress={() =>
          confirm(t('Entwickler-Menü deaktivieren?'), t('Der Testmodus wird dabei ausgeschaltet. Das Menü kommt wieder, wenn du sieben Mal auf den Text unten im Profil tippst.'), t('Deaktivieren'), async () => {
            // Nothing hidden may stay switched on.
            await set(false);
            setLogging(false);
            await AsyncStorage.removeItem('devMode');
            if (debugView) {
              localStorage.removeItem(DEBUG_KEY);
              location.reload();
            }
            router.back();
          })
        }
      />
    </>
  );
}

const loadLogs = async () => {
  const [own, friends] = await Promise.all([api.history(), api.friends()]);
  const shared = friends.filter((f) => f.state === 'friend').map(async ({ id, name }) => ({ id, name, entries: await api.friendHistory(id) }));
  return { friends, logs: [{ id: '', name: '', entries: [...own].sort((a, b) => b.at - a.at) }, ...(await Promise.all(shared))] };
};

/** Saves your own log and what friends share. Nothing is asked of their devices: their page shows these entries anyway. */
export function Logs() {
  const me = useSession()!;
  const [{ friends, logs }] = useData<Awaited<ReturnType<typeof loadLogs>>>(loadLogs, { friends: [], logs: [] });
  const save = (name: string, entries: LogEntry[]) =>
    downloadJson(`durstradar-verlauf-${name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${new Date().toISOString().slice(0, 10)}`, logFile(name, entries, friends));
  return (
    <Group title={t('Verläufe exportieren')} info={[t('Speichert Verläufe als Datei, mit Getränk, Zeit und Ort. Deiner ist vollständig und nennt auch, wer dabei war. Von deinen Freunden sind es die letzten 50 Einträge, die sie mit dir teilen. Wer das Teilen abgeschaltet hat, erscheint ohne Einträge.'), t('In der Datei steht, wann und wo jemand war. Gib sie nur weiter, wenn die Person einverstanden ist.')]}>
      {logs.map(({ id, name, entries }) => (
        <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <T>{id ? name : t('Du')}</T>
            <T dim>{entries.length ? t('Einträge: {n} · zuletzt {when}', { n: entries.length, when: dateTime(entries[0].at) }) : id ? t('Nichts zu sehen: noch keine Einträge, oder das Teilen ist abgeschaltet.') : t('Noch keine Einträge.')}</T>
          </View>
          {entries.length > 0 && <Chip label={t('⬇️ Exportieren')} onPress={() => save(id ? name : me.name, entries)} />}
        </View>
      ))}
    </Group>
  );
}

/** Rings this device, without and with the push server, to see which part fails. */
export function NotificationTest() {
  const ring = async (viaServer: boolean) => {
    const rang = await ringMyself({ kind: 'checkin', from: 'test', name: 'Max Muster', drink: 'Bier', at: Date.now() }, viaServer);
    notice(rang ? t('Abgeschickt. In etwa 5 Sekunden sollte die Benachrichtigung ankommen.') : t('Für eine Test-Benachrichtigung erlaube erst Benachrichtigungen.'));
  };
  return (
    <Group title={t('Benachrichtigung testen')} info={t('„Direkt“ braucht keinen Server: Kommt nichts, blockiert dein Browser oder System die Meldungen. „Über den Push-Server“ nimmt den Weg wie bei Freunden.')}>
      <T dim>{t('Benachrichtigungen: {state} · Push: {push}', {
        state: !('Notification' in window) ? '–' : Notification.permission === 'granted' ? t('erlaubt') : Notification.permission === 'denied' ? t('blockiert') : t('noch nicht gefragt'),
        push: webPushPossible() ? '✓' : '❌',
      })}</T>
      <Button title={t('🔔 Direkt')} onPress={() => ring(false)} />
      <Button title={t('☁️ Über den Push-Server')} secondary onPress={() => ring(true)} />
    </Group>
  );
}

/** What the app sees of where you are, and the question it asks on arriving at one of your places. */
export function LocationTest() {
  const [spots, setSpots] = useState<Spot[]>([]);
  const [here, setHere] = useState<Position & { accuracy: number }>();
  useEffect(() => {
    getSpots().then(setSpots);
  }, []);
  const locate = () =>
    new Promise<void>((done, fail) =>
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          setHere({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
          done();
        },
        // Some browsers send no text along; the code says which of the three it was.
        (error) => fail(new Error(t('Standort nicht gefunden: {reason}', {
          reason: error.code === 1 ? t('Die Freigabe fehlt.') : error.code === 3 ? t('Die Suche hat zu lange gedauert.') : t('Dein Browser kann die Position nicht ermitteln. Am PC ohne GPS braucht er dafür einen Ortungsdienst.'),
        }))),
        { enableHighAccuracy: true, timeout: 20_000 },
      ),
    );
  return (
    <Group title={t('Standort testen')} info={t('Zeigt, wo dich die App gerade sieht und wie weit deine Orte entfernt sind. „Ankunft testen“ öffnet die Frage wie beim Ankommen, ohne etwas zu senden.')}>
      <Button title={t('📡 Standort abfragen')} onPress={locate} />
      {here && (
        <>
          <T>{`${here.lat.toFixed(5)}, ${here.lng.toFixed(5)} · ± ${Math.round(here.accuracy)} m`}</T>
          <Address at={here} />
          {here.accuracy > 200 && <T dim>{t('Zu ungenau: Bei mehr als 200 m meldet die App keine Ankunft.')}</T>}
        </>
      )}
      {spots.length === 0 && <T dim>{t('Noch keine Orte gespeichert.')}</T>}
      {spots.map((s) => (
        <View key={spotKey(s)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <T>{`${s.icon ?? '📍'} ${s.name}`}</T>
            {here && <T dim>{t(meters(s, here) <= SPOT_RADIUS ? '{n} m entfernt · du bist dort' : '{n} m entfernt', { n: Math.round(meters(s, here)) })}</T>}
          </View>
          <Chip label={t('Ankunft testen')} onPress={() => testArrival(s)} />
        </View>
      ))}
    </Group>
  );
}
