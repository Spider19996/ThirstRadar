// SPDX-License-Identifier: GPL-3.0-or-later
// Points to the two steps notifications need.
import { useState } from 'react';

import { askForNotifications } from '@/lib/device';
import { t } from '@/lib/i18n';
import { webPushAllowed, webPushPossible } from '@/lib/webPush';
import { Button, Card, T } from '.';

const iosInBrowser = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone;

export function InstallHint() {
  const [done, setDone] = useState(false);
  if (done) return null;
  if (iosInBrowser())
    return (
      <Card>
        <T>{t('Auf dem iPhone: in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen. Nur so kommen Benachrichtigungen an.')}</T>
      </Card>
    );
  if (!webPushPossible() || webPushAllowed()) return null;
  return (
    <Card>
      <T>{t('Erfahre sofort, wenn Freunde unterwegs sind.')}</T>
      <Button
        title={t('Benachrichtigungen erlauben')}
        onPress={async () => {
          await askForNotifications();
          setDone(true);
        }}
      />
    </Card>
  );
}
