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
import { Chevron } from './Chevron';
import { Help, Option, RIM } from './pills';
import { Card, T, useColors } from '.';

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
  const [explaining, setExplaining] = useState(false);
  const icon = SORTS.find(([name]) => name === sort)![1];
  const [mine, setMine] = useState(0);
  useEffect(() => {
    getEarned().then((e) => setMine(Object.keys(e).length));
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
      {/* One button says what is ranked and opens the other ways; the help stands beside it. */}
      <View testID="tour-ranking" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1, borderRadius: 17, borderWidth: 2, borderColor: filter ? colors.accent : RIM, overflow: 'hidden' }}>
        <Pressable
          testID="tour-filter"
          accessibilityRole="button"
          accessibilityLabel={`${t('Rangliste')}: ${t(sort)}`}
          accessibilityState={{ expanded: filter }}
          hitSlop={5}
          onPress={() => setFilter(!filter)}
          style={{ height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{`${icon} ${t(sort)}`}</Text>
          <Chevron dir={filter ? 'up' : 'down'} color={colors.dim} size={16} />
        </Pressable>
        {!beer && sort !== MOST_BADGES && (
          <View accessibilityLabel={t('Zeitraum')} style={{ height: 32, flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, borderColor: RIM }}>
            {PERIODS.map((p, i) => (
              <Pressable key={p} accessibilityRole="radio" accessibilityState={{ checked: p === period }} aria-checked={p === period} hitSlop={{ top: 6, bottom: 6 }} onPress={() => setPeriod(p)} style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'stretch', backgroundColor: p === period ? colors.accent : 'transparent' }, pressed && { opacity: 0.6 }]}>
                {i > 0 && <View style={{ width: 1, marginVertical: 6, backgroundColor: RIM }} />}
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Text numberOfLines={1} style={{ color: p === period ? colors.onAccent : colors.text, fontSize: 13, fontWeight: '700' }}>{t(p)}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
        </View>
        <Help label={t('Erklärung')} on={explaining} onPress={() => setExplaining(!explaining)} />
      </View>
      {filter && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SORTS.map(([name, emoji]) => (
            <Option key={name} role="radio" label={`${emoji} ${t(name)}`} on={name === sort} onPress={() => { setSort(name); setFilter(false); }} />
          ))}
        </View>
      )}
      {explaining && (
        <Card>
          {([
            ['👆 Bedienen', 'Oben wählst du, wonach sortiert wird. Darunter, für welchen Zeitraum.'],
            ['🤝 Zusammen', 'Gezählt wird aus deinem Logbuch: Einträge, bei denen der Freund dabei war. Treffen zählt Tage, egal wie viel getrunken wurde. Gemeinsame Zeit und verschiedene Orte zählen Stunden und Plätze.'],
            ['🕙 Wann', 'Wochenenden sind Freitag bis Sonntag, Nachtschwärmer 22 bis 5 Uhr, Frühschoppen 9 bis 14 Uhr. Zuletzt zeigt euer letztes Treffen.'],
            ['🍺 Bier und 🏅 Abzeichen', 'Bier zählt jedes Bier in diesem Monat, Abzeichen die freigeschalteten. Hier machst du selbst mit. Wer den Verlauf nicht teilt, hat beim Bier keine Zahl.'],
            ['🥇 Plätze', 'Gleiche Werte teilen sich den Platz.'],
          ] as const).map(([head, text]) => (
            <View key={head}>
              <T>{t(head)}</T>
              <T dim>{t(text)}</T>
            </View>
          ))}
        </Card>
      )}
      {lines.length === 0 && <T dim>{t('Noch niemand da. Scanne einen Code oder teile deinen.')}</T>}
      {lines.map((line) => {
        // Equal values share a place.
        const place = lines.findIndex((l) => l.amount === line.amount);
        const ranked = sort !== 'Name' && line.amount > 0;
        return (
          <View key={line.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: colors.card, borderWidth: 2, borderColor: (ranked && TINTS[place]) || 'rgba(253, 246, 227, 0.14)' }}>
            <Text style={{ width: 28, textAlign: 'center', color: colors.text, fontSize: ranked && place < 3 ? 22 : 14, fontWeight: '700' }}>{ranked ? (MEDALS[place] ?? `${place + 1}.`) : '·'}</Text>
            <Avatar data={picture(line.id)} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{line.name}</Text>
              {!!line.detail && <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 12 }}>{line.detail}</Text>}
              {sort !== 'Name' && sort !== 'Zuletzt' && (
                <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.bg, overflow: 'hidden' }}>
                  <View style={{ height: 3, width: `${(line.amount / most) * 100}%`, backgroundColor: colors.accent, opacity: 0.5 }} />
                </View>
              )}
            </View>
            <Text style={{ color: colors.text, fontSize: sort === 'Zuletzt' || sort === 'Gemeinsame Zeit' ? 13 : 18, fontWeight: '800' }}>{line.value}</Text>
          </View>
        );
      })}
    </>
  );
}
