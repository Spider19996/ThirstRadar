// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/ui';
import { About } from '@/ui/settings/About';
import { Backup, Devices, Leave } from '@/ui/settings/Account';
import { Developer, FriendLogs, LocationTest, NotificationTest, TestFriendSettings } from '@/ui/settings/Developer';
import { Errors } from '@/ui/settings/ErrorLog';
import { LanguageAndTour, Look } from '@/ui/settings/Look';
import { Notifications } from '@/ui/settings/Notify';
import { Privacy } from '@/ui/settings/Privacy';
import { PictureServers } from '@/ui/settings/PictureServers';
import { Relays } from '@/ui/settings/Relays';
import { BodyData, DrinkStrength, Me, SpotsAndHome } from '@/ui/settings/You';

const SECTIONS = { about: About, backup: Backup, devices: Devices, leave: Leave, spots: SpotsAndHome, profile: Me, look: Look, body: BodyData, drinks: DrinkStrength, privacy: Privacy, notify: Notifications, dev: Developer, lang: LanguageAndTour, testfriend: TestFriendSettings, testnotify: NotificationTest, testlocation: LocationTest, relays: Relays, pictures: PictureServers, errors: Errors, friendlogs: FriendLogs };
const TITLES: Record<string, string> = { spots: 'Meine Orte', profile: 'Name und Bild', look: 'Darstellung', body: 'Körperdaten', drinks: 'Getränke und Umdrehungen', privacy: 'Privatsphäre', notify: 'Benachrichtigungen', dev: 'Entwickler', about: 'Über DurstRadar', backup: 'Sicherung', devices: 'Geräte und Konten', leave: 'Abmelden und löschen', lang: 'Sprache und Tutorial', testfriend: 'Test-Freunde', testnotify: 'Benachrichtigung testen', testlocation: 'Standort testen', relays: 'Relays', pictures: 'Bildserver', errors: 'Fehlersuche', friendlogs: 'Verläufe von Freunden' };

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
