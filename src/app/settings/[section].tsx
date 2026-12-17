// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { addAccount, api, listAccounts, switchAccount } from '@/data';
import type { NotifyWishes, Position } from '@/data/types';
import { askForNotifications, currentPosition } from '@/lib/device';
import { mapHtml } from '@/lib/mapHtml';
import { BASE_DRINKS } from '@/lib/drinks';
import { getBody, getDrinks, getNotifyName, setAbv, setNotifyName, getHome, setBody, setHome as storeHome } from '@/lib/prefs';
import { validBody, type Body } from '@/lib/promille';
import type { PushNote } from '@/data/push';
import { getTestFriend, setTestFriend, type TestFriend } from '@/data/testFriend';
import { setTestMode, useTestMode } from '@/lib/devMode';
import { DrinkPicker } from '@/ui/DrinkPicker';
import { setAvatarsHidden, useAvatarsHidden } from '@/lib/avatars';
import { pickAvatar } from '@/lib/pickAvatar';
import { chooseLang, useLangChoice } from '@/lib/language';
import { ringMyself, shareNotifyNames, webPushAllowed, webPushPossible } from '@/lib/webPush';
import { chooseTheme, useThemeChoice } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { Card, Button, Chip, confirm, Input, notice, Row, Screen, T, useColors, Info } from '@/ui';
import { downloadKey } from '@/lib/passwords';
import { LinkDevice } from '@/ui/Devices';
import { Spots } from '@/ui/Spots';
import { Avatar } from '@/ui/Avatar';
import { Map } from '@/ui/Map';

const SECTIONS = { spots: SpotsAndHome, profile: Me, look: Look, body: BodyData, drinks: DrinkStrength, privacy: Privacy, notify: Notifications, dev: Developer, account: Account };
const TITLES: Record<string, string> = { spots: 'Meine Orte', profile: 'Name und Bild', look: 'Darstellung', body: 'Körperdaten', drinks: 'Getränke und Umdrehungen', privacy: 'Privatsphäre', notify: 'Benachrichtigungen', dev: 'Entwickler', account: 'Konto und Sicherung' };

export default function Settings() {
  const { section } = useLocalSearchParams<{ section: keyof typeof SECTIONS }>();
  const Section = SECTIONS[section] ?? Me;
  return (
    <Screen>
      <Stack.Screen options={{ title: t(TITLES[section] ?? TITLES.profile) }} />
      <Section />
    </Screen>
  );
}

function Me() {
  const me = useSession()!;
  const [name, setName] = useState(me.name);
  return (
    <>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Avatar data={me.avatar} size={96} />
        <Row>
          <Button
            title={t('Profilbild wählen')}
            secondary
            onPress={async () => {
              const picture = await pickAvatar();
              if (picture) await api.setAvatar(picture);
            }}
          />
          {me.avatar && <Button title={t('Entfernen')} secondary onPress={() => api.setAvatar(null)} />}
        </Row>
      </View>
      <Input placeholder={t('Dein Name')} value={name} onChangeText={setName} maxLength={40} />
      <Button
        title={t('Name speichern')}
        onPress={() => {
          if (!name.trim()) throw new Error(t('Bitte einen Namen eingeben.'));
          return api.saveProfile(name);
        }}
      />
    </>
  );
}

/** Kept on this device only; used for the home badges. */
/** Home is one of your places, only with its own name and a use for the badges. */
function SpotsAndHome() {
  return (
    <>
      <Home />
      <Spots />
    </>
  );
}

function Home() {
  const [home, setHome] = useState<Position | null>(null);
  const [page, setPage] = useState<string>();
  const save = async (p: Position | null) => {
    await storeHome(p);
    await api.syncSettings();
    setHome(p);
    setPage(undefined);
  };
  useEffect(() => {
    getHome().then(setHome);
  }, []);
  return (
    <>
      <Info title={t('Zuhause')}>
        <T dim>{home ? t('Gespeichert. Nur deine eigenen Geräte bekommen es.') : t('Noch nicht festgelegt. Nötig für die Zuhause-Abzeichen.')}</T>
      </Info>
      <Button title={t('🏠 Hier ist mein Zuhause')} secondary onPress={async () => save(await currentPosition())} />
      <Button
        title={page ? t('Karte schließen') : t('Auf der Karte wählen')}
        secondary
        onPress={() => setPage(page ? undefined : mapHtml([], home ? { ...home, label: '' } : undefined, { pick: true }))}
      />
      {page && (
        <View style={{ height: 300, borderRadius: 16, overflow: 'hidden' }}>
          <Map html={page} onPick={(p) => confirm(t('Zuhause'), t('Diese Stelle als Zuhause speichern?'), t('Speichern'), () => save(p))} />
        </View>
      )}
      {home && <Button title={t('Zuhause vergessen')} secondary onPress={() => save(null)} />}
    </>
  );
}

