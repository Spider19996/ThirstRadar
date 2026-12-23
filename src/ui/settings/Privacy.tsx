// SPDX-License-Identifier: GPL-3.0-or-later
// What friends see, and for how long.
import { t } from '@/lib/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { api } from '@/data';
import { useSession } from '@/lib/session';
import { Choices, Group, Toggle } from '@/ui';

/** One question with its answers in plain sight: how long something stays. */
function Duration({ setting, fallback, title, text, choices }: { setting: string; fallback: number; title: string; text: string; choices: number[] }) {
  const [hours, setHours] = useState(fallback);
  useEffect(() => {
    AsyncStorage.getItem(setting).then((h) => h && setHours(Number(h)));
  }, [setting]);
  return (
    <Group title={title} info={text}>
      <Choices
        value={hours}
        options={choices.map((h) => [h, t('{n} Std.', { n: h })])}
        onChange={async (h) => {
          setHours(h);
          await AsyncStorage.setItem(setting, String(h));
        }}
      />
    </Group>
  );
}

export function Privacy() {
  const me = useSession()!;
  return (
    <>
      <Duration setting="visibleHours" fallback={2} choices={[1, 2, 4, 8]} title={t('Wie lange sehen Freunde deinen Check-in?')} text={t('Danach verschwindet er bei ihnen von selbst.')} />
      <Duration setting="moodHours" fallback={4} choices={[2, 4, 8, 24]} title={t('Wie lange bleibt deine Stimmung stehen?')} text={t('Danach wird sie von selbst entfernt.')} />
      <Group title={t('Dürfen Freunde deinen Verlauf sehen?')} info={t('Freunde sehen deine letzten 50 Einträge mit Getränk, Zeit, Ort und wer dabei war. Genannt wird dort nur, wer seinen eigenen Verlauf teilt und auch mit ihnen befreundet ist. Schaltest du das ab, wird die Liste auch bei ihnen geleert.')}>
        <Toggle label={t('Freunde sehen meinen Verlauf')} on={me.shareHistory} onPress={() => api.setShareHistory(!me.shareHistory)} />
      </Group>
      <Group title={t('Einladungscode')} info={t('Normalerweise gilt ein Code für eine Anfrage, danach entsteht ein neuer.')}>
        <Toggle label={t('Nach jeder Anfrage neuer Code')} on={!me.keepCode} onPress={() => api.setKeepCode(!me.keepCode)} />
      </Group>
    </>
  );
}
