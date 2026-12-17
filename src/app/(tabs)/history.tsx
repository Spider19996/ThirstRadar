// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Friend, LogEntry } from '@/data/types';
import { navigateTo } from '@/lib/device';
import { drinkIcon } from '@/lib/drinks';
import { mapHtml } from '@/lib/mapHtml';
import { beerRanking, beersThisMonth, lasted, ranking, type RankSort } from '@/lib/stats';
import { useData } from '@/lib/useData';
import { Button, Card, Chip, confirm, Info, Screen, T, useColors } from '@/ui';
import { Badges } from '@/ui/Badges';
import { Map } from '@/ui/Map';

const MEDALS = ['🥇', '🥈', '🥉'];
const VIEWS = ['Verlauf', 'Karte', 'Rangliste', 'Abzeichen'] as const;
const VIEW_ICONS = { Verlauf: '🕘', Karte: '📍', Rangliste: '🏆', Abzeichen: '🏅' } as const;
const PERIODS = ['Gesamt', 'Dieses Jahr', 'Dieser Monat'] as const;
/** The start of the chosen period. */
const since = (period: (typeof PERIODS)[number], now = new Date()) =>
  period === 'Gesamt' ? 0 : new Date(now.getFullYear(), period === 'Dieser Monat' ? now.getMonth() : 0, 1).getTime();
const BEER = 'Bier im Monat';
const SORTS = ['Treffen', 'Zuletzt', 'Verschiedene Orte', 'Name', BEER] as const;
const when = (at: number) =>
  new Date(at).toLocaleString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function History() {
  const colors = useColors();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('Gesamt');
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Treffen');
  const [view, setView] = useState<(typeof VIEWS)[number]>('Verlauf');
  const [{ log, friends }, reload] = useData<{ log: LogEntry[]; friends: Friend[] }>(load, { log: [], friends: [] });
  const entries = [...log].sort((a, b) => b.at - a.at);
  const names = (ids: string[]) => friends.filter((f) => ids.includes(f.id)).map((f) => f.name).join(', ');
  // At the bottom, where a thumb reaches, and drawn like the bar below it.
  const tabs = (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.card, paddingTop: 6, paddingBottom: 4 }}>
      {VIEWS.map((v) => (
        <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === view }} onPress={() => setView(v)} style={{ flex: 1, alignItems: 'center', gap: 2, opacity: v === view ? 1 : 0.55 }}>
          <Text style={{ fontSize: 20 }}>{VIEW_ICONS[v]}</Text>
          <Text style={{ color: colors.text, fontSize: 11, fontWeight: v === view ? '700' : '400' }}>{t(v)}</Text>
        </Pressable>
      ))}
    </View>
  );

  if (view === 'Karte') {
    const markers = entries.flatMap((e) => (e.position ? [{ ...e.position, icon: drinkIcon(e.drink), label: `${t(e.drink)} · ${when(e.at)}` }] : []));
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {markers.length === 0 && (
          <View style={{ padding: 12 }}>
            <T dim>{t('Noch kein Eintrag mit Ort.')}</T>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Map html={mapHtml(markers, undefined, { navigate: true })} onPick={navigateTo} />
        </View>
        {tabs}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <View style={{ flex: 1 }}>
    <Screen>
      {view === 'Verlauf' ? (
        <>
          <Info>
            <T dim>{t('Der Verlauf wird verschlüsselt gesichert und mit deinen anderen Geräten abgeglichen.')}</T>
          </Info>
          <Button title={t('➕ Nachtragen')} onPress={() => router.push('/entry')} />
          {entries.length === 0 && <T dim>{t('Noch keine Einträge.')}</T>}
          {entries.map((e) => (
            <Card key={e.key}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
                    {drinkIcon(e.drink)} {t(e.drink)}{e.place ? ` · ${e.place}` : ''}
                  </Text>
                  <Text style={{ color: colors.dim, fontSize: 13 }}>
                    {when(e.at)}{lasted(e.at, e.until) ? ` · ${lasted(e.at, e.until)}` : ''}{names(e.with) ? ` · ${t('mit {names}', { names: names(e.with) })}` : ''}
                  </Text>
                </View>
                <Chip icon="✏️" label={t('Eintrag bearbeiten')} onPress={() => router.push({ pathname: '/entry', params: { key: e.key } })} />
                <Chip
                  icon="✕"
                  label={t('Eintrag löschen')}
                  onPress={() =>
                    confirm(t('Eintrag löschen?'), t('{what} wird endgültig gelöscht.', { what: `${t(e.drink)}, ${when(e.at)}` }), t('Löschen'), async () => {
                      await api.deleteEntry(e.key);
                      await reload();
                    })
                  }
                />
              </View>
            </Card>
          ))}
        </>
      ) : view === 'Abzeichen' ? (
        <Badges log={log} />
      ) : (
        <>
          <Info>
            <T dim>{sort === BEER
              ? t('Gezählt wird jeder Biereintrag in diesem Monat. Wer den Verlauf nicht teilt, hat keine Zahl.')
              : t('Gezählt werden Tage, an denen ihr zusammen wart, egal wie viel getrunken wurde. Gleichstand teilt sich den Platz.')}</T>
          </Info>
          {sort !== BEER && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {PERIODS.map((p) => (
                <Chip key={p} wide label={t(p)} selected={p === period} onPress={() => setPeriod(p)} />
              ))}
            </View>
          )}
          <T dim>{t('Sortieren nach')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SORTS.map((s) => (
              <Chip key={s} label={t(s)} selected={s === sort} onPress={() => setSort(s)} />
            ))}
          </View>
          {sort === BEER && beerRanking(beersThisMonth(log), friends, t('Du')).map((r, i, all) => {
            const place = all.findIndex((x) => x.beers === r.beers);
            return (
              <Card key={r.id}>
                <T big>{`${r.beers ? (MEDALS[place] ?? `${place + 1}.`) : '·'} ${r.name}`}</T>
                <T dim>{r.beers === undefined ? t('keine Angabe') : t('{n} Bier diesen Monat', { n: r.beers })}</T>
              </Card>
            );
          })}
          {sort !== BEER && ranking(log.filter((e) => e.at >= since(period)), friends, sort as RankSort).map((r, i, all) => {
            // Equal values share a place.
            const value = (x: typeof r) => (sort === 'Zuletzt' ? x.last : sort === 'Verschiedene Orte' ? x.places : x.together);
            const place = all.findIndex((x) => value(x) === value(r));
            return (
            <Card key={r.id}>
              <T big>{`${sort !== 'Name' && r.together ? (MEDALS[place] ?? `${place + 1}.`) : '·'} ${r.name}`}</T>
              <T dim>{t('{n} Tage zusammen', { n: r.together })}{r.places ? ` · ${t('{n} Orte', { n: r.places })}` : ''}{r.last ? ` · ${t('zuletzt {when}', { when: when(r.last) })}` : ''}</T>
            </Card>
            );
          })}
        </>
      )}
    </Screen>
    </View>
    {tabs}
    </View>
  );
}

const load = async () => ({ log: await api.history(), friends: await api.friends() });
