// SPDX-License-Identifier: GPL-3.0-or-later
// How the app looks and which language it speaks.
import { LANGUAGES, t } from '@/lib/i18n';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { setAvatarsHidden, useAvatarsHidden } from '@/lib/avatars';
import { setEffectsOff, useEffectsOff } from '@/lib/effects';
import { chooseLang, useLangChoice } from '@/lib/language';
import { chooseColors, chooseTheme, DEFAULT_CUSTOM, derive, getCustom, useThemeChoice } from '@/lib/theme';
import { ColorPicker } from '@/ui/ColorPicker';
import { Button, Choices, Group, T, Toggle, useColors } from '@/ui';
import { setView } from '@/lib/views';
import { resetTour, setTourOff, useTour } from '@/lib/tour';

export function Look() {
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

export function LanguageAndTour() {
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
  const [open, setOpen] = useState<'bg' | 'accent' | 'card'>();
  const field = (key: 'bg' | 'accent' | 'card', label: string) => {
    const value = key === 'card' ? derive(picked).card : picked[key]!;
    return (
      <View style={{ gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === key }} onPress={() => setOpen(open === key ? undefined : key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T>{label}</T>
          </View>
          <View style={{ width: 64, height: 40, borderRadius: 12, borderWidth: 2, borderColor: open === key ? colors.text : colors.dim, backgroundColor: value }} />
        </Pressable>
        {/* Started afresh when a suggestion changes the colour. */}
        {open === key && <ColorPicker key={`${key}${suggested}`} value={value} onChange={(hex) => change({ [key]: hex })} />}
      </View>
    );
  };
  const [suggested, setSuggested] = useState(0);
  const suggest = (part: Partial<typeof picked>) => {
    change(part);
    setSuggested((n) => n + 1);
  };
  return (
    <Group title={t('Deine Farben')} info={t('Such dir einen Hintergrund und eine Hervorhebung aus. Karten, Schrift und ähnliche Töne rechnet die App selbst aus, damit alles lesbar bleibt.')}>
      {field('bg', t('Hintergrund'))}
      {field('accent', t('Hervorhebung'))}
      {field('card', t('Boxen'))}
      {picked.card && <Button title={t('Boxen wieder automatisch')} secondary onPress={() => suggest({ card: undefined })} />}
      <T dim>{t('Vorschläge')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {SWATCHES.map(([bg, accent]) => (
          <Pressable key={bg + accent} accessibilityRole="button" accessibilityLabel={`${bg} ${accent}`} onPress={() => suggest({ bg, accent, card: undefined })} style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', borderWidth: 2, borderColor: picked.bg === bg && picked.accent === accent && !picked.card ? colors.text : 'transparent' }}>
            <View style={{ flex: 1, backgroundColor: derive({ bg, accent }).bg }} />
            <View style={{ flex: 1, backgroundColor: derive({ bg, accent }).accent }} />
          </Pressable>
        ))}
      </View>
      <Button title={t('Zurücksetzen')} secondary onPress={() => suggest({ ...DEFAULT_CUSTOM, card: undefined })} />
    </Group>
  );
}
