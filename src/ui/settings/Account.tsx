// SPDX-License-Identifier: GPL-3.0-or-later
// Backup, devices, signing out and deleting.
import { t } from '@/lib/i18n';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { addAccount, api, listAccounts, switchAccount } from '@/data';
import { useSession } from '@/lib/session';
import { Button, confirm, Group, notice } from '@/ui';
import { downloadKey } from '@/lib/passwords';
import { downloadBackup, pickBackup, restoreBackup } from '@/lib/backup';
import { LinkDevice } from '@/ui/Devices';

export function Backup() {
  const me = useSession()!;
  const [backup, setBackup] = useState<string | null>(null);
  useEffect(() => {
    api.backupKey().then(setBackup);
  }, [me.id]);
  return (
    <>
      <Group title={t('Konto sichern')} info={t('Nur mit diesem Schlüssel kommst du wieder in dein Konto. Wer ihn hat, ist du. Niemand kann ihn zurücksetzen.')}>
        {backup && (
          <>
            <Button title={t('⬇️ Schlüsseldatei herunterladen')} onPress={() => downloadKey(me.name, backup)} />
            <Button
              title={t('📋 Schlüssel kopieren')}
              secondary
              onPress={async () => {
                await Clipboard.setStringAsync(backup);
                notice(t('Kopiert. Füge ihn in deinem Passwortmanager als neues Passwort ein.'));
              }}
            />
          </>
        )}
      </Group>
      <Group title={t('Alles auf diesem Gerät sichern')} info={t('Eine Datei mit allen Daten dieses Geräts: Konten samt Schlüssel, Verlauf, Orte und Einstellungen. Sie bleibt bei dir und wird nirgends hochgeladen. Wer die Datei hat, ist du: bewahre sie sicher auf.')}>
        <Button title={t('⬇️ Sicherung herunterladen')} onPress={downloadBackup} />
        <Button
          title={t('⬆️ Sicherung wiederherstellen')}
          secondary
          onPress={async () => {
            const data = await pickBackup();
            confirm(t('Sicherung wiederherstellen?'), t('Alles auf diesem Gerät wird durch den Stand der Datei ersetzt. Die App lädt danach neu.'), t('Wiederherstellen'), () => restoreBackup(data));
          }}
        />
      </Group>
    </>
  );
}

export function Devices() {
  return (
    <>
      <LinkDevice />
      <Accounts />
    </>
  );
}

export function Leave() {
  return (
    <Group title={t('Abmelden und löschen')} info={t('Abmelden entfernt dein Konto von diesem Gerät. Mit deinem Schlüssel kommst du wieder hinein, also sichere ihn vorher. Löschen trägt dich auch bei deinen Freunden aus.')}>
      <Button title={t('Abmelden')} secondary onPress={() => confirm(t('Abmelden?'), t('Ohne gesicherten Schlüssel ist dein Konto danach weg.'), t('Abmelden'), () => api.signOut())} />
      <Button title={t('Konto löschen')} danger onPress={() => confirm(t('Konto löschen?'), t('Es wird auf diesem Handy gelöscht und bei deinen Freunden ausgetragen.'), t('Endgültig löschen'), () => api.deleteAccount())} />
    </Group>
  );
}

function Accounts() {
  const [list, setList] = useState<Awaited<ReturnType<typeof listAccounts>>>([]);
  useEffect(() => {
    listAccounts().then(setList);
  }, []);
  const change = async (action: () => Promise<void>) => {
    if (router.canDismiss()) router.dismissAll();
    await action();
  };
  return (
    <Group title={t('Konten auf diesem Gerät')} info={t('Jedes hat eigene Freunde und einen eigenen Verlauf. Benachrichtigungen kommen für alle.')}>
      {list.map((a) => (
        <Button key={a.id} title={a.name ?? t('Ohne Namen')} secondary selected={a.active} onPress={() => (a.active ? undefined : change(() => switchAccount(a.id)))} />
      ))}
      <Button title={t('＋ Weiteres Konto')} secondary onPress={() => change(addAccount)} />
    </Group>
  );
}