function Notifications() {
  return webPushPossible() ? <Notify /> : <T dim>{t('Auf diesem Gerät sind keine Benachrichtigungen möglich.')}</T>;
}

function Notify() {
  const [granted, setGranted] = useState(webPushAllowed);
  const [mode, setMode] = useState<'nickname' | 'username'>('nickname');
  useEffect(() => {
    getNotifyName().then(setMode);
  }, []);
  if (!webPushPossible()) return null;
  return (
    <>
      <T big>{t('Benachrichtigungen')}</T>
      <T dim>{granted ? t('Erlaubt.') : t('Nicht erlaubt.')}</T>
      <T dim>{t('Welcher Name steht in der Benachrichtigung?')}</T>
      <Row>
        {([['nickname', 'Nickname (von dir vergeben)'], ['username', 'Nutzername (den der Freund gewählt hat)']] as const).map(([value, title]) => (
          <Button
            key={value}
            title={t(title)}
            secondary
            selected={mode === value}
            onPress={async () => {
              setMode(value);
              await setNotifyName(value);
              await shareNotifyNames(await api.friends(), value);
            }}
          />
        ))}
      </Row>
      <Wishes />
      {!granted && (
        <Button
          title={t('Erlauben')}
          secondary
          onPress={async () => {
            await askForNotifications();
            setGranted(true);
          }}
        />
      )}
    </>
  );
}

