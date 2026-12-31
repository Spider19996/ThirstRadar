// SPDX-License-Identifier: GPL-3.0-or-later
import '@/lib/oldBrowsers';
import '@/lib/errorLog';
import { t } from '@/lib/i18n';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { registerForPush } from '@/lib/device';
import { useLangChoice, useLangReady } from '@/lib/language';
import { rememberPalette, useTheme } from '@/lib/theme';
import { keepAppFiles, keepVersion } from '@/lib/webPush';
import { SessionProvider, useSession } from '@/lib/session';
import { confirm, DialogHost } from '@/ui';
import { loadUpdate, watchForUpdate } from '@/lib/update';
import { BadgeWatch } from '@/ui/BadgeWatch';
import { Back } from '@/ui/Back';
import { CropHost } from '@/ui/Cropper';
import { InviteLanding, inPhoneBrowser, invitedBy } from '@/ui/InviteLanding';
import { SpotWatch } from '@/ui/SpotWatch';
import { UpdateBar } from '@/ui/UpdateBar';
import { UploadWatch } from '@/ui/UploadWatch';
import { useOpenOnOverview } from '@/lib/opened';

function Screens() {
  const profile = useSession();
  const ready = !!profile?.ageOk && !!profile.name;
  const userId = profile?.id;
  const language = useLangChoice();
  const speaks = useLangReady();
  const [landing, setLanding] = useState(() => !!invitedBy && inPhoneBrowser());
  // Signing up first would lose the invitation, so it is opened again afterwards.
  const invite = useRef(invitedBy);
  const path = usePathname();
  useEffect(() => {
    if (!ready || landing || !invite.current) return;
    if (!path.startsWith('/add/')) router.push({ pathname: '/add/[code]', params: { code: invite.current } });
    invite.current = undefined;
  }, [ready, landing, path]);

  useOpenOnOverview(ready && !landing);

  useEffect(() => {
    if (!ready) return;
    registerForPush().catch(console.warn);
  }, [ready, userId]);

  // The tab is named in the chosen language; the router would leave the build's name there.
  useEffect(() => {
    document.title = t('DurstRadar');
  });

  // Not before the language is there: the question comes that early.
  useEffect(() => {
    if (!speaks) return;
    return watchForUpdate(() => confirm(t('Neue Version verfügbar'), t('Jetzt aktualisieren? Die Seite lädt dann neu.'), t('Aktualisieren'), loadUpdate));
  }, [speaks]);

  // Once the start is over and the network free.
  const started = profile !== undefined && speaks;
  useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => keepVersion().catch(console.warn), 3000);
    return () => clearTimeout(timer);
  }, [started]);

  if (profile === undefined || !speaks) return null;
  if (landing) return <InviteLanding onStay={() => setLanding(false)} />;
  // A switched account starts with fresh screens; titles are centred, in a corner they look lost.
  return (
    <View style={{ flex: 1 }}>
      <UpdateBar />
      {ready && <SpotWatch key={userId} />}
      {ready && <UploadWatch owner={userId!} />}
      {ready && <BadgeWatch key={`badges-${userId}`} />}
      <Stack key={`${userId}-${language}`} screenOptions={{ headerTitleAlign: 'center' }}>
        <Stack.Protected guard={!profile}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!!profile && !ready}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={ready}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="invite" options={{ title: t('Freund hinzufügen'), headerLeft: () => <Back parent="/friends" /> }} />
          <Stack.Screen name="meetup" options={{ title: t('Neue Verabredung'), headerLeft: () => <Back parent="/" /> }} />
          <Stack.Screen name="entry" options={{ title: t('Nachtragen'), headerLeft: () => <Back parent="/history" /> }} />
          <Stack.Screen name="friend/[id]" options={{ title: t('Verlauf'), headerLeft: () => <Back parent="/friends" /> }} />
          <Stack.Screen name="settings/[section]" options={{ title: t('Einstellungen'), headerLeft: () => <Back parent="/profile" /> }} />
          <Stack.Screen name="add/[code]" options={{ title: t('Freund hinzufügen'), headerLeft: () => <Back parent="/friends" /> }} />
        </Stack.Protected>
      </Stack>
    </View>
  );
}

keepAppFiles();

export default function Layout() {
  const { colors, dark } = useTheme();
  const base = dark ? DarkTheme : DefaultTheme;
  // The browser paints the page behind the app and the bar above it.
  useEffect(() => {
    rememberPalette(colors);
    // The page itself too: it got its colour before the app was there (public/index.html).
    document.documentElement.style.backgroundColor = colors.bg;
    document.body.style.backgroundColor = colors.bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg);
  }, [colors]);
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.bg, card: colors.bg, text: colors.text, border: colors.card, primary: colors.accent } }}>
      <SessionProvider>
        <Screens />
        <CropHost />
        <DialogHost />
      </SessionProvider>
    </ThemeProvider>
  );
}
