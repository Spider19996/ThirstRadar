// SPDX-License-Identifier: GPL-3.0-or-later
import { LANGUAGES, t } from '@/lib/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { addAccount, api, listAccounts, switchAccount } from '@/data';
import { NOTIFY_GROUPS, type Friend, type NotifyWishes, type Position } from '@/data/types';
import { askForNotifications, currentPosition } from '@/lib/device';
import { mapHtml } from '@/lib/mapHtml';
import { colorSamples } from '@/lib/badges';
import { BASE_DRINKS } from '@/lib/drinks';
import { getBody, getDrinks, getNotifyName, setAbv, setNotifyName, getHome, setBody, setHome as storeHome, getSpots } from '@/lib/prefs';
import { validBody, type Body } from '@/lib/promille';
import type { PushNote } from '@/data/push';
import { addTestFriend, checkedIn, getTestFriends, removeTestFriend, setTestFriend, type TestFriend } from '@/data/testFriend';
import { setTestMode, useTestMode } from '@/lib/devMode';
import { DEBUG_KEY } from '@/lib/oldBrowsers';
import { EmojiPicker } from '@/ui/EmojiPicker';
import { DrinkPicker } from '@/ui/DrinkPicker';
import { setAvatarsHidden, useAvatarsHidden } from '@/lib/avatars';
import { setEffectsOff, useEffectsOff } from '@/lib/effects';
import { chooseSound, hasSound, playSound, removeSound } from '@/lib/sounds';
import { pickAvatar } from '@/lib/pickAvatar';
import { keepPicture, upload } from '@/lib/blossom';
import { chooseLang, useLangChoice } from '@/lib/language';
import { ringMyself, shareNotifyNames, webPushAllowed, webPushPossible } from '@/lib/webPush';
import { chooseColors, chooseTheme, DEFAULT_CUSTOM, derive, getCustom, useThemeChoice } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { Button, Card, Chip, Choices, confirm, Group, Input, notice, Screen, T, Toggle, useColors } from '@/ui';
import { downloadKey } from '@/lib/passwords';
import { setView } from '@/lib/views';
import { resetTour, setTourOff, useTour } from '@/lib/tour';
import { downloadBackup, pickBackup, restoreBackup } from '@/lib/backup';
import { MenuGroup } from '@/ui/Menu';
import { LinkDevice } from '@/ui/Devices';
import { Address, Spots } from '@/ui/Spots';
import { RefineTest } from '@/ui/RefineTest';
import { testArrival } from '@/ui/SpotWatch';
import { meters, SPOT_RADIUS, spotKey, type Spot } from '@/lib/geo';
import { Avatar } from '@/ui/Avatar';
import { Map } from '@/ui/Map';

const SECTIONS = { about: About, account: AccountMenu, backup: Backup, devices: Devices, invitecode: InviteCode, leave: Leave, spots: SpotsAndHome, profile: Me, look: Look, body: BodyData, drinks: DrinkStrength, privacy: Privacy, notify: Notifications, dev: Developer, lang: LanguageAndTour, testfriend: TestFriendSettings, testnotify: NotificationTest, testlocation: LocationTest };
const TITLES: Record<string, string> = { spots: 'Meine Orte', profile: 'Name und Bild', look: 'Darstellung', body: 'Körperdaten', drinks: 'Getränke und Umdrehungen', privacy: 'Privatsphäre', notify: 'Benachrichtigungen', dev: 'Entwickler', about: 'Über DurstRadar', account: 'Konto und Sicherung', backup: 'Sicherung', devices: 'Geräte und Konten', invitecode: 'Einladungscode', leave: 'Abmelden und löschen', lang: 'Sprache und Tutorial', testfriend: 'Test-Freunde', testnotify: 'Benachrichtigung testen', testlocation: 'Standort testen' };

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
      <Group title={t('Profilbild')} info={t('Deine Freunde sehen es neben deinem Namen.')}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Avatar data={me.avatar} big={me.avatarBig} size={96} />
        </View>
        <Button
          title={t('Profilbild wählen')}
          secondary
          onPress={async () => {
            const picture = await pickAvatar();
            if (!picture) return;
            // The large copy is a bonus: without a server that takes it, the small one still goes out.
            const big = picture.big && (await upload(picture.big.bytes, picture.big).catch(() => undefined));
            if (big && picture.big) await keepPicture(big, picture.big.bytes);
            await api.setAvatar(picture.data, big);
          }}
        />
        {me.avatar && <Button title={t('Entfernen')} secondary onPress={() => api.setAvatar(null)} />}
      </Group>
      <Group title={t('Dein Name')} info={t('So heißt du bei deinen Freunden. Sie können dir für sich auch einen Nickname geben.')}>
        <Input placeholder={t('Dein Name')} value={name} onChangeText={setName} maxLength={40} />
        <Button
          title={t('Name speichern')}
          onPress={() => {
            if (!name.trim()) throw new Error(t('Bitte einen Namen eingeben.'));
            return api.saveProfile(name);
          }}
        />
      </Group>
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
    <Group title={t('Zuhause')} info={home ? t('Gespeichert. Nur deine eigenen Geräte bekommen es.') : t('Noch nicht festgelegt. Nötig für die Zuhause-Abzeichen.')}>
      {home && <Address at={home} />}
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
    </Group>
  );
}

