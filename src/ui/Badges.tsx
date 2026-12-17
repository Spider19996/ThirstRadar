// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { LogEntry, Position } from '@/data/types';
import { badges, type Facts } from '@/lib/badges';
import { badgeInput, getEarned, getPinned, setPinned, type Earned } from '@/lib/badgeState';
import { useSession } from '@/lib/session';
import { useTestMode } from '@/lib/devMode';
import { tellBadgeNews } from './BadgeWatch';
import { Shine } from './Shine';
import { Button, Card, Chip, Info, Input, T, useColors } from '.';

const CATEGORY_ICONS: Record<string, string> = {
  'Erste Schritte': '👣',
  'Gemeinsam': '🎉',
  'Freunde': '🧑‍🤝‍🧑',
  'Gastgeber und Gast': '🏡',
  'Orte': '📍',
  'Zuhause': '🏠',
  'Vielfalt': '🌈',
  'Alkoholfrei und Kaffee': '☕',
  'Kalender': '🗓️',
  'Unterwegs': '🚶',
  'Monate': '📅',
  'Feiertage': '🎄',
  'Profil': '🪪',
  'Tadel': '👆',
  'Besonderes': '⭐',
  'Pausen': '🌵',
  'Tageszeit': '🕒',
};

const seriesOf = (b: { series: string }) => b.series;

