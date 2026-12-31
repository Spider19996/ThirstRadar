// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { LogEntry, Position } from '@/data/types';
import { badges, finest, nextOf, type Facts } from '@/lib/badges';
import { badgeInput, getEarned, getPinned, getRefined, setPinned, setRefined, type Earned } from '@/lib/badgeState';
import { dress, points, refine, ripen, type Refined, type Wearing } from '@/lib/refine';
import { useSession } from '@/lib/session';
import { Chevron, Funnel } from './Chevron';
import { EffectPicker } from './EffectPicker';
import { Framed } from './Framed';
import { Shine, SILVER } from './Shine';
import { Button, Card, Chip, Choices, Info, Input, notice, T, Toggle, useColors } from '.';

// The tiles follow the order here.
const CATEGORY_ICONS: Record<string, string> = {
  'Erste Schritte': '👣',
  'Profil': '🪪',
  'Freunde': '🧑‍🤝‍🧑',
  'Gastgeber und Zuhause': '🏡',
  'Orte und Unterwegs': '📍',
  'Runden und Wiedersehen': '👋',
  'Vielfalt': '🌈',
  'Bier': '🍺',
  'Wein und Sekt': '🍷',
  'Cocktails und Longdrinks': '🍹',
  'Schnaps und Likör': '🥃',
  'Alkoholfrei und Kaffee': '☕',
  'Trinkanlässe': '🎊',
  'Getränk und Ort': '📍',
  'Sortentreue': '🔂',
  'Wechselspiele': '🔀',
  'Zeiten und Pausen': '🕒',
  'Stundenplan': '🕰',
  'Kalender': '🗓️',
  'Monate': '📅',
  'Sommer und Winter': '🌦',
  'Feiertage': '🎄',
  'Besonderes': '⭐',
  'Kurioses': '🦄',
};

/** What shares a card: badges of one group, else the levels of a series. */
const cardOf = (b: { series: string; group?: string }) => b.group ?? b.series;
const byDifficulty = (a: { rarity: number; need: number }, b: { rarity: number; need: number }) => a.rarity - b.rarity || a.need - b.need;

type Sort = 'new' | 'old' | 'hard' | 'easy' | 'name' | 'category';

