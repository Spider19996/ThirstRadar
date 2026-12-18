// SPDX-License-Identifier: GPL-3.0-or-later
// Who you meet, and who logged the most beers this month; drawn like the badges.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Friend, LogEntry } from '@/data/types';
import { getEarned } from '@/lib/badgeState';
import { locale, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { beerRanking, beersThisMonth, ranking, type Rank, type RankSort } from '@/lib/stats';
import { Avatar } from './Avatar';
import { Funnel } from './Chevron';
import { Card, Chip, Info, T, Tile, Grid, useColors } from '.';

const MEDALS = ['🥇', '🥈', '🥉'];
const TINTS = ['#eab308', '#c0c0c0', '#cd7f32'];
const PERIODS = ['Gesamt', 'Dieses Jahr', 'Dieser Monat'] as const;
const BEER = 'Bier im Monat';
const MOST_BADGES = 'Abzeichen';
const SORTS = [
  ['Treffen', '🤝'], ['Gemeinsame Zeit', '⏱️'], ['Verschiedene Orte', '📍'], ['Wochenenden', '🎉'], ['Nachtschwärmer', '🌙'], ['Frühschoppen', '🥨'],
  ['Zuletzt', '🕘'], [BEER, '🍺'], [MOST_BADGES, '🏅'], ['Name', '🔤'],
] as const;
const hours = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)} h` : `${minutes} min`);
/** The start of the chosen period. */
const since = (period: (typeof PERIODS)[number], now = new Date()) =>
  period === 'Gesamt' ? 0 : new Date(now.getFullYear(), period === 'Dieser Monat' ? now.getMonth() : 0, 1).getTime();
const day = (at: number) => new Date(at).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' });

const amountOf = (r: Rank, sort: RankSort) =>
  ({ Zuletzt: r.last, 'Verschiedene Orte': r.places, 'Gemeinsame Zeit': r.minutes, Wochenenden: r.weekends, Nachtschwärmer: r.nights, Frühschoppen: r.mornings, Treffen: r.together, Name: r.together })[sort];

type Line = { id: string; name: string; amount: number; value: string; detail?: string };

export function Ranking({ log, friends }: { log: LogEntry[]; friends: Friend[] }) {
  const colors = useColors();
  const me = useSession()!;
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('Gesamt');
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('Treffen');
  const beer = sort === BEER;
  const [filter, setFilter] = useState(false);
  const icon = SORTS.find(([name]) => name === sort)![1];
  const [mine, setMine] = useState(0);
  useEffect(() => {
    getEarned().then((e) => setMine(Object.keys(e ?? {}).length));
  }, []);
  const badged: Line[] = [{ id: 'me', name: t('Du'), amount: mine }, ...friends.map((f) => ({ id: f.id, name: f.name, amount: f.unlocked?.length ?? 0 }))]
    .map((l) => ({ ...l, value: `${l.amount}` }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const lines: Line[] = sort === MOST_BADGES ? badged : beer
    ? beerRanking(beersThisMonth(log), friends, t('Du')).map((r) => ({ id: r.id, name: r.name, amount: r.beers ?? 0, value: r.beers === undefined ? '–' : `${r.beers}`, detail: r.beers === undefined ? t('keine Angabe') : undefined }))
    : ranking(log.filter((e) => e.at >= since(period)), friends, sort as RankSort).map((r) => ({
        id: r.id,
        name: r.name,
        amount: amountOf(r, sort as RankSort),
        value: sort === 'Zuletzt' ? (r.last ? day(r.last) : '–') : sort === 'Gemeinsame Zeit' ? hours(r.minutes) : `${amountOf(r, sort as RankSort)}`,
        detail: [t('{n} Tage zusammen', { n: r.together }), r.places ? t('{n} Orte', { n: r.places }) : ''].filter(Boolean).join(' · '),
      }));
  const most = Math.max(1, ...lines.map((l) => l.amount));
  const picture = (id: string) => (id === 'me' ? me.avatar : friends.find((f) => f.id === id)?.avatar);

  return (
    <>
      <View testID="tour-ranking">
      <Info title={t('Rangliste')}>
        <Card>
          <T dim>{beer
            ? t('Gezählt wird jeder Biereintrag in diesem Monat. Wer den Verlauf nicht teilt, hat keine Zahl.')
            : t('Gezählt werden Tage, an denen ihr zusammen wart, egal wie viel getrunken wurde. Gleichstand teilt sich den Platz.')}</T>
        </Card>
      </Info>
      </View>
      {/* One line instead of a wall of buttons: what is ranked, and a filter button that opens the choices. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <T big>{`${icon} ${t(sort)}`}</T>
          {!beer && sort !== MOST_BADGES && <T dim>{t(period)}</T>}
        </View>
        <Pressable
          testID="tour-filter"
          accessibilityRole="button"
          accessibilityLabel={t('Filter')}
          accessibilityState={{ expanded: filter }}
          onPress={() => setFilter(!filter)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: filter ? colors.accent : colors.card }}>
          <Funnel color={filter ? colors.onAccent : colors.text} />
        </Pressable>
      </View>
      {filter && (
        <Card>
          <T dim>{t('Rangliste')}</T>
          <Grid>
            {SORTS.map(([name, emoji]) => (
              <Tile key={name} icon={emoji} label={t(name)} selected={name === sort} onPress={() => { setSort(name); if (name === BEER || name === MOST_BADGES) setFilter(false); }} />
            ))}
          </Grid>
          {!beer && sort !== MOST_BADGES && (
            <>
              <T dim>{t('Zeitraum')}</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {PERIODS.map((p) => (
                  <Chip key={p} wide label={t(p)} selected={p === period} onPress={() => { setPeriod(p); setFilter(false); }} />
                ))}
              </View>
            </>
          )}
        </Card>
      )}
      {lines.length === 0 && <T dim>{t('Noch niemand da. Scanne einen Code oder teile deinen.')}</T>}
      {lines.map((line) => {
        // Equal values share a place.
        const place = lines.findIndex((l) => l.amount === line.amount);
        const ranked = sort !== 'Name' && line.amount > 0;
        return (
          <View key={line.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 14, backgroundColor: colors.card, borderLeftWidth: 6, borderLeftColor: (ranked && TINTS[place]) || colors.bg }}>
            <Text style={{ width: 30, textAlign: 'center', color: colors.text, fontSize: ranked && place < 3 ? 24 : 16, fontWeight: '700' }}>{ranked ? (MEDALS[place] ?? `${place + 1}.`) : '·'}</Text>
            <Avatar data={picture(line.id)} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{line.name}</Text>
              {!!line.detail && <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>{line.detail}</Text>}
              {sort !== 'Name' && sort !== 'Zuletzt' && (
                <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.bg, overflow: 'hidden' }}>
                  <View style={{ height: 4, width: `${(line.amount / most) * 100}%`, backgroundColor: colors.accent }} />
                </View>
              )}
            </View>
            <Text style={{ color: colors.text, fontSize: sort === 'Zuletzt' || sort === 'Gemeinsame Zeit' ? 15 : 22, fontWeight: '800' }}>{line.value}</Text>
          </View>
        );
      })}
    </>
  );
}