export function Badges({ log }: { log: LogEntry[] }) {
  const colors = useColors();
  const worn = useSession()?.badges ?? [];
  const me = useSession();
  const [input, setInput] = useState<{ home: Position | null; facts?: Facts; earned: Earned }>({ home: null, earned: {} });
  const { home } = input;
  const [open, setOpen] = useState<string>();
  const [query, setQuery] = useState('');
  const [tiers, setTiers] = useState<string[]>([]);
  const [pinned, setPins] = useState<string[]>([]);
  useEffect(() => {
    getPinned().then(setPins);
  }, []);
  const pin = async (icon: string) => {
    const next = pinned.includes(icon) ? pinned.filter((i) => i !== icon) : [...pinned, icon];
    setPins(next);
    await setPinned(next);
  };
  useEffect(() => {
    if (!me) return;
    Promise.all([badgeInput(me), getEarned()]).then(([i, earned]) => setInput({ home: i.home, facts: i.facts, earned: earned ?? {} }));
  }, [log, me]);
  // Test mode: pretend to have one, to look at it. Only this list knows; friends never hear of it.
  const testing = useTestMode();
  const [tried, setTried] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem('testUnlocked').then((v) => v && setTried(JSON.parse(v)));
  }, []);
  const real = badges(log, home, input.facts);
  const all = testing ? real.map((b) => (tried.includes(b.icon) ? { ...b, have: b.need } : b)) : real;
  const tryOut = async (b: (typeof all)[number]) => {
    const on = !tried.includes(b.icon);
    const next = on ? [...tried, b.icon] : tried.filter((i) => i !== b.icon);
    setTried(next);
    await AsyncStorage.setItem('testUnlocked', JSON.stringify(next));
    if (on) await tellBadgeNews([t('🎉 Neues Abzeichen: {name}', { name: `${b.icon} ${b.title}` })]);
  };
  const done = (list: typeof all) => list.filter((b) => b.have >= b.need).length;
  const needle = query.trim().toLowerCase();
  const goals = all.filter((b) => pinned.includes(b.icon) && b.have < b.need);
  const icons = Object.fromEntries(Object.entries(CATEGORY_ICONS).map(([name, icon]) => [t(name), icon]));
  const found = needle ? all.filter((b) => `${b.title} ${b.goal} ${b.category} ${b.level}`.toLowerCase().includes(needle)) : [];
  // `tier` is the whole series when it has several levels; the arrow at the bottom right opens them.
  const card = (b: (typeof all)[number], tier?: typeof all, nested = false) => {
    const unlocked = b.have >= b.need;
    const fake = testing && tried.includes(b.icon);
    const on = worn.includes(b.icon);
    const key = seriesOf(b);
    const opened = tiers.includes(key);
    return (
      <View key={b.title} style={{ gap: 8, marginLeft: nested ? 16 : 0 }}>
        <Shine rarity={unlocked ? b.rarity : 0} color={b.color}>
        <View style={{ borderRadius: 16, padding: 14, gap: 8, backgroundColor: colors.card, borderLeftWidth: 6, borderLeftColor: b.color, opacity: unlocked ? 1 : 0.85 }}>
          <T big>{`${unlocked ? b.icon : '🔒'} ${b.title}`}</T>
          <T dim>{`${b.level} · ${b.goal} · ${b.have}/${b.need}`}</T>
          {unlocked && !!input.earned[b.icon] && <T dim>{t('Erhalten am {date}', { date: new Date(input.earned[b.icon]).toLocaleDateString(locale()) })}</T>}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              {!unlocked && !on && (
                <Button title={pinned.includes(b.icon) ? t('📌 Angepinnt') : t('📌 Anpinnen')} secondary selected={pinned.includes(b.icon)} onPress={() => pin(b.icon)} />
              )}
              {testing && (fake || !unlocked) && (
                <Button title={fake ? t('🧪 Wieder sperren') : t('🧪 Zum Test freischalten')} secondary onPress={() => tryOut(b)} />
              )}
              {(unlocked || on) && !fake && (
                <Button title={on ? t('✓ Wird getragen') : t('Am Namen tragen')} secondary selected={on} onPress={() => api.setBadges(on ? [] : [b.icon])} />
              )}
            </View>
            {tier && tier.length > 1 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Alle Stufen')}
                onPress={() => setTiers(opened ? tiers.filter((k) => k !== key) : [...tiers, key])}
                style={{ borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: colors.dim, flexDirection: 'row', gap: 4 }}>
                <T dim>{`${done(tier)}/${tier.length}`}</T>
                <T dim>{opened ? '▴' : '▾'}</T>
              </Pressable>
            )}
          </View>
        </View>
        </Shine>
        {tier && opened && tier.filter((o) => o !== b).map((o) => card(o, undefined, true))}
      </View>
    );
  };

  return (
    <>
      <Info title={t('Deine Abzeichen')}>
        <Card>
          {([
            ['🏷️ Tragen', 'Eines davon kannst du am Namen tragen.'],
            ['🎨 Farben', 'Die Farbe zeigt die Schwierigkeit: Weiß, Gelb, Grün, Blau, Rot, Lila, Orange.'],
            ['🔢 Zählweise', 'Alles wird insgesamt gezählt, Pausen sind erlaubt.'],
            ['🤝 Treffen', '„Treffen“ heißt: Mindestens ein Freund war dabei, gezählt höchstens einmal am Tag.'],
          ] as const).map(([head, text]) => (
            <View key={head}>
              <T>{t(head)}</T>
              <T dim>{t(text)}</T>
            </View>
          ))}
        </Card>
      </Info>
      <T>{t('{done} von {all} freigeschaltet', { done: done(all), all: all.length })}</T>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: all.length, now: done(all) }}
        style={{ height: 12, borderRadius: 6, backgroundColor: colors.card, overflow: 'hidden' }}>
        <View style={{ height: 12, width: `${(done(all) / all.length) * 100}%`, backgroundColor: colors.accent }} />
      </View>
      <Input placeholder={t('🔍 Abzeichen suchen')} value={query} onChangeText={setQuery} />
      {needle !== '' && found.length === 0 && <T dim>{t('Kein Abzeichen passt dazu.')}</T>}
      {found.map((b) => card(b))}
      {!needle && !open && (
        <Card>
          <T>{t('📌 Angepinnt')}</T>
          {goals.length === 0 && <T dim>{t('Pinne Abzeichen an, die du erreichen willst.')}</T>}
          {goals.map((b) => (
            <View key={b.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 22 }}>{b.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{b.title}</Text>
                <Text style={{ color: colors.dim, fontSize: 13 }}>{`${b.goal} · ${b.have}/${b.need}`}</Text>
              </View>
              <Chip icon="✕" label={t('Lösen')} onPress={() => pin(b.icon)} />
            </View>
          ))}
        </Card>
      )}
      {!needle && !open && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[...new Set(all.map((b) => b.category))].map((category) => {
            const list = all.filter((b) => b.category === category);
            return (
              <Pressable
                key={category}
                accessibilityRole="button"
                onPress={() => setOpen(category)}
                style={{ flexBasis: '30%', flexGrow: 1, alignItems: 'center', gap: 4, borderRadius: 16, backgroundColor: colors.card, padding: 10 }}>
                <Text style={{ fontSize: 28 }}>{icons[category] ?? '🏅'}</Text>
                <Text numberOfLines={2} style={{ color: colors.text, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{category}</Text>
                <Text style={{ color: colors.dim, fontSize: 12 }}>{`${done(list)}/${list.length}`}</Text>
                <View style={{ alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: colors.bg, overflow: 'hidden' }}>
                  <View style={{ height: 4, width: `${(done(list) / list.length) * 100}%`, backgroundColor: colors.accent }} />
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {!needle && !!open && (
        <>
          <Button title={t('‹ Alle Kategorien')} secondary onPress={() => setOpen(undefined)} />
          <T big>{`${icons[open] ?? '🏅'} ${open}`}</T>
          {(open === t('Zuhause') || open === t('Unterwegs')) && !home && <T dim>{t('Lege zuerst unter Profil → Meine Orte dein Zuhause fest.')}</T>}
          {(() => {
            const list = all.filter((b) => b.category === open);
            // One entry for each series: the lowest tier not reached yet, or the top one when all are.
            return [...new Set(list.map(seriesOf))]
              .map((key) => list.filter((b) => seriesOf(b) === key).sort((a, b) => a.need - b.need))
              .map((tier) => card(tier.find((b) => b.have < b.need) ?? tier[tier.length - 1], tier));
          })()}
        </>
      )}
    </>
  );
}
