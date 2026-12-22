// SPDX-License-Identifier: GPL-3.0-or-later
// The relays at a glance: is everything all right first, one line for each, and the details on tapping.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, refreshMs, relayChoice } from '@/data';
import { adminKey, changeRelays, keepAdminKey } from '@/data/relayChoice';
import { KNOWN_RELAYS, MIN_RELAYS, probe, urlOf } from '@/data/relays';
import type { RelayReport } from '@/data/types';
import { t } from '@/lib/i18n';
import { Button, Chip, confirm, Group, Input, notice, T, useColors } from '@/ui';

const RED = '#ef4444';
const GREEN = '#22c55e';
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** What it is on the left, how it stands on the right. */
function Line({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ color: c.dim, fontSize: 14, flexShrink: 1 }}>{label}</Text>
      <Text style={{ color: bad ? RED : c.text, fontSize: 14, fontWeight: '600', textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

function Relay({ relay, total, first }: { relay: RelayReport['relays'][number]; total: number; first: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const down = relay.downSince !== undefined;
  const state = down ? t('Nicht erreichbar') : relay.ms === undefined ? t('Noch nicht gefragt') : t('{n} ms', { n: relay.ms });
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.bg }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: down ? RED : relay.ms === undefined ? c.dim : GREEN }} />
        <View style={{ flex: 1 }}>
          <T>{relay.name}</T>
          <Text style={{ color: c.dim, fontSize: 13 }}>{t(KNOWN_RELAYS[relay.name] ?? 'Standort unbekannt')}{relay.readOnly ? ` · ${t('nur lesen')}` : ''}</Text>
        </View>
        <Text style={{ color: down ? RED : c.dim, fontSize: 14 }}>{state}</Text>
        <Text style={{ color: c.dim, fontSize: 16 }}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && (
        <View style={{ gap: 6, paddingLeft: 20, paddingBottom: 12 }}>
          {down && <Line label={t('Antwortet nicht seit')} value={time(relay.downSince!)} bad />}
          <Line label={t('Live-Verbindung')} value={relay.connected ? t('steht') : t('getrennt')} />
          <Line label={t('Nachrichten')} value={relay.held === undefined ? '–' : t('{n} von {total}', { n: relay.held, total })} />
          {!!relay.missing && !relay.readOnly && <Line label={t('Fehlen noch')} value={String(relay.missing)} bad />}
          {!!relay.refused && <Line label={t('Nimmt es nicht an')} value={String(relay.refused)} />}
          <Line label={t('Zuletzt ganz gelesen')} value={relay.listedAt ? time(relay.listedAt) : '–'} />
        </View>
      )}
    </View>
  );
}

