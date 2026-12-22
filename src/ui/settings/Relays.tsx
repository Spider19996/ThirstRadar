// SPDX-License-Identifier: GPL-3.0-or-later
// The relays at a glance: is everything all right first, one line for each, and the details on tapping.
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api, refreshMs, relayChoice } from '@/data';
import { adminKey, allRelays, changeRelays } from '@/data/relayChoice';
import { keeps, KNOWN_RELAYS, nameOf, probe, urlOf } from '@/data/relays';
import type { RelayReport } from '@/data/types';
import { t } from '@/lib/i18n';
import { Button, confirm, Group, T } from '@/ui';
import { Line, Next, Server, Swap, time } from './Servers';

function Relay({ relay, total, first, onDrop }: { relay: RelayReport['relays'][number]; total: number; first: boolean; onDrop?: () => unknown }) {
  const down = relay.downSince !== undefined;
  const state = down ? t('Nicht erreichbar') : relay.ms === undefined ? t('Noch nicht gefragt') : t('{n} ms', { n: relay.ms });
  const about = relay.readOnly
    ? relay.until ? t('alles kopiert, fällt am {date} weg', { date: new Date(relay.until).toLocaleDateString([], { day: '2-digit', month: '2-digit' }) }) : t('nur lesen')
    : relayChoice.standIns.includes(relay.name) ? t('springt gerade ein') : '';
  return (
    <Server name={relay.name} about={[t(KNOWN_RELAYS[relay.name] ?? 'Standort unbekannt'), about].filter(Boolean).join(' · ')} down={down} asked={relay.ms !== undefined} state={state} first={first}>
      {down && <Line label={t('Antwortet nicht seit')} value={time(relay.downSince!)} bad />}
      <Line label={t('Live-Verbindung')} value={relay.connected ? t('steht') : t('getrennt')} />
      <Line label={t('Nachrichten')} value={relay.held === undefined ? '–' : t('{n} von {total}', { n: relay.held, total })} />
      {!!relay.missing && !relay.readOnly && <Line label={t('Fehlen noch')} value={String(relay.missing)} bad />}
      {!!relay.refused && <Line label={t('Nimmt es nicht an')} value={String(relay.refused)} />}
      {!relay.readOnly && !!relay.reason && (!!relay.missing || !!relay.refused) && <Line label={t('Letzter Grund')} value={relay.reason} />}
      {!!relay.left && <Line label={t('Noch nicht sicher kopiert')} value={String(relay.left)} bad />}
      <Line label={t('Zuletzt ganz gelesen')} value={relay.listedAt ? time(relay.listedAt) : '–'} />
      {onDrop && relay.readOnly && <UseAgain name={relay.name} />}
      {onDrop && relay.readOnly && (relay.until && !relay.left
        ? <Button title={t('Jetzt entfernen')} secondary onPress={() => confirm(t('{name} jetzt entfernen?', { name: relay.name }), t('Alles von dort liegt schon auf den anderen Relays. Nur wenn ein Freund noch eine alte App-Version hat und etwas allein dorthin schickt, kommt es auf diesem Gerät nicht mehr an.'), t('Jetzt entfernen'), async () => {
            if (!(await api.dropRelay(relay.name))) throw new Error(t('Dort liegt noch etwas, das den anderen fehlt. Drück erst „Prüfen und abgleichen“.'));
            await onDrop();
          })} />
        : <T dim>{t('Entfernen geht, sobald alles kopiert ist. Drück dafür oben „Prüfen und abgleichen“.')}</T>)}
    </Server>
  );
}

const reach = (name: string) => probe(urlOf(name));
/** Takes a relay only if it keeps our kind of message. */
async function tryOut(typed: string) {
  const name = nameOf(typed);
  if (!name) throw new Error(t('Das ist keine Relay-Adresse. Sie sieht so aus: wss://relay.beispiel.de'));
  if (allRelays().includes(name)) throw new Error(t('Das steht schon in der Liste.'));
  await mustWork(name);
  return name;
}
async function mustWork(name: string) {
  if ((await reach(name)) === undefined) throw new Error(t('Dieses Relay antwortet nicht.'));
  if (!(await keeps(urlOf(name)))) throw new Error(t('Dieses Relay speichert unsere Nachrichten nicht. Such dir ein anderes aus.'));
}

