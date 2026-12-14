// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { addAccount, api, listAccounts, switchAccount } from '@/data';
import type { Position } from '@/data/types';
import { askForNotifications, currentPosition } from '@/lib/device';
import { mapHtml } from '@/lib/mapHtml';
import { getBody, getHome, setBody, setHome as storeHome } from '@/lib/prefs';
import { validBody, type Body } from '@/lib/promille';
import { setAvatarsHidden, useAvatarsHidden } from '@/lib/avatars';
import { pickAvatar } from '@/lib/pickAvatar';
import { chooseLang, useLangChoice } from '@/lib/language';
import { webPushAllowed, webPushPossible } from '@/lib/webPush';
import { chooseTheme, useThemeChoice } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { Button, confirm, Input, Row, Screen, T, useColors } from '@/ui';
import { Avatar } from '@/ui/Avatar';
import { Map } from '@/ui/Map';

const SECTIONS = { profile: Me, look: Look, body: BodyData, privacy: Privacy, account: Account };
const TITLES: Record<string, string> = { profile: 'Name und Bild', look: 'Darstellung', body: 'Körperdaten', privacy: 'Privatsphäre', account: 'Konto und Sicherung' };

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
function Home() {
  const [home, setHome] = useState<Position | null>(null);
  const [page, setPage] = useState<string>();
  const save = async (p: Position | null) => {
    await storeHome(p);
    setHome(p);
    setPage(undefined);
  };
  useEffect(() => {
    getHome().then(setHome);
  }, []);
  return (
    <>
      <T big>{t('Zuhause')}</T>
      <T dim>{home ? t('Gespeichert, nur auf diesem Gerät.') : t('Noch nicht festgelegt. Nötig für die Zuhause-Abzeichen.')}</T>
      <Button title={t('🏠 Hier ist mein Zuhause')} secondary onPress={async () => save(await currentPosition())} />
      <Button
        title={page ? t('Karte schließen') : t('Auf der Karte wählen')}
        secondary
        onPress={() => setPage(page ? undefined : mapHtml([], home ? { ...home, label: '' } : undefined, { pick: true }))}
      />
      {page && (
        <View style={{ height: 300, borderRadius: 16, overflow: 'hidden' }}>
          <Map html={page} onPick={(p) => confirm(t('Zuhause'), 'Diese Stelle als Zuhause speichern?', 'Speichern', () => save(p))} />
        </View>
      )}
      {home && <Button title={t('Zuhause vergessen')} secondary onPress={() => save(null)} />}
    </>
  );
}