export function Badges({ log }: { log: LogEntry[] }) {
  const colors = useColors();
  const worn = useSession()?.badges ?? [];
  const me = useSession();
  const [input, setInput] = useState<{ home: Position | null; facts?: Facts; earned: Earned; wearing: Wearing; refined: Refined }>({ home: null, earned: {}, wearing: [], refined: {} });
  const { home } = input;
  const [open, setOpen] = useState<string>();
  const [query, setQuery] = useState('');
  // The card whose badges are shown on their own.
  const [levels, setLevels] = useState<string>();
  // Inside a category or a shared card, the back button of the browser or of Android leads to the categories:
  // an entry of its own in the history takes that press.
  const inside = !!open || !!levels;
  useEffect(() => {
    if (!inside || typeof window === 'undefined' || !window.history) return;
    const leave = () => {
      setLevels(undefined);
      setOpen(undefined);
    };
    window.history.pushState(window.history.state, '');
    window.addEventListener('popstate', leave);
    return () => window.removeEventListener('popstate', leave);
  }, [inside]);
  // Leaving by hand takes that entry along.
  const leaveAll = () => (typeof window !== 'undefined' && window.history ? window.history.back() : (setLevels(undefined), setOpen(undefined)));
  // Whether the worn badge shows its goal and effects.
  const [dressing, setDressing] = useState(false);
  const [pinned, setPins] = useState<string[]>([]);
  // Behind the funnel, as in the ranking: only what you already have.
  const [filter, setFilter] = useState(false);
  const [onlyEarned, setOnlyEarned] = useState(false);
  // Everything you have, as one list in the order you choose.
  const [list, setList] = useState(false);
  const [sort, setSort] = useState<Sort>('new');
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
    Promise.all([badgeInput(me), getEarned(), getRefined(), api.wearing()]).then(([i, earned, refined, wearing]) => setInput({ home: i.home, facts: i.facts, earned, wearing, refined }));
  }, [log, me]);
  const all = badges(log, home, input.facts);
  const ripe = ripen(all, input.earned, input.wearing);
  const done = (list: typeof all) => list.filter((b) => b.have >= b.need).length;
  const needle = query.trim().toLowerCase();
  const wearing = all.find((b) => b.icon === worn[0]);
  const looks = finest(worn, all.filter((b) => b.have >= b.need).map((b) => b.icon));
  const wear = (b: (typeof all)[number], choice?: number, refined = input.refined) => api.setBadges(dress(all, b, ripe, refined, choice));
  const buy = async (b: (typeof all)[number], rarity: number) => {
    // Read again: another device may have spent points meanwhile.
    const next = refine(all, b, ripe, await getRefined(), rarity);
    if (!next) return notice(t('Dafür reichen deine Punkte nicht mehr.'));
    await setRefined(next);
    setInput((i) => ({ ...i, refined: next }));
    await wear(b, rarity, next);
  };
  const goals = all.filter((b) => pinned.includes(b.icon) && b.have < b.need);
  const icons = Object.fromEntries(Object.entries(CATEGORY_ICONS).map(([name, icon]) => [t(name), icon]));
  const place = (category: string) => Object.keys(icons).indexOf(category);
  const shown = onlyEarned ? all.filter((b) => b.have >= b.need) : all;
  const found = needle ? shown.filter((b) => `${b.title} ${b.goal} ${b.category} ${b.level}`.toLowerCase().includes(needle)) : [];
  const date = (b: (typeof all)[number]) => input.earned[b.icon] ?? 0;
  const order: Record<Sort, (a: (typeof all)[number], b: (typeof all)[number]) => number> = {
    new: (a, b) => date(b) - date(a) || byDifficulty(b, a),
    old: (a, b) => date(a) - date(b) || byDifficulty(a, b),
    hard: (a, b) => byDifficulty(b, a),
    easy: byDifficulty,
    name: (a, b) => a.title.localeCompare(b.title, locale()),
    category: (a, b) => place(a.category) - place(b.category) || byDifficulty(a, b),
  };
  const sorted = (needle ? found : all).filter((b) => b.have >= b.need).sort(order[sort]);
  // `tier` is everything that shares the card; the button shows them on their own.
  const card = (b: (typeof all)[number], tier?: typeof all) => {
    const unlocked = b.have >= b.need;
    const on = worn[0] === b.icon;
    return (
        <View key={b.title} style={{ width: '50%', padding: 4 }}>
          <Shine rarity={unlocked ? b.rarity : -1} color={b.color}>
            <View style={{ flexGrow: 1, alignItems: 'center', gap: 4, borderRadius: 16, padding: 10, backgroundColor: colors.card, borderWidth: unlocked ? 2 : 1, borderStyle: unlocked ? 'solid' : 'dashed', borderColor: unlocked && b.rarity === 0 ? SILVER : b.color, opacity: unlocked ? 1 : 0.7 }}>
              <Text style={{ fontSize: 30 }}>{unlocked ? b.icon : '🔒'}</Text>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' }}>{b.title}</Text>
              <Text style={{ color: colors.dim, fontSize: 12, textAlign: 'center' }}>{b.goal}</Text>
              <Text style={{ color: colors.dim, fontSize: 12, textAlign: 'center' }}>{`${b.level} · ${b.have}/${b.need}`}</Text>
              {/* A search finds badges from everywhere: say where each one lives, and go there on a tap. */}
              {needle !== '' && (
                <Pressable accessibilityRole="button" onPress={() => { setOpen(b.category); setQuery(''); setLevels(undefined); }}>
                  <Text style={{ color: colors.accent, fontSize: 12, textAlign: 'center' }}>{`${icons[b.category] ?? '🏅'} ${b.category} ›`}</Text>
                </Pressable>
              )}
              {unlocked && !!input.earned[b.icon] && <Text style={{ color: colors.dim, fontSize: 11, textAlign: 'center' }}>{t('Erhalten am {date}', { date: new Date(input.earned[b.icon]).toLocaleDateString(locale()) })}</Text>}
              {/* Pushed to the bottom, so that the buttons of two neighbours line up. */}
              <View style={{ marginTop: 'auto', alignSelf: 'stretch', gap: 6, paddingTop: 4 }}>
                {!unlocked && !on && <Chip label={pinned.includes(b.icon) ? t('📌 Angepinnt') : t('📌 Anpinnen')} selected={pinned.includes(b.icon)} onPress={() => pin(b.icon)} />}
                {(unlocked || on) && <Chip label={on ? t('✓ Wird getragen') : t('Am Namen tragen')} selected={on} onPress={() => (on ? api.setBadges([]) : wear(b))} />}
                {tier && tier.length > 1 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={b.group ? t('Alle ansehen') : t('Alle Stufen')}
                    onPress={() => setLevels(cardOf(b))}
                    style={{ borderRadius: 12, paddingVertical: 4, borderWidth: 1, borderColor: colors.dim, alignItems: 'center' }}>
                    <Text style={{ color: colors.dim, fontSize: 12 }}>{`${b.group ? t('Alle ansehen') : t('Alle Stufen')} ${done(tier)}/${tier.length} ›`}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </Shine>
        </View>
    );
  };
  const grid = { flexDirection: 'row', flexWrap: 'wrap', margin: -4 } as const;

  // Stays in reach however far you scroll.
  const back = (title: string, onPress: () => unknown) => (
    <View style={{ position: 'sticky' as 'relative', top: 0, zIndex: 10, backgroundColor: colors.bg, paddingVertical: 8 }}>
      <Button title={title} secondary onPress={onPress} />
    </View>
  );

  if (levels) {
    const tier = all.filter((b) => cardOf(b) === levels).sort((a, b) => a.need - b.need);
    return (
      <>
        {back(t('‹ Zurück'), () => setLevels(undefined))}
        <T big>{tier[0]?.group ? tier[0].category : t('Alle Stufen')}</T>
        <View style={grid}>{tier.map((b) => card(b))}</View>
      </>
    );
  }

  return (
    <>
      {!open && (
        <>
      <View testID="tour-badges">
      <Info beside={<T>{t('{done} von {all} freigeschaltet', { done: done(all), all: all.length })}</T>}>
        <Card>
          {([
            ['🏷️ Tragen', 'Eines davon kannst du am Namen tragen.'],
            ['🎨 Farben', 'Die Farbe zeigt die Schwierigkeit: Weiß, Gelb, Grün, Blau, Rot, Lila, Orange.'],
            ['💎 Veredeln', 'Jedes erspielte Abzeichen gibt einmal Punkte, je seltener, desto mehr: 1, 2, 3, 6, 10, 16 oder 25. Damit hebst du den Effekt des getragenen Abzeichens ab Blau bis Orange. Hat ein Abzeichen mehrere Stufen, geht das erst nach der letzten.'],
            ['⏳ Mit der Zeit', 'Die Farben kommen auch von allein: Gelb nach 1, Grün nach 3 und Blau nach 6 Monaten, Rot nach 1, Lila nach 2 und Orange nach 3 Jahren. Am Namen getragen geht es 3× so schnell, dann gibt es Orange schon nach 1 Jahr. Legst du es ab, bleibt die gesammelte Zeit. Bei mehreren Stufen zählt die Zeit erst ab der letzten.'],
            ['🔢 Zählweise', 'Alles wird insgesamt gezählt, Pausen sind erlaubt. Nur bei „am Stück“ zählen Tage hintereinander. Was du vor 6 Uhr morgens trinkst, zählt für diesen Tag oder für den Abend davor, je nachdem, was die längere Reihe gibt.'],
            ['🔒 Behalten', 'Ein erreichtes Abzeichen bleibt dir. Es geht nur verloren, wenn du selbst Einträge löschst, die es gebraucht hat.'],
            ['🤝 Treffen', '„Treffen“ heißt: Mindestens ein Freund war dabei, gezählt höchstens einmal am Tag.'],
          ] as const).map(([head, text]) => (
            <View key={head}>
              <T>{t(head)}</T>
              <T dim>{t(text)}</T>
            </View>
          ))}
        </Card>
      </Info>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: all.length, now: done(all) }}
        style={{ marginTop: -16, height: 12, borderRadius: 6, backgroundColor: colors.card, overflow: 'hidden' }}>
        <View style={{ height: 12, width: `${(done(all) / all.length) * 100}%`, backgroundColor: colors.accent }} />
      </View>
      {!(wearing && !list && !needle) && <T dim>{t('💎 {n} Veredelungspunkte', { n: points(all, input.refined) })}</T>}
        </>
      )}
      {/* What you wear sits on top, dressed up like your card is for your friends. */}
      {!list && !needle && !open && wearing && (
        <Framed effect={looks && { rarity: looks.rarity, color: looks.color, scene: looks.scene }} tag={<Text numberOfLines={1} style={{ color: colors.dim, fontSize: 12, lineHeight: 20, fontWeight: '700' }}>{t('💎 {n} Veredelungspunkte', { n: points(all, input.refined) })}</Text>}>
        <Card effect={looks && { rarity: looks.rarity, color: looks.color, scene: looks.scene }}>
          {/* Only the name until tapped: on a phone the rest would fill half the screen. */}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: dressing }} onPress={() => setDressing(!dressing)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 26 }}>{wearing.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.dim, fontSize: 12 }}>{t('Am Namen getragen')}</Text>
              <Text style={{ color: looks?.color ?? wearing.color, fontSize: 17, fontWeight: '700' }}>{wearing.title}</Text>
            </View>
            <Chevron dir={dressing ? 'up' : 'down'} color={colors.dim} size={18} />
          </Pressable>
          {dressing && (
            <>
              <Text style={{ color: colors.dim, fontSize: 13 }}>{wearing.goal}</Text>
              <EffectPicker all={all} badge={wearing} worn={worn} earned={ripe} refined={input.refined} onWear={(icons) => api.setBadges(icons)} onRefine={(rarity) => buy(wearing, rarity)} />
              <View style={{ alignSelf: 'flex-start' }}>
                <Chip label={t('Ablegen')} onPress={() => api.setBadges([])} />
              </View>
            </>
          )}
        </Card>
        </Framed>
      )}
      {!list && !needle && !open && (
        goals.length === 0 ? (
          <Card>
            <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 14 }}>{t('📌 Keine Abzeichen angepinnt')}</Text>
          </Card>
        ) : (
          // The heading sits in the frame, as the points do on the worn badge.
          <Framed effect={undefined} tag={<Text numberOfLines={1} style={{ color: colors.dim, fontSize: 12, lineHeight: 20, fontWeight: '700' }}>{t('📌 Angepinnt')}</Text>}>
            <Card outline>
            {goals.map((b) => (
              <View key={b.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 22 }}>{b.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{b.title}</Text>
                  <Text style={{ color: colors.dim, fontSize: 13 }}>{`${b.goal} · ${b.have}/${b.need}`}</Text>
                </View>
                <Chip icon="❌" label={t('Lösen')} onPress={() => pin(b.icon)} />
              </View>
            ))}
            </Card>
          </Framed>
        )
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Input testID="tour-badge-search" placeholder={t('🔍 Abzeichen suchen')} value={query} onChangeText={setQuery} />
        </View>
        <Pressable
          testID="tour-badge-filter"
          accessibilityRole="button"
          accessibilityLabel={t('Filter')}
          accessibilityState={{ expanded: filter }}
          onPress={() => setFilter(!filter)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: filter || onlyEarned || list ? colors.accent : colors.card }}>
          <Funnel color={filter || onlyEarned || list ? colors.onAccent : colors.text} />
        </Pressable>
      </View>
      {filter && (
        <Card>
          <Toggle label={t('Nur erhaltene Abzeichen anzeigen')} on={onlyEarned} onPress={() => setOnlyEarned(!onlyEarned)} />
          <Toggle label={t('Erhaltene als Liste')} on={list} onPress={() => setList(!list)} />
          {list && (
            <>
              <T dim>{t('Sortieren nach')}</T>
              <Choices<Sort>
                value={sort}
                onChange={setSort}
                options={[['new', t('Neueste')], ['old', t('Älteste')], ['hard', t('Schwerste')], ['easy', t('Leichteste')], ['name', t('Name')], ['category', t('Kategorie')]]}
              />
            </>
          )}
        </Card>
      )}
      {(onlyEarned || list) && done(all) === 0 && <T dim>{t('Du hast noch keine Abzeichen. Sie kommen mit dem ersten Check-in.')}</T>}
      {needle !== '' && found.length === 0 && <T dim>{t('Kein Abzeichen passt dazu.')}</T>}
      {!list && found.length > 0 && <View style={grid}>{[...found].sort(byDifficulty).map((b) => card(b))}</View>}
      {list && (
        <View style={{ gap: 8 }}>
        {sorted.map((b) => {
          const on = worn[0] === b.icon;
          return (
            <View key={b.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 10, backgroundColor: colors.card, borderLeftWidth: 4, borderColor: b.color }}>
              <Text style={{ fontSize: 26 }}>{b.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{b.title}</Text>
                <Text style={{ color: colors.dim, fontSize: 13 }}>{b.goal}</Text>
                <Text style={{ color: colors.dim, fontSize: 11 }}>{[b.category, date(b) ? new Date(date(b)).toLocaleDateString(locale()) : ''].filter(Boolean).join(' · ')}</Text>
              </View>
              <Chip label={on ? t('✓ Wird getragen') : t('Am Namen tragen')} selected={on} onPress={() => (on ? api.setBadges([]) : wear(b))} />
            </View>
          );
        })}
        </View>
      )}
      {!list && !needle && !open && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[...new Set(shown.map((b) => b.category))].sort((a, b) => place(a) - place(b)).map((category) => {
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
      {!list && !needle && !!open && (
        <>
          {back(t('‹ Alle Kategorien'), leaveAll)}
          <T big>{`${icons[open] ?? '🏅'} ${open}`}</T>
          {(open === t('Gastgeber und Zuhause') || open === t('Orte und Unterwegs')) && !home && <T dim>{t('Lege zuerst unter Profil → Meine Orte dein Zuhause fest.')}</T>}
          <View style={grid}>
          {(() => {
            const list = all.filter((b) => b.category === open);
            // One card for each series or group: of a series the lowest tier not reached yet, or the top one when all
            // are; of a group the one that can be got next. With the filter only what you have.
            return [...new Set(shown.filter((b) => b.category === open).map(cardOf))]
              .map((key) => list.filter((b) => cardOf(b) === key).sort((a, b) => a.need - b.need))
              .map((tier) => {
                const have = tier.filter((b) => b.have >= b.need);
                const shown = tier[0].group ? nextOf(onlyEarned ? have : tier) : onlyEarned ? have.at(-1)! : tier.find((b) => b.have < b.need) ?? tier[tier.length - 1];
                return { tier, shown };
              })
              // Easiest first, by the colour that is on screen.
              .sort((a, b) => byDifficulty(a.shown, b.shown))
              .map(({ tier, shown }) => card(shown, tier));
          })()}
          </View>
        </>
      )}
    </>
  );
}
