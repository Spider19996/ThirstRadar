// SPDX-License-Identifier: GPL-3.0-or-later
// The servers the large pictures lie on, at a glance, like the relays.
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { checkPictures, pictureReport } from '@/data';
import { adminKey, allServers } from '@/data/relayChoice';
import { serverNameOf } from '@/data/relays';
import { currentServers, keepsPicture, KNOWN_SERVERS, probeServer } from '@/lib/blossom';
import { t } from '@/lib/i18n';
import { Button, Group } from '@/ui';
import { Line, Next, Server, Swap } from './Servers';

/** A small picture nobody has seen before, so that the server really has to store it. */
async function testPicture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  for (let i = 0; i < 64; i++) {
    pen.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`;
    pen.fillRect((i % 8) * 8, Math.floor(i / 8) * 8, 8, 8);
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
  return new Uint8Array(await blob!.arrayBuffer());
}
/** Takes a server only if it keeps our pictures. */
async function tryOut(typed: string) {
  const name = serverNameOf(typed);
  if (!name) throw new Error(t('Das ist keine Server-Adresse. Sie sieht so aus: https://bilder.beispiel.de'));
  if (allServers().includes(name)) throw new Error(t('Das steht schon in der Liste.'));
  if ((await probeServer(name)) === undefined) throw new Error(t('Dieser Server antwortet nicht.'));
  if (!(await keepsPicture(name, await testPicture()))) throw new Error(t('Dieser Server nimmt unsere Bilder nicht. Such dir einen anderen aus.'));
  return name;
}

export function PictureServers() {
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
      <Group title={t('In Benutzung')} info={[t('Jedes Bild geht an alle. Der Standort ist aus der Adresse geschätzt. Tippe auf einen Server für Einzelheiten.'), t('Nehmen es weniger als zwei an, geht es auch an die vorgemerkten, der Reihe nach.')]}>
        <View>
          {now.use.map((name, i) => {
            const down = name in ms && ms[name] === undefined;
            const state = last?.servers[name];
            const lacks = state && !state.down ? last.total - state.held - state.refused : 0;
            return (
              <Server key={name} name={name} about={t(KNOWN_SERVERS[name] ?? 'Standort unbekannt')} down={down} asked={name in ms} state={down ? t('Nicht erreichbar') : name in ms ? t('{n} ms', { n: ms[name]! }) : '…'} first={!i}>
                <Line label={t('Bilder')} value={state && !state.down ? t('{n} von {total}', { n: state.held, total: last.total }) : '–'} />
                {lacks > 0 && <Line label={t('Fehlen noch')} value={String(lacks)} bad />}
                {!!state?.refused && <Line label={t('Nimmt es nicht an')} value={String(state.refused)} />}
                {!!state?.reason && <Line label={t('Letzter Grund')} value={state.reason} />}
                {state?.down && <Line label={t('Beim letzten Vergleich')} value={t('Nicht erreichbar')} bad />}
              </Server>
            );
          })}
        </View>
        <Next names={now.next} />
      </Group>
      <Swap
        info={[t('Hier tauschst du die Bildserver für alle aus, die die App benutzen. Die neue Liste wird mit dem Admin-Schlüssel unterschrieben.'), t('Ein entfernter Server bekommt keine neuen Bilder mehr, die alten werden dort weiter abgeholt. Jede App kopiert ihre eigenen Bilder auf die anderen. Zwei müssen immer bleiben.'), t('Einen eigenen Server probiert die App vorher mit einem kleinen bunten Testbild aus. Es bleibt dort liegen.')]}
        known={allServers()}
        places={KNOWN_SERVERS}
        now={now}
        probe={probeServer}
        change={(pictures) => ({ pictures })}
        add={tryOut}
        example={t('Eigener Bildserver (https://…)')}
        onKey={setOperator}
      />
    </>
  );
}