function PushSettings() {
  return webPushPossible() ? <Notify /> : <Group title={t('Benachrichtigungen')} info={t('Damit dein Gerät klingelt, wenn Freunde etwas trinken oder dir antworten, musst du Benachrichtigungen einmal erlauben.')}><T dim>{/iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone
    ? t('Auf dem iPhone gibt es Benachrichtigungen nur in der App auf dem Home-Bildschirm (ab iOS 16.4): in Safari auf „Teilen“ → „Zum Home-Bildschirm“ tippen und DurstRadar von dort öffnen. Dort meldest du dich mit deinem Schlüssel neu an.')
    : t('Auf diesem Gerät sind keine Benachrichtigungen möglich.')}</T></Group>;
}

function Notifications() {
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

function Look() {
  const theme = useThemeChoice();
  const hidden = useAvatarsHidden();
  const noEffects = useEffectsOff();
  return (
    <>
      <Group title={t('Modus')} info={t('„Automatisch“ folgt der Einstellung deines Geräts. „OLED“ ist ganz schwarz und spart auf solchen Bildschirmen Strom.')}>
        <Choices value={theme} options={[['', t('Automatisch')], ['light', t('Hell')], ['dark', t('Dunkel')], ['oled', t('OLED')], ['custom', t('🎨 Eigene Farben')]]} onChange={(v) => (v === 'custom' ? chooseColors(getCustom()) : chooseTheme(v))} />
      </Group>
      {theme === 'custom' && <OwnColors />}
      <Group title={t('Bilder und Effekte')} info={t('Gilt nur für das, was du auf diesem Gerät siehst.')}>
        <Toggle label={t('Profilbilder anzeigen')} on={!hidden} onPress={() => setAvatarsHidden(!hidden)} />
        <Toggle label={t('Abzeichen-Effekte anzeigen')} on={!noEffects} onPress={() => setEffectsOff(!noEffects)} />
      </Group>
    </>
  );
}

function LanguageAndTour() {
  const lang = useLangChoice();
  const tour = useTour();
  return (
    <>
      <Group title={t('Sprache')} info={t('„Automatisch“ nimmt die Sprache deines Geräts. Gilt nur für dieses Gerät.')}>
        <Choices value={lang} options={[['', t('Automatisch')], ...LANGUAGES]} onChange={chooseLang} />
      </Group>
      <Group title={t('Tutorial')} info={t('Eine kurze Einführung beim ersten Öffnen jeder Seite. Sie läuft nur auf diesem Gerät, deine Freunde bekommen nichts davon.')}>
        <Toggle label={t('Tutorial anzeigen')} on={!tour?.off} onPress={() => setTourOff(!tour?.off)} />
        <Button title={t('Tutorial zurücksetzen')} secondary onPress={async () => { await resetTour(); setView('now', 'now'); router.navigate('/'); }} />
      </Group>
    </>
  );
}

/** A sound from this device for "Bescheid sagen". */
function OwnSound() {
  const [has, setHas] = useState(false);
  useEffect(() => {
    hasSound().then(setHas);
  }, []);
  return (
    <Group title={t('Ton beim Bescheid sagen')} info={t('Eine Audiodatei von diesem Gerät, bis 1 MB. Sie bleibt auf diesem Gerät und wird nicht an Freunde geschickt.')}>
      <Button title={has ? t('Anderen Ton wählen') : t('Ton wählen')} secondary onPress={async () => setHas((await chooseSound(t('Die Datei ist zu groß. Nimm eine bis 1 MB.'), t('Das ist keine Audiodatei.'))) || has)} />
      {has && <Button title={t('▶ Anhören')} secondary onPress={() => playSound()} />}
      {has && <Button title={t('Ton entfernen')} secondary onPress={async () => (await removeSound(), setHas(false))} />}
    </Group>
  );
}

const SWATCHES: [string, string][] = [['#14110b', '#f2a900'], ['#0b1220', '#38bdf8'], ['#0f1a12', '#4ade80'], ['#1a0f14', '#f472b6'], ['#fffaf0', '#d97706'], ['#f4f7fb', '#2563eb'], ['#000000', '#a78bfa']];

/** Two colours only; cards, text and the like are worked out from them. */
function OwnColors() {
  const colors = useColors();
  const [picked, setPicked] = useState(getCustom());
  const change = (part: Partial<typeof picked>) => {
    const next = { ...picked, ...part };
    setPicked(next);
    chooseColors(next);
  };
  const field = (key: 'bg' | 'accent' | 'card', label: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
      </View>
      <input type="color" aria-label={label} value={key === 'card' ? derive(picked).card : picked[key]} onChange={(e) => change({ [key]: e.target.value })} style={{ width: 64, height: 40, border: 0, borderRadius: 10, padding: 0, background: 'transparent' }} />
    </View>
  );
  return (
    <Group title={t('Deine Farben')} info={t('Such dir einen Hintergrund und eine Hervorhebung aus. Karten, Schrift und ähnliche Töne rechnet die App selbst aus, damit alles lesbar bleibt.')}>
      {field('bg', t('Hintergrund'))}
      {field('accent', t('Hervorhebung'))}
      {field('card', t('Boxen'))}
      {picked.card && <Button title={t('Boxen wieder automatisch')} secondary onPress={() => change({ card: undefined })} />}
      <T dim>{t('Vorschläge')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {SWATCHES.map(([bg, accent]) => (
          <Pressable key={bg + accent} accessibilityRole="button" accessibilityLabel={`${bg} ${accent}`} onPress={() => change({ bg, accent, card: undefined })} style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', borderWidth: 2, borderColor: picked.bg === bg && picked.accent === accent && !picked.card ? colors.text : 'transparent' }}>
            <View style={{ flex: 1, backgroundColor: derive({ bg, accent }).bg }} />
            <View style={{ flex: 1, backgroundColor: derive({ bg, accent }).accent }} />
          </Pressable>
        ))}
      </View>
      <Button title={t('Zurücksetzen')} secondary onPress={() => change({ ...DEFAULT_CUSTOM, card: undefined })} />
    </Group>
  );
}

/** One question with its answers in plain sight: how long something stays. */
function Duration({ setting, fallback, title, text, choices }: { setting: string; fallback: number; title: string; text: string; choices: number[] }) {
  const [hours, setHours] = useState(fallback);
  useEffect(() => {
    AsyncStorage.getItem(setting).then((h) => h && setHours(Number(h)));
  }, [setting]);
  return (
    <Group title={title} info={text}>
      <Choices
        value={hours}
        options={choices.map((h) => [h, t('{n} Std.', { n: h })])}
        onChange={async (h) => {
          setHours(h);
          await AsyncStorage.setItem(setting, String(h));
        }}
      />
    </Group>
  );
}

function Privacy() {
  const me = useSession()!;
  return (
    <>
      <Duration setting="visibleHours" fallback={2} choices={[1, 2, 4, 8]} title={t('Wie lange sehen Freunde deinen Check-in?')} text={t('Danach verschwindet er bei ihnen von selbst.')} />
      <Duration setting="moodHours" fallback={4} choices={[2, 4, 8, 24]} title={t('Wie lange bleibt deine Stimmung stehen?')} text={t('Danach wird sie von selbst entfernt.')} />
      <Group title={t('Dürfen Freunde deinen Verlauf sehen?')} info={t('Freunde sehen deine letzten 50 Einträge mit Getränk, Zeit und Ort. Schaltest du das ab, wird die Liste auch bei ihnen geleert.')}>
        <Toggle label={t('Freunde sehen meinen Verlauf')} on={me.shareHistory} onPress={() => api.setShareHistory(!me.shareHistory)} />
      </Group>
    </>
  );
}

/** Something made by others that the app uses: what, who made it, under which licence, and where it lives. */
const CREDITS: [name: string, author: string, licence: string, url: string][] = [
  ['Name „DurstRadar“', 'Alexander L.', 'Danke für die Idee!', 'https://github.com/Spider19996/ThirstRadar'],
  ['Expo', '650 Industries (Expo)', 'MIT License', 'https://expo.dev'],
  ['React, React Native, React Native Web', 'Meta und Mitwirkende', 'MIT License', 'https://reactnative.dev'],
  ['nostr-tools', 'fiatjaf und Mitwirkende', 'Unlicense (gemeinfrei)', 'https://github.com/nbd-wtf/nostr-tools'],
  ['Nostr (das Protokoll, über das die Nachrichten laufen)', 'Die Nostr-Gemeinschaft', 'Offenes Protokoll', 'https://nostr.com'],
  ['Leaflet (die Karte)', 'Volodymyr Agafonkin und Mitwirkende', 'BSD 2-Clause License', 'https://leafletjs.com'],
  ['OpenStreetMap (Kartenkacheln)', 'OpenStreetMap-Mitwirkende', 'Open Database License (ODbL)', 'https://www.openstreetmap.org/copyright'],
  ['OpenTopoMap (Geländekarte)', 'OpenTopoMap, SRTM', 'CC-BY-SA', 'https://opentopomap.org'],
  ['Esri World Imagery (Satellit)', 'Esri und Datenlieferanten', 'Nutzungsbedingungen von Esri', 'https://www.esri.com'],
  ['jsQR (QR-Codes lesen)', 'Cosmo Wolfe', 'Apache License 2.0', 'https://github.com/cozmo/jsQR'],
  ['react-native-qrcode-svg', 'Expensify', 'MIT License', 'https://github.com/awesomejerry/react-native-qrcode-svg'],
  ['react-native-svg', 'Software Mansion, react-native-community', 'MIT License', 'https://github.com/software-mansion/react-native-svg'],
];

/** Notes and thanks, laid out like the credits of GKeepDroid: an intro, one tappable row for everything used, the licence. */
function About() {
  const colors = useColors();
  return (
    <>
      <T dim>{t('DurstRadar baut auf der Arbeit anderer auf. Tippe auf einen Eintrag, um seine Seite zu öffnen.')}</T>
      <T dim>{t('Die Promille-Schätzung ist grob und kann deutlich abweichen. Nie zum Entscheiden, ob du fahren darfst.')}</T>
      <View style={{ gap: 3 }}>
        {CREDITS.map(([name, author, licence, url], i) => (
          <Pressable
            key={name}
            accessibilityRole="link"
            onPress={() => Linking.openURL(url)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.card, opacity: pressed ? 0.6 : 1,
              borderTopLeftRadius: i === 0 ? 20 : 6, borderTopRightRadius: i === 0 ? 20 : 6,
              borderBottomLeftRadius: i === CREDITS.length - 1 ? 20 : 6, borderBottomRightRadius: i === CREDITS.length - 1 ? 20 : 6,
            })}>
            <View style={{ flex: 1 }}>
              <T>{t(name)}</T>
              <Text style={{ color: colors.dim, fontSize: 13 }}>{t(author)}</Text>
              <Text style={{ color: colors.dim, fontSize: 13 }}>{t(licence)}</Text>
            </View>
            <Text style={{ color: colors.dim, fontSize: 18 }}>↗</Text>
          </Pressable>
        ))}
      </View>
      <T dim>{t('DurstRadar ist freie Software unter der GPL-3.0-or-later, ohne jede Gewährleistung.')}</T>
    </>
  );
}