/** Changes the relays for everybody who uses the app. Needs the operator's key, which stays on this device. */
function Swap({ down, onKey }: { down: string[]; onKey: (has: boolean) => void }) {
  const c = useColors();
  const now = relayChoice.list.use;
  const [key, setKey] = useState(() => adminKey());
  const [typed, setTyped] = useState('');
  const [use, setUse] = useState(now);
  const [ms, setMs] = useState<Record<string, number | undefined>>({});
  useEffect(() => {
    if (!key) return;
    let gone = false;
    // One after the other, so that they do not slow each other down.
    (async () => {
      for (const name of relayChoice.known) {
        const n = await probe(urlOf(name));
        if (gone) return;
        setMs((all) => ({ ...all, [name]: n }));
      }
    })();
    return () => { gone = true; };
  }, [key]);
  const info = [t('Hier tauschst du Relays für alle aus, die die App benutzen. Die neue Liste wird mit dem Admin-Schlüssel unterschrieben, und jede App übernimmt sie beim nächsten Start.'), t('Ein entferntes Relay bekommt nichts Neues mehr, wird aber noch gut ein Jahr mitgelesen. Was nur dort liegt, kopieren die Apps auf die anderen. Zwei müssen immer bleiben.')];
  if (!key)
    return (
      <Group title={t('Für alle austauschen')} info={info}>
        <Input value={typed} onChangeText={setTyped} placeholder={t('Admin-Schlüssel (nsec1…)')} secureTextEntry autoCapitalize="none" autoCorrect={false} />
        <Button title={t('Freischalten')} secondary onPress={() => {
          const good = adminKey(typed);
          if (!good) throw new Error(t('Das ist nicht der Admin-Schlüssel.'));
          keepAdminKey(typed);
          setTyped('');
          setKey(good);
          onKey(true);
        }} />
      </Group>
    );
  const added = use.filter((name) => !now.includes(name));
  const removed = now.filter((name) => !use.includes(name));
  const reached = use.filter((name) => ms[name] !== undefined && !down.includes(name)).length;
  const toggle = (name: string) => {
    if (!use.includes(name)) setUse([...use, name]);
    else if (use.length > MIN_RELAYS) setUse(use.filter((other) => other !== name));
    else notice(t('Zwei müssen bleiben. Nimm erst ein anderes dazu.'));
  };
  return (
    <Group title={t('Für alle austauschen')} info={info}>
      <View>
        {relayChoice.known.map((name, i) => {
          const on = use.includes(name);
          const asked = name in ms;
          return (
            <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.bg }}>
              <View style={{ flex: 1 }}>
                <T dim={!on}>{name}</T>
                <Text style={{ color: asked && ms[name] === undefined ? RED : c.dim, fontSize: 13 }}>
                  {`${t(KNOWN_RELAYS[name] ?? 'Standort unbekannt')} · ${!asked ? '…' : ms[name] === undefined ? t('Nicht erreichbar') : t('{n} ms', { n: ms[name]! })}`}
                </Text>
              </View>
              <Chip label={on ? t('In Benutzung') : t('Ersatz')} selected={on} onPress={() => toggle(name)} />
            </View>
          );
        })}
      </View>
      {added.length + removed.length > 0 && (
        <>
          {added.map((name) => <T key={name}>{`＋ ${name}`}</T>)}
          {removed.map((name) => <T key={name}>{`− ${name}`}</T>)}
          <Button title={t('Für alle übernehmen')} onPress={() => {
            if (reached < MIN_RELAYS) throw new Error(t('Von deiner Auswahl sind gerade keine zwei erreichbar.'));
            confirm(t('Relays für alle ändern?'), [...added.map((name) => `＋ ${name}`), ...removed.map((name) => `− ${name}`), '', t('Das gilt für alle, die die App benutzen. Du kannst es jederzeit wieder ändern.')].join('\n'), t('Für alle übernehmen'), async () => {
              const taken = await changeRelays(use, key);
              if (!taken) throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
              location.reload();
            });
          }} />
          <Button title={t('Verwerfen')} secondary onPress={() => setUse(now)} />
        </>
      )}
      {added.length + removed.length === 0 && (
        <Button title={t('Bei allen kopieren')} secondary onPress={() =>
          confirm(t('Bei allen kopieren?'), t('Jede App vergleicht beim nächsten Öffnen ihr Postfach auf allen Relays und kopiert, was einem fehlt. Das geht im Hintergrund und braucht bei jedem etwas Datenvolumen.'), t('Bei allen kopieren'), async () => {
            const taken = await changeRelays(undefined, key);
            if (!taken) throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
            notice(t('Abgeschickt. Jede App macht es, sobald sie geöffnet wird.'));
          })
        } />
      )}
      <Button title={t('Admin-Schlüssel von diesem Gerät entfernen')} secondary onPress={() => { keepAdminKey(); setKey(undefined); setUse(now); onKey(false); }} />
    </Group>
  );
}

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
  const list = (relays: typeof used) => <View>{relays.map((r, i) => <Relay key={r.name} relay={r} total={report.messages} first={!i} />)}</View>;
  return (
    <>
      <Group title={t('{n} von {total} erreichbar', { n: up, total: used.length })} info={[t('Relays sind die Briefkästen, über die alles verschlüsselt zu deinen Freunden kommt. Jede Nachricht geht an alle, und gelesen wird zuerst, was am schnellsten antwortet.'), ...(operator ? [t('„Prüfen und abgleichen“ fragt jedes Relay nach deinem ganzen Postfach und kopiert, was einem fehlt.')] : [])]}>
        <Line label={t('Nachrichten für dich')} value={String(report.messages)} />
        <Line label={t('Davon nur auf einem Relay')} value={String(report.single)} bad={report.single > 0} />
        <Line label={t('Warten auf den Versand')} value={String(report.waiting)} />
        {operator && <Button title={t('🔄 Prüfen und abgleichen')} onPress={async () => { await api.checkRelays(); await look(); }} />}
      </Group>
      <Group title={t('In Benutzung')} info={t('Die Zeit zeigt, wie lange die letzte Antwort gedauert hat. Der Standort ist aus Adresse und Laufzeit geschätzt. Tippe auf ein Relay für Einzelheiten.')}>
        {list(used)}
      </Group>
      {old.length > 0 && (
        <Group title={t('Wird abgelöst')} info={t('Hierhin schreibt die App nichts mehr. Sie liest es noch mit, damit keine alte Nachricht verloren geht.')}>
          {list(old)}
        </Group>
      )}
      <Swap onKey={setOperator} down={used.filter((r) => r.downSince !== undefined).map((r) => r.name)} />
    </>
  );
}