function Look() {
  const theme = useThemeChoice();
  const hidden = useAvatarsHidden();
  return (
    <>
      <T big>{t('Modus')}</T>
      <Row>
        {([['', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel'], ['oled', 'OLED']] as const).map(([value, title]) => (
          <Button key={value} title={t(title)} secondary selected={theme === value} onPress={() => chooseTheme(value)} />
        ))}
      </Row>
      <Language />
      <T big>{t('Profilbilder')}</T>
      <Button title={hidden ? t('Werden ausgeblendet') : t('Werden angezeigt')} secondary onPress={() => setAvatarsHidden(!hidden)} />
    </>
  );
}

function Language() {
  const choice = useLangChoice();
  return (
    <>
      <T big>{t('Sprache')}</T>
      <Row>
        {([['', 'Automatisch'], ['de', 'Deutsch'], ['en', 'English']] as const).map(([value, title]) => (
          <Button key={value} title={t(title)} secondary selected={choice === value} onPress={() => chooseLang(value)} />
        ))}
      </Row>
    </>
  );
}

/** One question with its answers in plain sight: how long something stays. */
function Duration({ setting, fallback, title, text, choices }: { setting: string; fallback: number; title: string; text: string; choices: number[] }) {
  const [hours, setHours] = useState(fallback);
  useEffect(() => {
    AsyncStorage.getItem(setting).then((h) => h && setHours(Number(h)));
  }, [setting]);
  return (
    <Card>
      <T>{title}</T>
      <T dim>{text}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {choices.map((h) => (
          <Chip
            key={h}
            wide
            label={t('{n} Std.', { n: h })}
            selected={h === hours}
            onPress={async () => {
              setHours(h);
              await AsyncStorage.setItem(setting, String(h));
            }}
          />
        ))}
      </View>
    </Card>
  );
}

function Privacy() {
  const me = useSession()!;
  return (
    <>
      <Duration setting="visibleHours" fallback={2} choices={[1, 2, 4, 8]} title={t('🍻 Wie lange sehen Freunde deinen Check-in?')} text={t('Danach verschwindet er bei ihnen von selbst.')} />
      <Duration setting="moodHours" fallback={4} choices={[2, 4, 8, 24]} title={t('🙂 Wie lange bleibt deine Stimmung stehen?')} text={t('Danach wird sie von selbst entfernt.')} />
      <Card>
        <T>{t('📖 Dürfen Freunde deinen Verlauf sehen?')}</T>
        <T dim>{t('Freunde sehen deine letzten 50 Einträge mit Getränk, Zeit und Ort. Schaltest du das ab, wird die Liste auch bei ihnen geleert.')}</T>
        <Button title={me.shareHistory ? t('✓ Freunde sehen meinen Verlauf') : t('Verlauf ist privat')} secondary selected={me.shareHistory} onPress={() => api.setShareHistory(!me.shareHistory)} />
      </Card>
    </>
  );
}

function Account() {
  const me = useSession()!;
  const [backup, setBackup] = useState<string | null>(null);
  useEffect(() => {
    api.backupKey().then(setBackup);
  }, [me.id]);
  return (
    <>
      <Info title={t('Konto sichern')}>
        <T dim>{t('Nur mit diesem Schlüssel kommst du wieder in dein Konto. Wer ihn hat, ist du. Niemand kann ihn zurücksetzen.')}</T>
      </Info>
      {backup && (
        <>
          <Button title={t('⬇️ Schlüsseldatei herunterladen')} onPress={() => downloadKey(me.name, backup)} />
          <Button
            title={t('📋 Schlüssel kopieren')}
            secondary
            onPress={async () => {
              await Clipboard.setStringAsync(backup);
              notice(t('Kopiert. Füge ihn in deinem Passwortmanager als neues Passwort ein.'));
            }}
          />
        </>
      )}
      <LinkDevice />
      <Accounts />
      <Info title={t('Einladungscode')}>
        <T dim>{t('Normalerweise gilt ein Code für eine Anfrage, danach entsteht ein neuer.')}</T>
      </Info>
      <Button
        title={me.keepCode ? t('Code bleibt gleich') : t('✓ Nach jeder Anfrage neuer Code')}
        secondary
        selected={!me.keepCode}
        onPress={() => api.setKeepCode(!me.keepCode)}
      />
      <Button title={t('Abmelden')} secondary onPress={() => confirm(t('Abmelden?'), t('Ohne gesicherten Schlüssel ist dein Konto danach weg.'), t('Abmelden'), () => api.signOut())} />
      <Button title={t('Konto löschen')} secondary onPress={() => confirm(t('Konto löschen?'), t('Es wird auf diesem Handy gelöscht und bei deinen Freunden ausgetragen.'), t('Endgültig löschen'), () => api.deleteAccount())} />
    </>
  );
}

function Accounts() {
  const [list, setList] = useState<Awaited<ReturnType<typeof listAccounts>>>([]);
  useEffect(() => {
    listAccounts().then(setList);
  }, []);
  const change = async (action: () => Promise<void>) => {
    if (router.canDismiss()) router.dismissAll();
    await action();
  };
  return (
    <>
      <Info title={t('Konten auf diesem Gerät')}>
        <T dim>{t('Jedes hat eigene Freunde und einen eigenen Verlauf. Benachrichtigungen kommen für alle.')}</T>
      </Info>
      {list.map((a) => (
        <Button key={a.id} title={a.name ?? t('Ohne Namen')} secondary selected={a.active} onPress={() => (a.active ? undefined : change(() => switchAccount(a.id)))} />
      ))}
      <Button title={t('➕ Weiteres Konto')} secondary onPress={() => change(addAccount)} />
    </>
  );
}

function BodyData() {
  const colors = useColors();
  const [form, setForm] = useState<{ sex: Body['sex']; weight: string; height: string; age: string }>({ sex: 'x', weight: '', height: '', age: '' });
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    getBody().then((b) => {
      if (b) setForm({ sex: b.sex, weight: String(Math.round(b.weight)), height: String(Math.round(b.height)), age: String(Math.round(b.age)) });
      setSaved(!!b);
    });
  }, []);
  // A native list to pick from; phones show it as a wheel or a popup.
  const field = (key: 'weight' | 'height' | 'age', label: string, from: number, to: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
      </View>
      <select
        aria-label={label}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        style={{ width: 100, fontSize: 16, padding: 12, borderRadius: 12, border: 0, background: colors.card, color: colors.text }}>
        <option value="">–</option>
        {Array.from({ length: to - from + 1 }, (_, i) => (
          <option key={i} value={from + i}>{from + i}</option>
        ))}
      </select>
    </View>
  );
  return (
    <>
      <Info>
        <T dim>{t('Nur für die Promille-Schätzung. Nur deine eigenen Geräte bekommen die Angaben, verschlüsselt.')}</T>
      </Info>
      <Row>
        {([['m', 'Männlich'], ['f', 'Weiblich'], ['x', 'Keine Angabe']] as const).map(([sex, title]) => (
          <Button key={sex} title={t(title)} secondary selected={form.sex === sex} onPress={() => setForm({ ...form, sex })} />
        ))}
      </Row>
      {field('weight', t('Gewicht in kg'), 30, 300)}
      {field('height', t('Größe in cm'), 120, 230)}
      {field('age', t('Alter in Jahren'), 16, 110)}
      <Button
        title={t('Speichern')}
        onPress={async () => {
          const num = (v: string) => Number(v.replace(',', '.'));
          const body = { sex: form.sex, weight: num(form.weight), height: num(form.height), age: num(form.age) };
          if (!validBody(body)) throw new Error(t('Bitte Gewicht (30–300 kg), Größe (120–230 cm) und Alter (ab 16) prüfen.'));
          await setBody(body);
          await api.syncSettings();
          setSaved(true);
        }}
      />
      {saved && (
        <Button
          title={t('Angaben löschen')}
          secondary
          onPress={async () => {
            await setBody(null);
            await api.syncSettings();
            setForm({ sex: 'x', weight: '', height: '', age: '' });
            setSaved(false);
          }}
        />
      )}
    </>
  );
}