/** The way into the account pages: one short list instead of one long page. */
function AccountMenu() {
  return (
    <>
      <MenuGroup entries={[['backup', '💾', 'Sicherung', 'Schlüssel und Datei auf diesem Gerät'], ['devices', '📱', 'Geräte und Konten', 'PC anmelden, mehrere Konten']]} />
      <MenuGroup entries={[['invitecode', '🎟️', 'Einladungscode'], ['leave', '🚪', 'Abmelden und löschen']]} />
    </>
  );
}

function Backup() {
  const me = useSession()!;
  const [backup, setBackup] = useState<string | null>(null);
  useEffect(() => {
    api.backupKey().then(setBackup);
  }, [me.id]);
  return (
    <>
      <Group title={t('Konto sichern')} info={t('Nur mit diesem Schlüssel kommst du wieder in dein Konto. Wer ihn hat, ist du. Niemand kann ihn zurücksetzen.')}>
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
      </Group>
      <Group title={t('Alles auf diesem Gerät sichern')} info={t('Eine Datei mit allen Daten dieses Geräts: Konten samt Schlüssel, Verlauf, Orte und Einstellungen. Sie bleibt bei dir und wird nirgends hochgeladen. Wer die Datei hat, ist du: bewahre sie sicher auf.')}>
        <Button title={t('⬇️ Sicherung herunterladen')} onPress={downloadBackup} />
        <Button
          title={t('⬆️ Sicherung wiederherstellen')}
          secondary
          onPress={async () => {
            const data = await pickBackup();
            confirm(t('Sicherung wiederherstellen?'), t('Alles auf diesem Gerät wird durch den Stand der Datei ersetzt. Die App lädt danach neu.'), t('Wiederherstellen'), () => restoreBackup(data));
          }}
        />
      </Group>
    </>
  );
}

