// SPDX-License-Identifier: GPL-3.0-or-later
// Looking for errors: the log for a long test (what went wrong, how often and when), and showing them on the screen.
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { clearLog, errorLog, isLogging, logText, setLogging, type Entry, type Kind } from '@/lib/errorLog';
import { t } from '@/lib/i18n';
import { DEBUG_KEY } from '@/lib/oldBrowsers';
import { Button, Choices, confirm, Group, notice, T, Toggle, useColors } from '@/ui';
import { Line } from './Servers';

const ICONS: Record<Kind, string> = { error: '🔴', warning: '🟡', network: '📡' };
const when = (at: number) => new Date(at).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function Row({ entry, first }: { entry: Entry; first: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.bg }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10 }}>
        <Text style={{ fontSize: 14 }}>{ICONS[entry.kind]}</Text>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={open ? undefined : 2} style={{ color: c.text, fontSize: 14, overflowWrap: 'anywhere' } as object}>{entry.text}</Text>
          <Text style={{ color: c.dim, fontSize: 13 }}>{when(entry.last)}</Text>
        </View>
        <Text style={{ color: c.dim, fontSize: 14, fontWeight: '600' }}>{`${entry.count}×`}</Text>
        <Text style={{ color: c.dim, fontSize: 16 }}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && (
        <View style={{ gap: 6, paddingLeft: 24, paddingBottom: 12 }}>
          <Line label={t('Zum ersten Mal')} value={when(entry.first)} />
          <Line label={t('Auf der Seite')} value={entry.page} />
          {!!entry.stack && <Text selectable style={{ color: c.dim, fontSize: 12, fontFamily: 'monospace', overflowWrap: 'anywhere' } as object}>{entry.stack}</Text>}
        </View>
      )}
    </View>
  );
}

export function Errors() {
  const debugView = !!localStorage.getItem(DEBUG_KEY);
  const [on, setOn] = useState(isLogging);
  const [log, setLog] = useState(errorLog);
  const [kind, setKind] = useState<Kind | ''>('');
  useEffect(() => {
    const timer = setInterval(() => setLog(errorLog()), 3000);
    return () => clearInterval(timer);
  }, []);
  const entries = log?.entries ?? [];
  const sum = (of: Kind) => entries.filter((e) => e.kind === of).reduce((n, e) => n + e.count, 0);
  const shown = entries.filter((e) => !kind || e.kind === kind);
  return (
    <>
      <Group title={t('Fehleranzeige')} info={t('Zeigt Fehler und jedes Antippen unten auf dem Bildschirm, für einen Screenshot. Die Seite lädt dabei neu.')}>
        <Toggle label={t('Fehler anzeigen')} on={debugView} onPress={() => {
          if (debugView) localStorage.removeItem(DEBUG_KEY);
          else localStorage.setItem(DEBUG_KEY, '1');
          location.reload();
        }} />
      </Group>
      <Group title={t('Fehlerprotokoll')} info={[t('Schreibt Fehler, Warnungen und fehlgeschlagene Verbindungen mit, auch über Tage und Neustarts hinweg. Gleiche Meldungen werden gezählt. Es läuft nur, solange die App offen ist.'), t('Das Protokoll bleibt auf diesem Gerät. Geheime Schlüssel und Einladungen werden unkenntlich gemacht. Reine Hinweise des Browsers und Fehler aus dem Hintergrunddienst für Benachrichtigungen sieht die App nicht.')]}>
        <Toggle label={t('Fehler aufzeichnen')} on={on} onPress={() => { setLogging(!on); setOn(!on); setLog(errorLog()); }} />
        {log && (
          <>
            <Line label={t('Aufgezeichnet seit')} value={when(log.since)} />
            <Line label={t('App-Starts')} value={String(log.starts)} />
            <Line label={`🔴 ${t('Fehler')}`} value={String(sum('error'))} bad={sum('error') > 0} />
            <Line label={`🟡 ${t('Warnungen')}`} value={String(sum('warning'))} />
            <Line label={`📡 ${t('Verbindungsfehler')}`} value={String(sum('network'))} />
          </>
        )}
      </Group>
      {log && (
        <Group title={t('Meldungen')} info={t('Tippe auf eine Meldung für Einzelheiten. Die neueste steht oben. Nach 200 verschiedenen fällt die älteste weg.')}>
          <Choices value={kind} options={[['', t('Alle')], ['error', '🔴 ' + t('Fehler')], ['warning', '🟡 ' + t('Warnungen')], ['network', '📡 ' + t('Verbindungsfehler')]]} onChange={setKind} />
          {shown.length ? <View>{shown.map((e, i) => <Row key={`${e.kind} ${e.first} ${e.text}`} entry={e} first={!i} />)}</View> : <T dim>{t('Bisher nichts. 🍻')}</T>}
          <Button title={t('📋 Protokoll kopieren')} onPress={async () => { await Clipboard.setStringAsync(logText(errorLog() ?? log)); notice(t('Kopiert')); }} />
          <Button title={t('Protokoll leeren')} secondary onPress={() => confirm(t('Protokoll leeren?'), t('Alle Meldungen werden gelöscht, und die Zählung beginnt neu.'), t('Protokoll leeren'), () => { clearLog(); setLog(errorLog()); })} />
        </Group>
      )}
    </>
  );
}