/** The alcohol content of each drink, for the blood alcohol estimate. */
function DrinkStrength() {
  const colors = useColors();
  const [abvs, setAbvs] = useState<Record<string, string>>({});
  useEffect(() => {
    getDrinks().then((all) => setAbvs(Object.fromEntries(all.filter((d) => d.abv > 0 || BASE_DRINKS.some((b) => b.name === d.name && b.abv > 0)).map((d) => [d.name, String(d.abv)]))));
  }, []);
  return (
    <>
      <Info>
        <T dim>{t('Wie viel Alkohol in % steckt in deinen Getränken? Nur für die Promille-Schätzung.')}</T>
      </Info>
      {Object.entries(abvs).map(([name, value]) => (
        <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T>{t(name)}</T>
          </View>
          <select
            aria-label={t(name)}
            value={value}
            onChange={async (e) => {
              setAbvs({ ...abvs, [name]: e.target.value });
              await setAbv(name, Number(e.target.value));
              api.syncSettings().catch(console.warn);
            }}
            style={{ width: 110, fontSize: 16, padding: 12, borderRadius: 12, border: 0, background: colors.card, color: colors.text }}>
            {[...new Set([...Array.from({ length: 96 }, (_, i) => (i + 1) / 2).concat(Array.from({ length: 48 }, (_, i) => 49 + i)), Number(value)])]
              .sort((a, b) => a - b)
              .map((v) => (
                <option key={v} value={v}>{`${v.toLocaleString()} %`}</option>
              ))}
          </select>
        </View>
      ))}
    </>
  );
}

const flip = (since: number) => (since ? 0 : Date.now());

/** Rings this device a few seconds later, as the test friend. */
async function testRing(kind: PushNote['kind'], friend: TestFriend) {
  const rang = await ringMyself({ kind, from: 'test', name: friend.name, drink: kind === 'mood' ? friend.mood || '🥳' : friend.drink, place: friend.place, at: Date.now() });
  if (!rang) notice(t('Für eine Test-Benachrichtigung erlaube erst Benachrichtigungen.'));
}

const TESTS: [PushNote['kind'], string][] = [
  ['checkin', 'Freund sagt Bescheid'],
  ['mood', 'Freund zeigt eine Stimmung'],
  ['scold', 'Du wirst getadelt'],
  ['ask', 'Freund will mittrinken'],
  ['accepted', 'Antwort: Komm ran'],
  ['declined', 'Antwort: Heute nicht'],
  ['coming', 'Freund ist dabei'],
  ['cheers', 'Freund prostet dir zu'],
  ['retract', 'Freund nimmt zurück'],
];

function TestNotifications() {
  return (
    <Card>
      <Info title={t('Test-Benachrichtigungen')}>
        <T dim>{t('Kommt nach 5 Sekunden. Du kannst die App in der Zeit verlassen.')}</T>
      </Info>
      {TESTS.map(([kind, label]) => (
        <Button key={kind} title={t(label)} secondary onPress={async () => testRing(kind, await getTestFriend())} />
      ))}
    </Card>
  );
}