function Notify() {
  const [granted, setGranted] = useState(webPushAllowed);
  if (!webPushPossible()) return null;
  return (
    <>
      <T big>{t('Benachrichtigungen')}</T>
      <T dim>{granted ? t('Erlaubt.') : t('Nicht erlaubt.')}</T>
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

function Privacy() {
  const me = useSession()!;
  return (
    <>
      <T big>{t('Verlauf teilen')}</T>
      <T dim>{t('Freunde sehen deine letzten 50 Einträge mit Getränk, Zeit und Ort. Schaltest du das ab, wird die Liste auch bei ihnen geleert.')}</T>
      <Button title={me.shareHistory ? t('✓ Freunde sehen meinen Verlauf') : t('Verlauf ist privat')} secondary selected={me.shareHistory} onPress={() => api.setShareHistory(!me.shareHistory)} />
      <Home />
      <Notify />
    </>
  );
}

function Account() {
  const me = useSession()!;
  const colors = useColors();
  const [backup, setBackup] = useState<string | null>(null);
  return (
    <>
      <T big>{t('Konto sichern')}</T>
      <T dim>{t('Nur mit diesem Schlüssel kommst du nach einer Neuinstallation zurück. Wer ihn hat, ist du. Niemand kann ihn zurücksetzen.')}</T>
      <Button title={backup ? t('Schlüssel verbergen') : t('Schlüssel anzeigen')} secondary onPress={async () => setBackup(backup ? null : await api.backupKey())} />
      {backup && (
        <>
          <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12 }}>
            <QRCode value={backup} size={180} />
          </View>
          <T dim>{t('Mach einen Screenshot vom QR-Code oder sichere den Schlüssel als Text. Beides niemandem zeigen.')}</T>
          <Text selectable style={{ color: colors.text, fontSize: 13 }}>{backup}</Text>
          <Button title={t('📋 Schlüssel kopieren')} secondary onPress={() => Clipboard.setStringAsync(backup)} />
          <Button title={t('In Passwortmanager speichern')} secondary onPress={() => Share.share({ message: backup })} />
        </>
      )}
      <Accounts />
      <T big>{t('Einladungscode')}</T>
      <T dim>{t('Normalerweise gilt ein Code für eine Anfrage, danach entsteht ein neuer.')}</T>
      <Button
        title={me.keepCode ? t('Code bleibt gleich') : t('✓ Nach jeder Anfrage neuer Code')}
        secondary
        selected={!me.keepCode}
        onPress={() => api.setKeepCode(!me.keepCode)}
      />
      <Button title={t('Abmelden')} secondary onPress={() => confirm(t('Abmelden?'), 'Ohne gesicherten Schlüssel ist dein Konto danach weg.', 'Abmelden', () => api.signOut())} />
      <Button title={t('Konto löschen')} secondary onPress={() => confirm(t('Konto löschen?'), 'Es wird auf diesem Handy gelöscht und bei deinen Freunden ausgetragen.', 'Endgültig löschen', () => api.deleteAccount())} />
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
      <T big>{t('Konten auf diesem Gerät')}</T>
      <T dim>{t('Jedes hat eigene Freunde und einen eigenen Verlauf. Benachrichtigungen kommen für alle.')}</T>
      {list.map((a) => (
        <Button key={a.id} title={a.name ?? t('Ohne Namen')} secondary selected={a.active} onPress={() => (a.active ? undefined : change(() => switchAccount(a.id)))} />
      ))}
      <Button title={t('➕ Weiteres Konto')} secondary onPress={() => change(addAccount)} />
    </>
  );
}

function BodyData() {
  const [form, setForm] = useState<{ sex: Body['sex']; weight: string; height: string; age: string }>({ sex: 'x', weight: '', height: '', age: '' });
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    getBody().then((b) => {
      if (b) setForm({ sex: b.sex, weight: String(b.weight), height: String(b.height), age: String(b.age) });
      setSaved(!!b);
    });
  }, []);
  const field = (key: 'weight' | 'height' | 'age', placeholder: string) => (
    <Input placeholder={placeholder} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })} keyboardType="numeric" />
  );
  return (
    <>
      <T dim>{t('Nur für die Promille-Schätzung. Die Angaben bleiben auf diesem Gerät und gehen an niemanden.')}</T>
      <Row>
        {([['m', 'Männlich'], ['f', 'Weiblich'], ['x', 'Keine Angabe']] as const).map(([sex, title]) => (
          <Button key={sex} title={t(title)} secondary selected={form.sex === sex} onPress={() => setForm({ ...form, sex })} />
        ))}
      </Row>
      {field('weight', 'Gewicht in kg')}
      {field('height', 'Größe in cm')}
      {field('age', 'Alter in Jahren')}
      <Button
        title={t('Speichern')}
        onPress={async () => {
          const num = (v: string) => Number(v.replace(',', '.'));
          const body = { sex: form.sex, weight: num(form.weight), height: num(form.height), age: num(form.age) };
          if (!validBody(body)) throw new Error(t('Bitte Gewicht (30–300 kg), Größe (120–230 cm) und Alter (ab 16) prüfen.'));
          await setBody(body);
          setSaved(true);
        }}
      />
      {saved && (
        <Button
          title={t('Angaben löschen')}
          secondary
          onPress={async () => {
            await setBody(null);
            setForm({ sex: 'x', weight: '', height: '', age: '' });
            setSaved(false);
          }}
        />
      )}
    </>
  );
}
