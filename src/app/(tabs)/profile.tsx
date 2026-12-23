// SPDX-License-Identifier: GPL-3.0-or-later
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useRef, useState } from 'react';
import { locale, t } from '@/lib/i18n';
import { useActiveUsers } from '@/lib/active';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useSession } from '@/lib/session';
import { notice, Screen, T, useColors } from '@/ui';
import { Avatar } from '@/ui/Avatar';
import { MenuGroup, type MenuEntry } from '@/ui/Menu';

export default function ProfileScreen() {
  const me = useSession()!;
  const colors = useColors();
  const open = (section: string) => router.push({ pathname: '/settings/[section]', params: { section } });
  const group = (heading: string, entries: MenuEntry[]) => <MenuGroup heading={heading} entries={entries} />;

  const active = useActiveUsers(me.id);
  const [dev, setDev] = useState(false);
  const taps = useRef(0);
  useFocusEffect(
    useCallback(() => {
      taps.current = 0;
      AsyncStorage.getItem('devMode').then((v) => setDev(!!v));
    }, []),
  );

  return (
    <Screen>
      <Pressable accessibilityRole="button" testID="tour-profile-card" onPress={() => open('profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, backgroundColor: colors.card, padding: 6, paddingRight: 12 }}>
        <Avatar data={me.avatar} big={me.avatarBig} size={56} plain />
        <View style={{ flex: 1 }}>
          <T big>{me.name}</T>
          <T dim>{t('Name und Bild')}</T>
        </View>
        <Text style={{ color: colors.dim, fontSize: 18 }}>›</Text>
      </Pressable>
      {group('Trinken', [
        ['drinks', '🍺', 'Getränke und Umdrehungen', 'Wie stark deine Getränke sind'],
        ['body', '⚖️', 'Körperdaten', 'Für die Promille-Schätzung'],
        ['spots', '📍', 'Meine Orte', 'Zuhause und Stammplätze'],
      ])}
      {group('Freunde', [
        ['notify', '🔔', 'Benachrichtigungen', 'Wann, von wem und mit welchem Ton'],
        ['privacy', '🔒', 'Privatsphäre', 'Was Freunde sehen, Einladungscode'],
      ])}
      {group('App', [
        ['look', '🎨', 'Darstellung', 'Farben, Bilder und Effekte'],
        ['lang', '🌍', 'Sprache und Tutorial', 'Sprache der App und Einführung'],
        ['about', 'ℹ️', 'Über DurstRadar', 'Lizenz und verwendete Arbeiten'],
        ...(dev ? ([['dev', '🛠️', 'Entwickler', 'Testmodus und Test-Freunde']] as MenuEntry[]) : []),
      ])}
      {group('Konto', [
        ['backup', '🔑', 'Sicherung', 'Schlüssel und Datei auf diesem Gerät'],
        ['devices', '📱', 'Geräte und Konten', 'PC anmelden, mehrere Konten'],
        ['leave', '🚪', 'Abmelden und löschen', 'Von diesem Gerät oder ganz'],
      ])}
      {/* As on Android: seven taps on this text open the developer menu. */}
      <Pressable
        onPress={async () => {
          if (dev || (taps.current += 1) < 7) return;
          await AsyncStorage.setItem('devMode', '1');
          setDev(true);
          notice(t('Entwickler-Menü aktiviert.'));
        }}>
        <T dim>{t('DurstRadar ist freie Software unter der GPL-3.0-or-later, ohne jede Gewährleistung.')}</T>
      </Pressable>
      {active !== null && <T dim>{t('👥 {n} aktive Nutzer in den letzten 30 Tagen', { n: active.toLocaleString(locale()) })}</T>}
    </Screen>
  );
}