function TestFriendSettings() {
  const [friend, setFriend] = useState<TestFriend>();
  useEffect(() => {
    getTestFriend().then(setFriend);
  }, []);
  if (!friend) return null;
  const change = async (c: Partial<TestFriend>) => setFriend(await setTestFriend(c));
  // What would ring from a real friend rings from this one too.
  const ring = (kind: PushNote['kind']) => testRing(kind, friend);
  const toggle = (on: boolean, label: string, press: () => void) => <Button title={`${on ? '✓ ' : ''}${label}`} secondary selected={on} onPress={press} />;
  return (
    <Card>
      <Info title={t('Test-Freund')}>
        <T dim>{t('Den gibt es nur auf diesem Gerät. Stell ein, was er gerade tut, und probier es unter „Jetzt“ und „Freunde“ aus.')}</T>
      </Info>
      <Input value={friend.name} placeholder={t('Name')} onChangeText={(name) => change({ name })} />
      {toggle(!!friend.since, t('Ist gerade eingecheckt'), async () => { await change({ since: flip(friend.since), answer: undefined }); if (!friend.since) await ring('checkin'); })}
      <DrinkPicker compact value={friend.drink} onChange={(drink) => change({ drink })} />
      <Input value={friend.place} placeholder={t('Ort')} onChangeText={(place) => change({ place })} />
      <T dim>{t('Wenn du fragst, ob du mitkommen darfst')}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['open', 'yes', 'no'] as const).map((says) => (
          <Chip key={says} wide label={t(says === 'open' ? 'Offen' : says === 'yes' ? 'Komm ran' : 'Heute nicht')} selected={friend.says === says} onPress={() => change({ says })} />
        ))}
      </View>
      {toggle(friend.asks, t('Will bei dir mittrinken'), async () => { await change({ asks: !friend.asks, decided: undefined }); if (!friend.asks) await ring('ask'); })}
      {toggle(friend.scolds, t('Tadelt dich'), async () => { await change({ scolds: !friend.scolds }); if (!friend.scolds) await ring('scold'); })}
      <T dim>{t('Stimmung')}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {['', '🍻', '🥱', '🎉'].map((mood) => (
          <Chip key={mood} wide label={mood || '✕'} selected={friend.mood === mood} onPress={async () => { const next = await setTestFriend({ mood }); setFriend(next); if (mood) await testRing('mood', next); }} />
        ))}
      </View>
    </Card>
  );
}

function Developer() {
  const quiet = useTestMode();
  const set = setTestMode;
  return (
    <>
      <Info>
        <T dim>{t('Im Testmodus sehen deine Freunde nichts von dem, was du auf diesem Gerät tust: keine Check-ins, keine Einträge, keine Stimmung, keine Benachrichtigungen.')}</T>
      </Info>
      <Button title={quiet ? t('✓ Testmodus ist an') : t('Testmodus ist aus')} secondary selected={quiet} onPress={() => set(!quiet)} />
      {quiet && <TestFriendSettings />}
      <TestNotifications />
      <Button
        title={t('Entwickler-Menü deaktivieren')}
        secondary
        onPress={async () => {
          // Nothing hidden may stay switched on.
          await set(false);
          await AsyncStorage.removeItem('devMode');
          router.back();
        }}
      />
    </>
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
    <>
      <T dim>{t('Wann soll es klingeln, wenn ein Freund Bescheid sagt?')}</T>
      <Button title={wishes.noFree ? t('✓ Nicht bei Alkoholfreiem') : t('Auch bei Alkoholfreiem')} secondary selected={wishes.noFree} onPress={() => change({ noFree: !wishes.noFree })} />
      <Button title={wishes.oncePerPlace ? t('✓ Nur einmal pro Ort') : t('Bei jedem Getränk am selben Ort')} secondary selected={wishes.oncePerPlace} onPress={() => change({ oncePerPlace: !wishes.oncePerPlace })} />
      <Button title={wishes.noMood ? t('Stimmungen klingeln nicht') : t('✓ Auch bei neuer Stimmung')} secondary selected={!wishes.noMood} onPress={() => change({ noMood: !wishes.noMood })} />
      <T dim>{t('Höchstens eine Benachrichtigung pro Freund alle …')}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 15, 30, 60, 180].map((m) => (
          <Chip key={m} wide label={m === 0 ? t('immer') : m < 60 ? `${m} min` : `${m / 60} h`} selected={wishes.everyMinutes === m} onPress={() => change({ everyMinutes: m })} />
        ))}
      </View>
    </>
  );
}
