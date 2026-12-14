// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';

import { registerForPush } from '@/lib/device';
import { useLangChoice } from '@/lib/language';
import { useTheme } from '@/lib/theme';
import { SessionProvider, useSession } from '@/lib/session';
import { DialogHost } from '@/ui';

function Screens() {
  const profile = useSession();
  const ready = !!profile?.ageOk && !!profile.name;
  const userId = profile?.id;
  const language = useLangChoice();

  useEffect(() => {
    if (!ready) return;
    registerForPush().catch(console.warn);
  }, [ready, userId]);

  if (profile === undefined) return null;
  return (
    // A switched account starts with fresh screens; titles are centred, in a corner they look lost.
    <Stack key={`${userId}-${language}`} screenOptions={{ headerTitleAlign: 'center' }}>
      <Stack.Protected guard={!profile}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!!profile && !ready}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="invite" options={{ title: t('Freund hinzufügen') }} />
        <Stack.Screen name="entry" options={{ title: t('Nachtragen') }} />
        <Stack.Screen name="friend/[id]" options={{ title: t('Verlauf') }} />
        <Stack.Screen name="settings/[section]" options={{ title: t('Einstellungen') }} />
        <Stack.Screen name="add/[code]" options={{ title: t('Freund hinzufügen') }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function Layout() {
  const { colors, dark } = useTheme();
  const base = dark ? DarkTheme : DefaultTheme;
  // The browser paints the page behind the app and the bar above it.
  useEffect(() => {
    document.body.style.backgroundColor = colors.bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg);
  }, [colors]);
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.bg, card: colors.bg, text: colors.text, border: colors.card, primary: colors.accent } }}>
      <SessionProvider>
        <Screens />
        <DialogHost />
      </SessionProvider>
    </ThemeProvider>
  );
}
