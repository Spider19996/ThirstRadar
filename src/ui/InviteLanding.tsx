// SPDX-License-Identifier: GPL-3.0-or-later
// An invite link always opens in the browser; iPhones cannot hand it to the home screen app, which
// also keeps its own storage. So the browser offers to take the code over there.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';

import { t } from '@/lib/i18n';
import { Button, Screen, T } from '.';

export const invitedBy = window.location.pathname.match(/\/add\/([\w.]+)/)?.[1];

export const inPhoneBrowser = () =>
  /Android|iPad|iPhone|iPod/.test(navigator.userAgent) &&
  !(navigator as { standalone?: boolean }).standalone &&
  !window.matchMedia('(display-mode: standalone)').matches;

export function InviteLanding({ onStay }: { onStay: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Screen>
      <T big>{t('Du wurdest eingeladen')}</T>
      <T>{t('Hast du DurstRadar schon auf dem Home-Bildschirm? Dann kopiere die Einladung, öffne dort „Freunde“ → „Freund hinzufügen“ und tippe auf „Einfügen und senden“.')}</T>
      <Button
        title={copied ? t('✓ Kopiert, jetzt die App öffnen') : t('📋 Einladung kopieren')}
        onPress={async () => {
          await Clipboard.setStringAsync(window.location.href);
          setCopied(true);
        }}
      />
      <Button title={t('Hier im Browser weitermachen')} secondary onPress={onStay} />
    </Screen>
  );
}
