// SPDX-License-Identifier: GPL-3.0-or-later
// The servers the large pictures lie on, at a glance, like the relays.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { checkPictures, pictureReport } from '@/data';
import { adminKey, knownServers } from '@/data/relayChoice';
import { currentServers, KNOWN_SERVERS, probeServer } from '@/lib/blossom';
import { t } from '@/lib/i18n';
import { Button, Group, T, useColors } from '@/ui';
import { GREEN, Line, Next, RED, Swap } from './Servers';

export function PictureServers() {
  const c = useColors();
  const [now] = useState(currentServers);
  const [ms, setMs] = useState<Record<string, number | undefined>>({});
  const [report, setReport] = useState<Awaited<ReturnType<typeof pictureReport>>>();
  // Everybody may look; to do something takes the operator's key.
  const [operator, setOperator] = useState(() => !!adminKey());
  useEffect(() => {
    pictureReport().then(setReport);
    let gone = false;
    now.use.forEach((name) => probeServer(name).then((n) => { if (!gone) setMs((before) => ({ ...before, [name]: n })); }));
    return () => { gone = true; };
  }, [now]);
  if (!report) return null;
  const { mine, last } = report;
  const asked = now.use.every((name) => name in ms);
  return (
    <>
      <Group title={asked ? t('{n} von {total} erreichbar', { n: now.use.filter((name) => ms[name] !== undefined).length, total: now.use.length }) : t('Bildserver')} info={[t('Große Bilder passen nicht in eine Nachricht. Sie liegen auf mehreren Bildservern gleichzeitig, und nur deine Freunde bekommen die Adresse.'), ...(operator ? [t('„Prüfen und abgleichen“ sucht jedes deiner Bilder auf jedem Server und kopiert es dorthin, wo es fehlt.')] : [])]}>
        <Line label={t('Deine Bilder')} value={String(mine)} />
        <Line label={t('Davon nur auf einem Server')} value={last ? String(last.single) : '–'} bad={!!last?.single} />
        {!!last?.gone && <Line label={t('Nirgends mehr zu finden')} value={String(last.gone)} bad />}
        <Line label={t('Zuletzt verglichen')} value={last ? new Date(last.at).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–'} />
        {operator && <Button title={t('🔄 Prüfen und abgleichen')} onPress={async () => { await checkPictures(); setReport(await pictureReport()); }} />}
      </Group>
      <Group title={t('In Benutzung')} info={[t('Jedes Bild geht an alle. Der Standort ist aus der Adresse geschätzt.'), t('Nehmen es weniger als zwei an, geht es auch an die vorgemerkten, der Reihe nach.')]}>
        <View>
          {now.use.map((name, i) => {
            const down = name in ms && ms[name] === undefined;
            const state = last?.servers[name];
            return (
              <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.bg }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: down ? RED : name in ms ? GREEN : c.dim }} />
                <View style={{ flex: 1 }}>
                  <T>{name}</T>
                  <Text style={{ color: c.dim, fontSize: 13 }}>{t(KNOWN_SERVERS[name] ?? 'Standort unbekannt')}{state && !state.down ? ` · ${t('{n} von {total} Bildern', { n: state.held, total: last.total })}` : ''}</Text>
                </View>
                <Text style={{ color: down ? RED : c.dim, fontSize: 14 }}>{down ? t('Nicht erreichbar') : name in ms ? t('{n} ms', { n: ms[name]! }) : '…'}</Text>
              </View>
            );
          })}
        </View>
        <Next names={now.next} />
      </Group>
      <Swap
        info={[t('Hier tauschst du die Bildserver für alle aus, die die App benutzen. Die neue Liste wird mit dem Admin-Schlüssel unterschrieben.'), t('Ein entfernter Server bekommt keine neuen Bilder mehr, die alten werden dort weiter abgeholt. Jede App kopiert ihre eigenen Bilder auf die anderen. Zwei müssen immer bleiben.'), t('Zur Wahl stehen nur geprüfte Server, denn die App lädt Bilder von keiner anderen Adresse.')]}
        known={knownServers}
        places={KNOWN_SERVERS}
        now={now}
        probe={probeServer}
        change={(pictures) => ({ pictures })}
        onKey={setOperator}
      />
    </>
  );
}
