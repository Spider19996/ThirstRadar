// SPDX-License-Identifier: GPL-3.0-or-later
// Defines the background task early, so Android can wake the app for it.
import { t } from '@/lib/i18n';
import * as autoEnd from '@/lib/autoEnd';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { AppState, useColorScheme } from 'react-native';

import { startBackgroundCheck } from '@/lib/background';
import { registerForPush } from '@/lib/device';
import { useLangChoice } from '@/lib/language';
import { SessionProvider, useSession } from '@/lib/session';
import { DialogHost, showError } from '@/ui';

function Screens() {
  const profile = useSession();
  const ready = !!profile?.ageOk && !!profile.name;
  const userId = profile?.id;
  const language = useLangChoice();

  useEffect(() => {
    if (!ready) return;
    registerForPush().catch(console.warn);
    startBackgroundCheck().catch(console.warn);
  }, [ready, userId]);

  // The permission can be taken away at any time: look again whenever the app comes to the front.
  useEffect(() => {
    if (!ready) return;
    const check = () => autoEnd.verify().catch(showError);
    check();
    const listener = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => listener.remove();
  }, [ready]);

  if (profile === undefined) return null;
  return (
    // A switched account starts with fresh screens.
    <Stack key={`${userId}-${language}`}>
      <Stack.Protected guard={!profile}>
        <Stack.Screen name="sign-in" options={{ title: t('Anmelden') }} />
      </Stack.Protected>
      <Stack.Protected guard={!!profile && !ready}>
        <Stack.Screen name="onboarding" options={{ title: t('Willkommen') }} />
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
  return (
    <ThemeProvider value={useColorScheme() === 'dark' ? DarkTheme : DefaultTheme}>
      <SessionProvider>
        <Screens />
        <DialogHost />
      </SessionProvider>
    </ThemeProvider>
  );
}
