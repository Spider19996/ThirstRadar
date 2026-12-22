// SPDX-License-Identifier: GPL-3.0-or-later
// Where the app comes from and what it is made of.
import { t } from '@/lib/i18n';
import { Linking, Pressable, Text, View } from 'react-native';
import { T, useColors } from '@/ui';

/** Something made by others that the app uses: what, who made it, under which licence, and where it lives. */
const CREDITS: [name: string, author: string, licence: string, url: string][] = [
  ['Name „DurstRadar“', 'Alexander L.', 'Danke für die Idee!', 'https://github.com/Spider19996/ThirstRadar'],
  ['Nostr (das Protokoll, über das die Nachrichten laufen)', 'Die Nostr-Gemeinschaft', 'Offenes Protokoll', 'https://nostr.com'],
  ['Blossom (Ablage der Bilder)', 'hzrd149 und Mitwirkende', 'Offenes Protokoll', 'https://github.com/hzrd149/blossom'],
  ['OpenStreetMap (Karte)', 'OpenStreetMap-Mitwirkende', 'Open Database License (ODbL)', 'https://www.openstreetmap.org/copyright'],
  ['Nominatim (Suche nach Orten und Adressen)', 'OpenStreetMap-Mitwirkende', 'Open Database License (ODbL)', 'https://nominatim.org'],
  ['OpenTopoMap (Gelände)', 'OpenTopoMap, SRTM', 'CC-BY-SA', 'https://opentopomap.org'],
  ['Esri World Imagery (Satellit)', 'Esri und Datenlieferanten', 'Nutzungsbedingungen von Esri', 'https://www.esri.com'],
  ['Unicode CLDR (Emojis und ihre Namen)', 'Unicode, Inc.', 'Unicode License', 'https://cldr.unicode.org'],
  ['Leaflet (Anzeige der Karte)', 'Volodymyr Agafonkin und Mitwirkende', 'BSD 2-Clause License', 'https://leafletjs.com'],
  ['Expo', '650 Industries (Expo)', 'MIT License', 'https://expo.dev'],
  ['React, React Native', 'Meta und Mitwirkende', 'MIT License', 'https://reactnative.dev'],
  ['React Native Web', 'Nicolas Gallagher und Mitwirkende', 'MIT License', 'https://github.com/necolas/react-native-web'],
  ['nostr-tools', 'fiatjaf und Mitwirkende', 'Unlicense (gemeinfrei)', 'https://github.com/nbd-wtf/nostr-tools'],
  ['noble, scure (Verschlüsselung)', 'Paul Miller', 'MIT License', 'https://github.com/paulmillr/noble-curves'],
  ['Async Storage (Speicher auf dem Gerät)', 'React Native Community', 'MIT License', 'https://github.com/react-native-async-storage/async-storage'],
  ['react-native-svg, react-native-screens', 'Software Mansion, React Native Community', 'MIT License', 'https://github.com/software-mansion'],
  ['react-native-qrcode-svg (QR-Codes zeigen)', 'Expensify', 'MIT License', 'https://github.com/Expensify/react-native-qrcode-svg'],
  ['jsQR (QR-Codes lesen)', 'Cosmo Wolfe', 'Apache License 2.0', 'https://github.com/cozmo/jsQR'],
  ['Weitere kleine Bausteine', 'Vollständige Liste auf GitHub', 'Überwiegend MIT License', 'https://github.com/Spider19996/ThirstRadar/blob/main/package-lock.json'],
  ['Quellcode von DurstRadar', 'Auf GitHub', 'GPL-3.0-or-later', 'https://github.com/Spider19996/ThirstRadar'],
];

/** Notes and thanks, laid out like the credits of GKeepDroid: an intro, one tappable row for everything used, the licence. */
export function About() {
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