/** Puts one that was replaced back in use for everybody, if it still works. */
const UseAgain = ({ name }: { name: string }) => (
  <Button title={t('Wieder benutzen')} secondary onPress={async () => {
    await mustWork(name);
    confirm(t('Für alle ändern?'), [`＋ ${name}`, '', t('Das gilt für alle, die die App benutzen. Du kannst es jederzeit wieder ändern.')].join('\n'), t('Für alle übernehmen'), async () => {
      const key = adminKey();
      if (!key) throw new Error(t('Das ist nicht der Admin-Schlüssel.'));
      if (!(await changeRelays({ use: [...new Set([...relayChoice.list.use, name])] }, key))) throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
      location.reload();
    });
  }} />
);

export function Relays() {
  const [report, setReport] = useState<RelayReport>();
  // Everybody may look; to do something takes the operator's key.
  const [operator, setOperator] = useState(() => !!adminKey());
  const look = () => api.relayReport().then(setReport);
  useEffect(() => {
    look();
    const timer = setInterval(look, refreshMs);
    return () => clearInterval(timer);
  }, []);
  if (!report) return null;
  const used = report.relays.filter((r) => !r.readOnly);
  const old = report.relays.filter((r) => r.readOnly);
  const up = used.filter((r) => r.downSince === undefined).length;
  const list = (relays: typeof used) => <View>{relays.map((r, i) => <Relay key={r.name} relay={r} total={report.messages} first={!i} onDrop={operator ? look : undefined} />)}</View>;
  return (
    <>
      <Group title={t('{n} von {total} erreichbar', { n: up, total: used.length })} info={[t('Relays sind die Briefkästen, über die alles verschlüsselt zu deinen Freunden kommt. Jede Nachricht geht an alle, und gelesen wird zuerst, was am schnellsten antwortet.'), ...(operator ? [t('„Prüfen und abgleichen“ fragt jedes Relay nach deinem ganzen Postfach und kopiert, was einem fehlt.')] : [])]}>
        <Line label={t('Nachrichten für dich')} value={String(report.messages)} />
        <Line label={t('Davon nur auf einem Relay')} value={String(report.single)} bad={report.single > 0} />
        <Line label={t('Warten auf den Versand')} value={String(report.waiting)} />
        {operator && <Button title={t('🔄 Prüfen und abgleichen')} onPress={async () => {
          // It can take a minute, so the numbers move along.
          const timer = setInterval(look, 1000);
          await api.checkRelays().finally(() => clearInterval(timer));
          await look();
        }} />}
      </Group>
      <Group title={t('In Benutzung')} info={[t('Die Zeit zeigt, wie lange die letzte Antwort gedauert hat. Der Standort ist aus Adresse und Laufzeit geschätzt. Tippe auf ein Relay für Einzelheiten.'), t('Ist eins drei Tage lang weg, nimmt die App von selbst das erste vorgemerkte dazu, bis es wieder da ist.')]}>
        {list(used)}
        <Next names={relayChoice.list.next} />
      </Group>
      {old.length > 0 && (
        <Group title={t('Wird abgelöst')} info={t('Hierhin schreibt die App nichts mehr. Sie liest es noch, bis alles von dort auf den anderen liegt, und zwei Wochen darüber hinaus. Dann fällt es von selbst weg.')}>
          {list(old)}
        </Group>
      )}
      {operator && report.dropped.length > 0 && (
        <Group title={t('Entfernte Relays')} info={t('Diese Relays liest die App auf diesem Gerät nicht mehr. „Wieder lesen“ macht das nur hier rückgängig. „Wieder benutzen“ nimmt ein Relay für alle wieder dazu.')}>
          <View>
            {report.dropped.map((name, i) => (
              <Server key={name} name={name} about={t(KNOWN_RELAYS[name] ?? 'Standort unbekannt')} down={false} asked={false} state="" first={!i}>
                <UseAgain name={name} />
                <Button title={t('Wieder lesen')} secondary onPress={async () => {
                  await api.readRelay(name);
                  await look();
                  // What came in there meanwhile is fetched in the background.
                  api.checkRelays().then(look, console.warn);
                }} />
              </Server>
            ))}
          </View>
        </Group>
      )}
      <Swap
        info={[t('Hier tauschst du Relays für alle aus, die die App benutzen. Die neue Liste wird mit dem Admin-Schlüssel unterschrieben, und jede App übernimmt sie beim nächsten Start.'), t('Ein entferntes Relay bekommt nichts Neues mehr. Was nur dort liegt, kopieren die Apps auf die anderen. Zwei Wochen danach lesen sie es nicht mehr. Zwei müssen immer bleiben.')]}
        known={allRelays().filter((name) => name !== 'relay.primal.net')}
        places={KNOWN_RELAYS}
        now={relayChoice.list}
        probe={reach}
        change={(chosen) => chosen}
        add={tryOut}
        example={t('Eigenes Relay (wss://…)')}
        onKey={setOperator}
      />
    </>
  );
}