function Devices() {
  return (
    <>
      <LinkDevice />
      <Accounts />
    </>
  );
}

function InviteCode() {
  const me = useSession()!;
  return (
    <Group title={t('Einladungscode')} info={t('Normalerweise gilt ein Code für eine Anfrage, danach entsteht ein neuer.')}>
      <Toggle label={t('Nach jeder Anfrage neuer Code')} on={!me.keepCode} onPress={() => api.setKeepCode(!me.keepCode)} />
    </Group>
  );
}

function Leave() {
  return (
    <Group title={t('Abmelden und löschen')} info={t('Abmelden entfernt dein Konto von diesem Gerät. Mit deinem Schlüssel kommst du wieder hinein, also sichere ihn vorher. Löschen trägt dich auch bei deinen Freunden aus.')}>
      <Button title={t('Abmelden')} secondary onPress={() => confirm(t('Abmelden?'), t('Ohne gesicherten Schlüssel ist dein Konto danach weg.'), t('Abmelden'), () => api.signOut())} />
      <Button title={t('Konto löschen')} danger onPress={() => confirm(t('Konto löschen?'), t('Es wird auf diesem Handy gelöscht und bei deinen Freunden ausgetragen.'), t('Endgültig löschen'), () => api.deleteAccount())} />
    </Group>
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
    <Group title={t('Konten auf diesem Gerät')} info={t('Jedes hat eigene Freunde und einen eigenen Verlauf. Benachrichtigungen kommen für alle.')}>
      {list.map((a) => (
        <Button key={a.id} title={a.name ?? t('Ohne Namen')} secondary selected={a.active} onPress={() => (a.active ? undefined : change(() => switchAccount(a.id)))} />
      ))}
      <Button title={t('＋ Weiteres Konto')} secondary onPress={() => change(addAccount)} />
    </Group>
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
        style={{ width: 100, fontSize: 16, padding: 12, borderRadius: 12, border: 0, background: colors.bg, color: colors.text }}>
        <option value="">–</option>
        {Array.from({ length: to - from + 1 }, (_, i) => (
          <option key={i} value={from + i}>{from + i}</option>
        ))}
      </select>
    </View>
  );
  return (
    <>
      <Group title={t('Deine Angaben')} info={t('Nur für die Promille-Schätzung. Nur deine eigenen Geräte bekommen die Angaben, verschlüsselt.')}>
      <Choices value={form.sex} options={[['m', t('Männlich')], ['f', t('Weiblich')], ['x', t('Keine Angabe')]]} onChange={(sex) => setForm({ ...form, sex })} />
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
      </Group>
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
    <Group title={t('Alkoholgehalt')} info={t('Wie viel Alkohol in % steckt in deinen Getränken? Nur für die Promille-Schätzung.')}>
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
            style={{ width: 110, fontSize: 16, padding: 12, borderRadius: 12, border: 0, background: colors.bg, color: colors.text }}>
            {[...new Set([...Array.from({ length: 96 }, (_, i) => (i + 1) / 2).concat(Array.from({ length: 48 }, (_, i) => 49 + i)), Number(value)])]
              .sort((a, b) => a - b)
              .map((v) => (
                <option key={v} value={v}>{`${v.toLocaleString()} %`}</option>
              ))}
          </select>
        </View>
      ))}
    </Group>
  );
}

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

