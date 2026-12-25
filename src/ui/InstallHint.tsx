// SPDX-License-Identifier: GPL-3.0-or-later
// Points to the two steps notifications need: a card on the overview and, once that is closed, a thin red strip above every tab.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';

import { askForNotifications } from '@/lib/device';
import { t } from '@/lib/i18n';
import { onPushAllowed, webPushAllowed, webPushPossible } from '@/lib/webPush';
import { Button, Card, showError, T, useColors } from '.';

const iosInBrowser = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone;

/** Unknown until storage has answered, so that a closed card does not flash up at the start. */
let closed: boolean | undefined;
const listeners = new Set<() => void>();
const apply = (value: boolean) => {
  closed = value;
  listeners.forEach((l) => l());
};
AsyncStorage.getItem('notifyHintClosed').then((v) => apply(!!v), () => apply(false));

const close = () => {
  apply(true);
  AsyncStorage.setItem('notifyHintClosed', '1').catch(console.warn);
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  const stop = onPushAllowed(l);
  return () => {
    listeners.delete(l);
    stop();
  };
};
const shown = () => {
  if (closed === undefined || (!iosInBrowser() && (!webPushPossible() || webPushAllowed()))) return null;
  return closed ? 'strip' : 'card';
};
const useHint = () => useSyncExternalStore(subscribe, shown, () => null);

export function InstallHint() {
  const colors = useColors();
  if (useHint() !== 'card') return null;
  const ios = iosInBrowser();
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T>{ios ? t('Auf dem iPhone: in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen. Nur so kommen Benachrichtigungen an.') : t('Erfahre sofort, wenn Freunde unterwegs sind.')}</T>
        </View>
        <Pressable testID="notify-hint-close" accessibilityRole="button" accessibilityLabel={t('Schließen')} hitSlop={12} onPress={close}>
          <Text style={{ color: colors.dim, fontSize: 20, lineHeight: 22 }}>✕</Text>
        </Pressable>
      </View>
      {!ios && <Button title={t('Benachrichtigungen erlauben')} onPress={askForNotifications} />}
    </Card>
  );
}

/** What is left of the card once it is closed; it goes away when notifications are allowed. */
export function NotifyStrip() {
  if (useHint() !== 'strip') return null;
  return (
    <Pressable
      testID="notify-strip"
      accessibilityRole="button"
      onPress={() => {
        // An iPhone's browser cannot ask; the settings say what to do there.
        if (iosInBrowser()) router.push({ pathname: '/settings/[section]', params: { section: 'notify' } });
        else askForNotifications().catch(showError);
      }}
      style={{ backgroundColor: '#ef4444', padding: 4 }}>
      <Text style={{ color: '#fff', textAlign: 'center', fontWeight: '700' }}>{t('🔕 Benachrichtigungen sind aus: zum Erlauben tippen')}</Text>
    </Pressable>
  );
}
