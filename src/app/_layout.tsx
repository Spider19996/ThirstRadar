// SPDX-License-Identifier: GPL-3.0-or-later
// Defines the background task early, so Android can wake the app for it.
import '@/lib/autoEnd';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { registerForPush } from '@/lib/device';
import { SessionProvider, useSession } from '@/lib/session';
import { DialogHost } from '@/ui';

function Screens() {
  const profile = useSession();
  const ready = !!profile?.ageOk && !!profile.name;
  const userId = profile?.id;

  useEffect(() => {
    if (ready) registerForPush().catch(console.warn);
  }, [ready, userId]);

  if (profile === undefined) return null;
  return (
    <Stack>
      <Stack.Protected guard={!profile}>
        <Stack.Screen name="sign-in" options={{ title: 'Anmelden' }} />
      </Stack.Protected>
      <Stack.Protected guard={!!profile && !ready}>
        <Stack.Screen name="onboarding" options={{ title: 'Willkommen' }} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="invite" options={{ title: 'Freund hinzufügen' }} />
        <Stack.Screen name="entry" options={{ title: 'Nachtragen' }} />
        <Stack.Screen name="friend/[id]" options={{ title: 'Verlauf' }} />
        <Stack.Screen name="settings/[section]" options={{ title: 'Einstellungen' }} />
        <Stack.Screen name="add/[code]" options={{ title: 'Freund hinzufügen' }} />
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