function TestFriendSettings() {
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
          {!!friend.mood && <Chip label={`${friend.mood} ✕`} selected onPress={() => change({ mood: '' })} />}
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

function Developer() {
  const quiet = useTestMode();
  const set = setTestMode;
  const debugView = !!localStorage.getItem(DEBUG_KEY);
  return (
    <>
      <Group title={t('Testmodus')} info={t('Im Testmodus sehen deine Freunde nichts von dem, was du auf diesem Gerät tust: keine Check-ins, keine Einträge, keine Stimmung, keine Benachrichtigungen.')}>
        <Toggle label={t('Eingeschaltet')} on={quiet} onPress={() => set(!quiet)} />
      </Group>
      <MenuGroup
        heading="Ausprobieren"
        entries={[
          ['testfriend', '🧑‍🤝‍🧑', 'Test-Freunde', 'Check-ins, Reaktionen, Abzeichen und Veredeln'],
          ['testnotify', '🔔', 'Benachrichtigung testen', 'Direkt oder über den Push-Server'],
          ['testlocation', '📡', 'Standort testen', 'Position, Entfernung und Ankunft'],
        ]}
      />
      <Group title={t('Fehleranzeige')} info={t('Zeigt Fehler und jedes Antippen unten auf dem Bildschirm, für einen Screenshot. Die Seite lädt dabei neu.')}>
        <Toggle label={t('Eingeschaltet')} on={debugView} onPress={() => {
          if (debugView) localStorage.removeItem(DEBUG_KEY);
          else localStorage.setItem(DEBUG_KEY, '1');
          location.reload();
        }} />
      </Group>
      <Button
        title={t('Entwickler-Menü deaktivieren')}
        secondary
        onPress={() =>
          confirm(t('Entwickler-Menü deaktivieren?'), t('Der Testmodus wird dabei ausgeschaltet. Das Menü kommt wieder, wenn du sieben Mal auf den Text unten im Profil tippst.'), t('Deaktivieren'), async () => {
            // Nothing hidden may stay switched on.
            await set(false);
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

/** Rings this device, without and with the push server, to see which part fails. */
function NotificationTest() {
  const ring = async (viaServer: boolean) => {
    const rang = await ringMyself({ kind: 'checkin', from: 'test', name: 'Max Muster', drink: 'Bier', at: Date.now() }, viaServer);
    notice(rang ? t('Abgeschickt. In etwa 5 Sekunden sollte die Benachrichtigung ankommen.') : t('Für eine Test-Benachrichtigung erlaube erst Benachrichtigungen.'));
  };
  return (
    <Group title={t('Benachrichtigung testen')} info={t('„Direkt“ braucht keinen Server: Kommt nichts, blockiert dein Browser oder System die Meldungen. „Über den Push-Server“ nimmt den Weg wie bei Freunden.')}>
      <T dim>{t('Benachrichtigungen: {state} · Push: {push}', {
        state: !('Notification' in window) ? '–' : Notification.permission === 'granted' ? t('erlaubt') : Notification.permission === 'denied' ? t('blockiert') : t('noch nicht gefragt'),
        push: webPushPossible() ? '✓' : '✕',
      })}</T>
      <Button title={t('🔔 Direkt')} onPress={() => ring(false)} />
      <Button title={t('☁️ Über den Push-Server')} secondary onPress={() => ring(true)} />
    </Group>
  );
}

/** What the app sees of where you are, and the question it asks on arriving at one of your places. */
function LocationTest() {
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
                  label={`${muted ? '✕' : '✓'} ${g[1]} ${t(g[2])}`}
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
        options={NOTIFY_GROUPS.map((g) => [g[0], `${wishes.off?.includes(g[0]) ? '✕' : '✓'} ${g[1]} ${t(g[2])}`] as const)}
        onChange={(id) => change({ off: wishes.off?.includes(id) ? wishes.off.filter((o) => o !== id) : [...(wishes.off ?? []), id] })}
      />
      <T dim>{t('Pro Freund und Art höchstens eine Benachrichtigung alle …')}</T>
      <Choices value={wishes.everyMinutes} options={[0, 15, 30, 60, 180].map((m) => [m, m === 0 ? t('immer') : m < 60 ? `${m} min` : `${m / 60} h`])} onChange={(everyMinutes) => change({ everyMinutes })} />
    </Group>
  );
}
