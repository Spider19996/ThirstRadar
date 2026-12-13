// SPDX-License-Identifier: GPL-3.0-or-later
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { api } from '@/data';
import type { Friend, LogEntry } from '@/data/types';
import { mapHtml } from '@/lib/mapHtml';
import { badges, MAX_WORN } from '@/lib/badges';
import { useSession } from '@/lib/session';
import { lasted, ranking } from '@/lib/stats';
import { useData } from '@/lib/useData';
import { Button, Card, Chip, confirm, Screen, T, useColors } from '@/ui';
import { Map } from '@/ui/Map';

const MEDALS = ['🥇', '🥈', '🥉'];
const VIEWS = ['Verlauf', 'Karte', 'Rangliste'] as const;
const when = (at: number) =>
  new Date(at).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function History() {
  const colors = useColors();
  const worn = useSession()?.badges ?? [];
  const [view, setView] = useState<(typeof VIEWS)[number]>('Verlauf');
  const [{ log, friends }, reload] = useData<{ log: LogEntry[]; friends: Friend[] }>(load, { log: [], friends: [] });
  const entries = [...log].sort((a, b) => b.at - a.at);
  const names = (ids: string[]) => friends.filter((f) => ids.includes(f.id)).map((f) => f.name).join(', ');
  const tabs = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {VIEWS.map((v) => (
        <Chip key={v} wide label={v} selected={v === view} onPress={() => setView(v)} />
      ))}
    </View>
  );

  if (view === 'Karte') {
    const markers = entries.flatMap((e) => (e.position ? [{ ...e.position, label: `${e.drink} · ${when(e.at)}` }] : []));
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ padding: 12, gap: 8 }}>
          {tabs}
          {markers.length === 0 && <T dim>Noch kein Eintrag mit Ort.</T>}
        </View>
        <Map html={mapHtml(markers)} />
      </View>
    );
  }

  return (
    <Screen>
      {tabs}
      {view === 'Verlauf' ? (
        <>
          <Button title="➕ Nachtragen" onPress={() => router.push('/entry')} />
          {entries.length === 0 && <T dim>Noch keine Einträge.</T>}
          {entries.map((e) => (
            <Card key={e.key}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
                    {e.drink}{e.place ? ` · ${e.place}` : ''}
                  </Text>
                  <Text style={{ color: colors.dim, fontSize: 13 }}>
                    {when(e.at)}{lasted(e.at, e.until) ? ` · ${lasted(e.at, e.until)}` : ''}{names(e.with) ? ` · mit ${names(e.with)}` : ''}
                  </Text>
                </View>
                <Chip
                  icon="✕"
                  label="Eintrag löschen"
                  onPress={() =>
                    confirm('Eintrag löschen?', `${e.drink} vom ${when(e.at)} wird endgültig gelöscht.`, 'Löschen', async () => {
                      await api.deleteEntry(e.key);
                      await reload();
                    })
                  }
                />
              </View>
            </Card>
          ))}
          <T dim>Der Verlauf liegt nur auf diesem Gerät und geht bei einer Neuinstallation verloren.</T>
        </>
      ) : (
        <>
          {ranking(log, friends).map((r, i) => (
            <Card key={r.id}>
              <T big>{`${r.together ? (MEDALS[i] ?? `${i + 1}.`) : '·'} ${r.name}`}</T>
              <T dim>{r.together}× gemeinsam angestoßen</T>
            </Card>
          ))}
          <T big>Deine Abzeichen</T>
          <T dim>{`Bis zu ${MAX_WORN} freigeschaltete kannst du am Namen tragen.`}</T>
          {badges(log).map((b) => {
            const unlocked = b.have >= b.need;
            const on = worn.includes(b.icon);
            return (
              <Card key={b.title}>
                <T big>{`${unlocked ? b.icon : '🔒'} ${b.title}`}</T>
                <T dim>{`${b.level} · ${b.goal} · ${b.have}/${b.need}`}</T>
                {(unlocked || on) && (
                  <Button
                    title={on ? '✓ Wird getragen' : 'Am Namen tragen'}
                    secondary
                    selected={on}
                    onPress={() => {
                      if (!on && worn.length >= MAX_WORN) throw new Error(`Höchstens ${MAX_WORN}. Lege erst eines ab.`);
                      return api.setBadges(on ? worn.filter((i) => i !== b.icon) : [...worn, b.icon]);
                    }}
                  />
                )}
              </Card>
            );
          })}
          <T dim>Die Trinkmenge zählt nicht.</T>
        </>
      )}
    </Screen>
  );
}

const load = async () => ({ log: await api.history(), friends: await api.friends() });
