// SPDX-License-Identifier: GPL-3.0-or-later
// The relays at a glance: is everything all right first, one line for each, and the details on tapping.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, refreshMs, RELAY_PLACES } from '@/data';
import type { RelayReport } from '@/data/types';
import { t } from '@/lib/i18n';
import { Button, Group, T, useColors } from '@/ui';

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
          <Text style={{ color: c.dim, fontSize: 13 }}>{t(RELAY_PLACES[relay.name] ?? 'Standort unbekannt')}{relay.readOnly ? ` · ${t('nur lesen')}` : ''}</Text>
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

export function Relays() {
  const [report, setReport] = useState<RelayReport>();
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
      <Group title={t('{n} von {total} erreichbar', { n: up, total: used.length })} info={[t('Relays sind die Briefkästen, über die alles verschlüsselt zu deinen Freunden kommt. Jede Nachricht geht an alle, und gelesen wird zuerst, was am schnellsten antwortet.'), t('„Prüfen“ fragt jedes Relay nach deinem ganzen Postfach und kopiert, was einem fehlt.')]}>
        <Line label={t('Nachrichten für dich')} value={String(report.messages)} />
        <Line label={t('Davon nur auf einem Relay')} value={String(report.single)} bad={report.single > 0} />
        <Line label={t('Warten auf den Versand')} value={String(report.waiting)} />
        <Button title={t('🔄 Prüfen')} onPress={async () => { await api.checkRelays(); await look(); }} />
      </Group>
      <Group title={t('In Benutzung')} info={t('Die Zeit zeigt, wie lange die letzte Antwort gedauert hat. Der Standort ist aus Adresse und Laufzeit geschätzt. Tippe auf ein Relay für Einzelheiten.')}>
        {list(used)}
      </Group>
      {old.length > 0 && (
        <Group title={t('Wird abgelöst')} info={t('Hierhin schreibt die App nichts mehr. Sie liest es noch mit, damit keine alte Nachricht verloren geht.')}>
          {list(old)}
        </Group>
      )}
    </>
  );
}
