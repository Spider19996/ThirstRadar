// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { api } from '@/data';
import type { LogEntry, Position } from '@/data/types';
import { badges, finest, nextOf, type Facts } from '@/lib/badges';
import { badgeInput, getEarned, getPinned, getRefined, setPinned, setRefined, type Earned } from '@/lib/badgeState';
import { dress, points, refine, ripen, type Refined, type Wearing } from '@/lib/refine';
import { useSession } from '@/lib/session';
import { Chevron, Funnel, Magnifier } from './Chevron';
import { EffectPicker } from './EffectPicker';
import { Framed } from './Framed';
import { Help, Option, toolStyle } from './pills';
import { Shine, SILVER } from './Shine';
import { useContentWidth } from './layout';
import { Button, Card, Chip, Input, notice, T, useColors } from '.';

// The tiles follow the order here.
const CATEGORY_ICONS: Record<string, string> = {
  'Erste Schritte': '👣',
  'Profil': '🪪',
  'Freunde': '🧑‍🤝‍🧑',
  'Gastgeber': '🏡',
  'Orte': '📍',
  'Treffen': '👋',
  'Sorten': '🌈',
  'Biere': '🍺',
  'Weine': '🍷',
  'Cocktails': '🍹',
  'Schnäpse': '🥃',
  'Alkoholfreies': '☕',
  'Anlässe': '🎊',
  'Schauplätze': '📍',
  'Serien': '🔂',
  'Kombis': '🔀',
  'Pausen': '🕒',
  'Uhrzeiten': '🕰',
  'Kalender': '🗓️',
  'Monate': '📅',
  'Jahreszeiten': '🌦',
  'Feiertage': '🎄',
  'Extras': '⭐',
  'Kurioses': '🦄',
};

/** Not a category: everything that is yours, to pick one from. */
const MINE = 'mine';
/** What shares a card: badges of one group, else the levels of a series. */
const cardOf = (b: { series: string; group?: string }) => b.group ?? b.series;
const ruler = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
/** How wide a text is drawn on a badge card. */
function textWidth(text: string, size = 13, weight = 700) {
  if (!ruler) return (text.length * size * 8) / 13;
  ruler.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;
  return ruler.measureText(text).width;
}
/** How many lines a goal takes at this width. */
function goalLines(text: string, width: number) {
  let lines = 1;
  let line = '';
  for (const word of text.split(/(?<=[ -])/)) {
    if (line && textWidth((line + word).trimEnd(), 12, 400) > width) [lines, line] = [lines + 1, word];
    else line += word;
  }
  return lines;
}
/** How far the goals on a page are drawn narrower, where that saves a line. Further would look squashed. */
const TIGHT = 0.87;
/** Where a long word may be split, so that it is not narrowed as much. */
const SPLIT: Record<string, string> = { Alkoholfreies: 'Alkohol-\nfreies', Jahreszeiten: 'Jahres-\nzeiten', Schauplätze: 'Schau-\nplätze' };
/** Holds what is typed and hands it on after a short pause, so that a key press does not redraw the whole page. */
function Settled({ value, onSettle, children }: { value: string; onSettle: (text: string) => void; children: (text: string, type: (text: string) => void) => ReactNode }) {
  const [text, setText] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => onSettle(text), text ? 300 : 0);
    return () => clearTimeout(id);
  }, [text, onSettle]);
  return children(text, setText);
}
/** A name of several words on two lines, as even as it gets. A long word is split only if narrowing it to fit would look squashed. */
function twoLines(name: string, room: number) {
  if (SPLIT[name]) return textWidth(name, 12) + 4 > room / 0.85 ? SPLIT[name] : name;
  const words = name.split(' ');
  const width = (text: string) => Math.max(...text.split('\n').map((line) => textWidth(line, 12)));
  return words.slice(1).map((_, i) => `${words.slice(0, i + 1).join(' ')}\n${words.slice(i + 1).join(' ')}`).reduce((a, b) => (width(b) < width(a) ? b : a), words.length > 1 ? `${words[0]}\n${words.slice(1).join(' ')}` : name);
}
/** The angle, seen from the middle of a box, at which this share of its rim ends, going clockwise from the top. */
function rimAngle(share: number, width: number, height: number) {
  if (share >= 1) return 360;
  const [w, h] = [width / 2, height / 2];
  let left = share * 4 * (w + h);
  let [x, y] = [0, -h];
  for (const [toX, toY] of [[w, -h], [w, h], [-w, h], [-w, -h], [0, -h]]) {
    const side = Math.abs(toX - x) + Math.abs(toY - y);
    const part = Math.min(1, left / side);
    [x, y, left] = [x + (toX - x) * part, y + (toY - y) * part, left - side * part];
    if (left <= 0) break;
  }
  return ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
}
/** What the button says that opens everything sharing a card. */
const levelsLabel = (b: { group?: unknown }, have: number, all: number) => `${b.group ? t('Alle ansehen') : t('Alle Stufen')} ${have}/${all} ›`;
/** A long name is split at a syllable, with a hyphen. */
const hyphenated = { hyphens: 'auto' } as object;
/** Lines of about equal length, so that no word is left alone on the last one. */
const balanced = { textWrap: 'balance' } as object;
const byDifficulty = (a: { rarity: number; need: number }, b: { rarity: number; need: number }) => a.rarity - b.rarity || a.need - b.need;

type Sort = 'new' | 'old' | 'hard' | 'easy' | 'name' | 'category';

export function Badges({ log }: { log: LogEntry[] }) {
  const colors = useColors();
  const screen = useWindowDimensions().width;
  // The room beside the emoji on a card that takes half the page.
  const room = (Math.min(screen, useContentWidth()) - 24) / 2 - 8 - 18 - 31;
  // Three category tiles in a row: what is left for a name beside its icon.
  const tileWidth = (Math.min(screen, useContentWidth()) - 24 - 16) / 3;
  // With room beside the counter and the help the search field stands in the row itself, else behind its symbol.
  const wide = Math.min(screen, useContentWidth()) - 24 - 150 >= 170;
  const tileRoom = (Math.min(screen, useContentWidth()) - 24 - 16) / 3 - 6 - 12 - 22 - 4;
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
  const [explaining, setExplaining] = useState(false);
  // Whether the worn badge shows its goal and effects.
  const [dressing, setDressing] = useState(false);
  const [pinned, setPins] = useState<string[]>([]);
  // The search field takes the row only once it is asked for.
  const [searching, setSearching] = useState(false);
  // The field has the cursor: its own rim says so, in place of the browser's.
  const [typing, setTyping] = useState(false);
  // Behind the funnel, as in the ranking: only what you already have.
  const [filter, setFilter] = useState(false);
  const [onlyEarned, setOnlyEarned] = useState(false);
  // Everything you have, as one list in the order you choose.
  const [list, setList] = useState(false);
  const [sort, setSort] = useState<Sort>('new');
  // How badges are drawn, apart from what the funnel picks: as cards or as rows.
  const [rows, setRows] = useState(false);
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
  // A single letter matches nearly everything, and drawing all of that stalls the typing.
  const needle = query.trim().length < 2 ? '' : query.trim().toLowerCase();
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
  const card = (b: (typeof all)[number], tier: typeof all | undefined, squeeze: number, narrow: number, tight: boolean) => {
    const unlocked = b.have >= b.need;
    const on = worn[0] === b.icon;
    const levelsText = tier && tier.length > 1 ? levelsLabel(b, done(tier), tier.length) : '';
    // The goal shares its row with the button.
    const inner = room + 31 - 38;
    // A goal that would fit on one line is broken into two, like the others around it.
    const single = goalLines(b.goal, tight ? inner / TIGHT : inner) === 1;
    let half = single ? Math.ceil(textWidth(b.goal, 12, 400) / 2) : 0;
    while (single && half < inner && goalLines(b.goal, half) > 2) half += 4;
    return (
        <View key={b.title} style={{ width: '50%', padding: 4 }}>
          {/* The level sits in the frame, with the progress or, once it is yours, the day you got it. */}
          <Framed effect={undefined} tag={<Text numberOfLines={1} style={{ color: colors.dim, fontSize: 12, lineHeight: 20, fontWeight: '700' }}>{`${b.level} · ${unlocked && input.earned[b.icon] ? new Date(input.earned[b.icon]).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: '2-digit' }) : `${b.have}/${b.need}`}`}</Text>}>
          <Shine rarity={unlocked ? b.rarity : -1} color={b.color}>
            <View style={{ flexGrow: 1, alignItems: 'center', gap: 4, borderRadius: 16, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 7, backgroundColor: colors.card, borderWidth: unlocked ? 2 : 1, borderStyle: unlocked ? 'solid' : 'dashed', borderColor: unlocked && b.rarity === 0 ? SILVER : b.color, opacity: unlocked ? 1 : 0.7 }}>
              {/* The name beside the emoji, to keep the card low; the emoji at the same place on every card. */}
              <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={{ fontSize: 22 }}>{unlocked ? b.icon : '🔒'}</Text>
                <Pressable
                  disabled={!levelsText}
                  accessibilityRole={levelsText ? 'button' : undefined}
                  accessibilityLabel={levelsText ? `${b.title}, ${levelsText}` : undefined}
                  onPress={() => setLevels(cardOf(b))}
                  style={{ flex: 1, alignItems: 'center' }}>
                  <Text {...{ lang: locale() }} style={[{ color: colors.text, fontSize: 13, lineHeight: 15, fontWeight: '700' }, hyphenated, balanced, { textAlign: 'center', alignSelf: 'stretch' }, squeeze < 1 && { width: `${100 / squeeze}%`, alignSelf: 'center', transform: [{ scaleX: squeeze }] }]}>{b.title}</Text>
                  {levelsText !== '' ? (
                    <View style={{ alignSelf: 'stretch', alignItems: 'center', overflow: 'hidden' }}>
                      {/* Laid out at its full width and then drawn narrower, like the names. */}
                      <Text numberOfLines={1} style={[{ color: colors.accent, fontSize: 12, lineHeight: 15 }, narrow < 1 && { width: textWidth(levelsText, 12, 400) + 2, transform: [{ scaleX: narrow }] }]}>{levelsText}</Text>
                    </View>
                  ) : (
                    // A second line on every card, so that what follows starts at the same height.
                    <Text style={{ color: colors.dim, fontSize: 12, lineHeight: 15 }}>{t('Einmalig')}</Text>
                  )}
                </Pressable>
              </View>
              {/* A search or the sorted view shows badges from everywhere: say where each one lives, and go there on a tap. */}
              {(needle !== '' || list || open === MINE) && (
                <Pressable accessibilityRole="button" onPress={() => { setOpen(b.category); setList(false); setQuery(''); setLevels(undefined); }}>
                  <Text style={{ color: colors.accent, fontSize: 12, textAlign: 'center' }}>{`${icons[b.category] ?? '🏅'} ${b.category} ›`}</Text>
                </Pressable>
              )}
              {/* Once it is yours the line is a soft glow in the badge's colour, fading out towards both ends. */}
              {unlocked ? (
                <View style={{ alignSelf: 'stretch', height: 1, opacity: 0.8, ...({ backgroundImage: `linear-gradient(90deg, transparent, ${b.rarity === 0 ? SILVER : b.color}, transparent)`, filter: `drop-shadow(0 0 3px ${b.rarity === 0 ? SILVER : b.color})` } as object) }} />
              ) : (
                <View style={{ alignSelf: 'stretch', borderTopWidth: 1, borderStyle: 'dashed', borderColor: b.color }} />
              )}
              {/* The goal sits beside the button that pins or wears: a card is only ever good for one of the two. */}
              <View style={{ marginTop: 'auto', alignSelf: 'stretch', flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                <View style={{ flex: 1, alignSelf: 'center', alignItems: 'center' }}>
                  <Text style={[{ color: colors.dim, fontSize: 12, textAlign: 'center' }, balanced, tight && { width: inner / TIGHT, transform: [{ scaleX: TIGHT }] }, single && { width: tight ? half + 2 : Math.min(inner, half + 2) }]}>{b.goal}</Text>
                </View>
                {/* A rimmed, raised circle, so that it reads as a button; filled in the accent colour once it is on. */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={unlocked || on ? (on ? t('✓ Getragen') : t('Tragen')) : pinned.includes(b.icon) ? t('📌 Angepinnt') : t('📌 Anpinnen')}
                  accessibilityState={{ selected: unlocked || on ? on : pinned.includes(b.icon) }}
                  hitSlop={8}
                  onPress={() => (unlocked || on ? (on ? api.setBadges([]) : wear(b)) : pin(b.icon))}
                  style={({ pressed }) => [{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: (unlocked || on ? on : pinned.includes(b.icon)) ? colors.accent : 'rgba(253, 246, 227, 0.3)', backgroundColor: (unlocked || on ? on : pinned.includes(b.icon)) ? colors.accent : colors.bg, boxShadow: '0 2px 6px rgba(0, 0, 0, 0.6)' }, pressed && { transform: [{ scale: 0.92 }] }]}>
                  <Text style={{ fontSize: 14 }}>{unlocked || on ? '🏷️' : '📌'}</Text>
                </Pressable>
              </View>
            </View>
          </Shine>
          </Framed>
        </View>
    );
  };
  // The same card, as wide as the page and low: the level sits in its frame here too.
  const row = (b: (typeof all)[number], tier: typeof all | undefined) => {
    const unlocked = b.have >= b.need;
    const on = worn[0] === b.icon;
    const active = unlocked || on ? on : pinned.includes(b.icon);
    const levelsText = tier && tier.length > 1 ? levelsLabel(b, done(tier), tier.length) : '';
    const color = unlocked && b.rarity === 0 ? SILVER : b.color;
    const elsewhere = needle !== '' || list || open === MINE;
    return (
      <View key={b.title} style={{ width: '100%', padding: 4 }}>
        <Framed effect={undefined} tag={<Text numberOfLines={1} style={{ color: colors.dim, fontSize: 12, lineHeight: 20, fontWeight: '700' }}>{`${b.level} · ${unlocked && input.earned[b.icon] ? new Date(input.earned[b.icon]).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: '2-digit' }) : `${b.have}/${b.need}`}`}</Text>}>
          <Shine rarity={unlocked ? b.rarity : -1} color={b.color}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 10, backgroundColor: colors.card, borderWidth: unlocked ? 2 : 1, borderStyle: unlocked ? 'solid' : 'dashed', borderColor: color, opacity: unlocked ? 1 : 0.7 }}>
              <Text style={{ fontSize: 22 }}>{unlocked ? b.icon : '🔒'}</Text>
              <View style={{ flex: 1 }}>
                <Pressable disabled={!levelsText} accessibilityRole={levelsText ? 'button' : undefined} onPress={() => setLevels(cardOf(b))} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{b.title}</Text>
                  {levelsText !== '' && <Text style={{ color: colors.accent, fontSize: 12 }}>{levelsText}</Text>}
                </Pressable>
                <Text style={[{ color: colors.dim, fontSize: 12 }, balanced]}>{b.goal}</Text>
                {elsewhere && (
                  <Pressable accessibilityRole="button" onPress={() => { setOpen(b.category); setList(false); setQuery(''); setLevels(undefined); }} style={{ alignSelf: 'flex-start' }}>
                    <Text style={{ color: colors.accent, fontSize: 12 }}>{`${icons[b.category] ?? '🏅'} ${b.category} ›`}</Text>
                  </Pressable>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={unlocked || on ? (on ? t('✓ Getragen') : t('Tragen')) : pinned.includes(b.icon) ? t('📌 Angepinnt') : t('📌 Anpinnen')}
                accessibilityState={{ selected: active }}
                hitSlop={8}
                onPress={() => (unlocked || on ? (on ? api.setBadges([]) : wear(b)) : pin(b.icon))}
                style={({ pressed }) => [{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: active ? colors.accent : 'rgba(253, 246, 227, 0.3)', backgroundColor: active ? colors.accent : colors.bg, boxShadow: '0 2px 6px rgba(0, 0, 0, 0.6)' }, pressed && { transform: [{ scale: 0.92 }] }]}>
                <Text style={{ fontSize: 14 }}>{unlocked || on ? '🏷️' : '📌'}</Text>
              </Pressable>
            </View>
          </Shine>
        </Framed>
      </View>
    );
  };
  const grid = { flexDirection: 'row', flexWrap: 'wrap', margin: -4 } as const;
  // Long names are drawn narrower, not smaller: all on one page by the same amount, as much as its longest word needs.
  const cards = (list: { b: (typeof all)[number]; tier?: typeof all }[]) => {
    if (rows) return list.map(({ b, tier }) => row(b, tier));
    const longest = Math.max(0, ...list.flatMap(({ b }) => b.title.split(/ |(?<=-)/).map((word) => textWidth(word))));
    const squeeze = longest > room ? Math.max(0.7, room / longest) : 1;
    const label = Math.max(0, ...list.map(({ b, tier }) => (tier && tier.length > 1 ? textWidth(levelsLabel(b, done(tier), tier.length), 12, 400) : 0)));
    // All goals or none, so that one page does not mix two widths.
    const tight = list.some(({ b }) => goalLines(b.goal, (room - 7) / TIGHT) < goalLines(b.goal, room - 7));
    return list.map(({ b, tier }) => card(b, tier, squeeze, label > room ? Math.max(0.7, room / label) : 1, tight));
  };

  // The tools of the page: small and rimmed like the buttons on the cards, filled once they are on.
  const tool = (on: boolean) => toolStyle(colors, on);
  const ink = (on: boolean) => (on ? colors.onAccent : colors.text);
  const round = (label: string, on: boolean, onPress: () => unknown, icon: ReactNode, testID?: string) => (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: on }} aria-pressed={on} hitSlop={5} onPress={onPress} style={({ pressed }) => [tool(on), { width: 34 }, pressed && { transform: [{ scale: 0.92 }] }]}>
      {icon}
    </Pressable>
  );

  /** One part of the button above; what is switched on lies darker. */
  const part = (label: string, on: boolean, onPress: () => unknown, icon: ReactNode, testID?: string, first?: boolean) => (
    <Pressable key={label} testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: on }} aria-pressed={on} hitSlop={{ top: 6, bottom: 6 }} onPress={onPress} style={({ pressed }) => [{ width: 36, flexDirection: 'row', alignItems: 'stretch', backgroundColor: on ? colors.accent : 'transparent' }, pressed && { opacity: 0.6 }]}>
      {!first && <View style={{ width: 1, marginVertical: 6, backgroundColor: 'rgba(253, 246, 227, 0.3)' }} />}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
    </Pressable>
  );

  const filterPart = () => part(t('Filter'), filter || onlyEarned || list, () => setFilter(!filter), <Funnel color={ink(filter || onlyEarned || list)} size={16} />, 'tour-badge-filter');
  const listPart = () => part(t('Als Liste'), rows, () => setRows(!rows), [0, 1, 2].map((line) => <View key={line} style={{ width: 14, height: 2, borderRadius: 1, marginVertical: 1, backgroundColor: ink(rows) }} />));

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
        <View style={grid}>{cards(tier.map((b) => ({ b })))}</View>
      </>
    );
  }

  return (
    <>
      {/* What you wear sits on top, dressed up like your card is for your friends. It stays when the filter or the search change what follows. */}
      {!open && wearing && (
        <Card tight effect={looks && { rarity: looks.rarity, color: looks.color, scene: looks.scene }}>
          {/* One line until tapped: on a phone the rest would fill half the screen. */}
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('Am Namen getragen')}: ${wearing.title}, ${t('💎 {n} Veredelungspunkte', { n: points(all, input.refined) })}`} accessibilityState={{ expanded: dressing }} hitSlop={10} onPress={() => setDressing(!dressing)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 20 }}>{wearing.icon}</Text>
            <Text numberOfLines={1} style={{ flex: 1, color: looks?.color ?? wearing.color, fontSize: 16, fontWeight: '700' }}>{wearing.title}</Text>
            <Text style={{ color: colors.dim, fontSize: 13, fontWeight: '700' }}>{`💎 ${points(all, input.refined)}`}</Text>
            <Chevron dir={dressing ? 'up' : 'down'} color={colors.dim} size={18} />
          </Pressable>
          {dressing && (
            <>
              <Text style={{ color: colors.dim, fontSize: 13 }}>{wearing.goal}</Text>
              <EffectPicker all={all} badge={wearing} worn={worn} earned={ripe} refined={input.refined} onWear={(icons) => api.setBadges(icons)} onRefine={(rarity) => buy(wearing, rarity)} extra={
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => api.setBadges([])} style={({ pressed }) => [{ height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(253, 246, 227, 0.3)', backgroundColor: colors.bg, boxShadow: '0 2px 6px rgba(0, 0, 0, 0.6)' }, pressed && { transform: [{ scale: 0.92 }] }]}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{`✕ ${t('Ablegen')}`}</Text>
              </Pressable>
              } />
            </>
          )}
        </Card>
      )}
      {!open && goals.length > 0 && (
          // The heading sits in the frame, as the points do on the worn badge.
          <Framed effect={undefined} tag={<Text numberOfLines={1} style={{ color: colors.dim, fontSize: 12, lineHeight: 20, fontWeight: '700' }}>{t('📌 Angepinnt')}</Text>}>
            <Card outline>
            {goals.map((b) => (
              <View key={b.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 22 }}>{b.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{b.title}</Text>
                  <Text style={[{ color: colors.dim, fontSize: 13 }, balanced]}>{`${b.goal} · ${b.have}/${b.need}`}</Text>
                </View>
                <Chip icon="❌" label={t('Lösen')} onPress={() => pin(b.icon)} />
              </View>
            ))}
            </Card>
          </Framed>
      )}
      {/* One row for everything: how far you are, which also leads to what you have, and the tools. */}
      <View testID="tour-badges" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 }}>
        {!wide && (searching || query !== '') ? (
          <>
            <View style={{ flex: 1 }}>
              <Settled value={query} onSettle={setQuery}>
                {(text, type) => <Input autoFocus placeholder={t('🔍 Abzeichen suchen')} value={text} onChangeText={type} />}
              </Settled>
            </View>
            {round(t('Schließen'), false, () => { setQuery(''); setSearching(false); }, <Text style={{ color: colors.text, fontSize: 18 }}>✕</Text>)}
          </>
        ) : (
          <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('Meine Abzeichen')}: ${t('{done} von {all} freigeschaltet', { done: done(all), all: all.length })}`}
          disabled={done(all) === 0}
          hitSlop={5}
          onPress={() => { if (open === MINE) return leaveAll(); setList(false); setLevels(undefined); setOpen(MINE); }}
          style={({ pressed }) => [tool(false), { overflow: 'hidden', paddingHorizontal: 12 }, !wide && { marginRight: 'auto' }, open === MINE && { borderColor: colors.accent }, pressed && { opacity: 0.7 }]}>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: all.length, now: done(all) }}
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${(done(all) / all.length) * 100}%`, backgroundColor: colors.accent, opacity: 0.3 }} />
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{`🏅 ${done(all)}/${all.length}`}</Text>
        </Pressable>
        {wide ? (
          // The search field with filter and list at its right end; they make way for what you type.
          <View testID="tour-badge-search" style={[tool(false), { flex: 1, flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden' }, typing && { borderColor: colors.accent }]}>
            {/* Drawn like the symbols at the other end. */}
            <View pointerEvents="none" style={{ justifyContent: 'center', paddingLeft: 10 }}>
              <Magnifier color={colors.text} size={16} />
            </View>
            <Settled value={query} onSettle={setQuery}>
              {(text, type) => (
                <>
                <TextInput accessibilityLabel={t('🔍 Abzeichen suchen')} placeholder={t('Suchen')} placeholderTextColor={colors.dim} value={text} onChangeText={type} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} style={[{ flex: 1, minWidth: 0, paddingLeft: 6, paddingRight: 2, color: colors.text, fontSize: 15 }, { outlineStyle: 'none' } as object]} />
                {text === '' ? (
                  <>
                    {filterPart()}
                    {listPart()}
                  </>
                ) : (
                  part(t('Schließen'), false, () => type(''), <Text style={{ color: colors.text, fontSize: 15 }}>✕</Text>, undefined, true)
                )}
                </>
              )}
            </Settled>
          </View>
        ) : (
          /* One button in parts, like the one that announces a drink: search, filter and the way they are drawn. */
          <View style={[tool(false), { flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden' }]}>
            {part(t('🔍 Abzeichen suchen'), false, () => setSearching(true), <Magnifier color={colors.text} size={16} />, 'tour-badge-search', true)}
            {filterPart()}
            {listPart()}
          </View>
        )}
        <Help label={t('Erklärung')} on={explaining} onPress={() => setExplaining(!explaining)} />
          </>
        )}
      </View>
      {explaining && (
        <Card>
          {([
            ['🏷️ Tragen', 'Eines davon kannst du am Namen tragen. Tippe die Box oben an, um Farbe und Animation zu wählen oder es abzulegen.'],
            ['📌 Anpinnen', 'Was du noch nicht hast, kannst du anpinnen. Es steht dann mit deinem Fortschritt oben auf der Seite.'],
            ['🃏 Karten', 'Ähnliche Abzeichen teilen sich eine Karte mit dem nächsten, das du erreichen kannst. Ein Tipp auf den Namen zeigt alle Stufen.'],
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
      )}
      {filter && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Option label={t('Nur erhaltene')} on={onlyEarned} onPress={() => setOnlyEarned(!onlyEarned)} role="switch" />
            <Option label={t('Sortieren')} on={list} onPress={() => setList(!list)} role="switch" />
          </View>
          {(list || rows) && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([['new', t('Neueste')], ['old', t('Älteste')], ['hard', t('Schwerste')], ['easy', t('Leichteste')], ['name', t('Name')], ['category', t('Kategorie')]] as const).map(([key, label]) => <Option key={key} narrow label={label} on={sort === key} onPress={() => setSort(key)} role="radio" />)}
            </View>
          )}
        </View>
      )}
      {(onlyEarned || list) && done(all) === 0 && <T dim>{t('Du hast noch keine Abzeichen. Sie kommen mit dem ersten Check-in.')}</T>}
      {needle !== '' && found.length === 0 && <T dim>{t('Kein Abzeichen passt dazu.')}</T>}
      {!list && found.length > 0 && <View style={grid}>{cards([...found].sort(byDifficulty).map((b) => ({ b })))}</View>}
      {/* Sorted or as rows, what you have shows from all categories at once. */}
      {list && <View style={grid}>{cards(sorted.map((b) => ({ b, tier: all.filter((x) => cardOf(x) === cardOf(b)).sort((x, y) => x.need - y.need) })))}</View>}
      {!list && !needle && !open && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 12 }}>
          {[...new Set(shown.map((b) => b.category))].sort((a, b) => place(a) - place(b)).map((category, _, categories) => {
            // All names narrowed alike, as far as the longest word needs.
            const widest = (name: string) => Math.max(...twoLines(name, tileRoom).split('\n').map((line) => textWidth(line, 12)));
            const longest = Math.max(...categories.map(widest));
            const narrowed = Math.max(0.74, Math.min(1, tileRoom / (longest + 4)));
            const list = all.filter((b) => b.category === category);
            return (
              <View key={category} style={{ flexBasis: '30%', flexGrow: 1 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpen(category)}
                // The rim is the progress bar: it runs clockwise from the top, as far round as the category is done.
                style={[{ flexGrow: 1, borderRadius: 16, padding: 3 }, { backgroundImage: `conic-gradient(color-mix(in srgb, ${colors.accent} 45%, transparent) ${rimAngle(done(list) / list.length, tileWidth, 54)}deg, rgba(253, 246, 227, 0.14) 0)` } as object]}>
                <View style={{ flexGrow: 1, justifyContent: 'center', borderRadius: 13, backgroundColor: colors.card, paddingVertical: 8, paddingHorizontal: 6 }}>
                {/* Like a badge card: the icon beside the name, the count under the name. */}
                <View style={{ flexGrow: 1, minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 20 }}>{icons[category] ?? '🏅'}</Text>
                  <View style={{ width: tileRoom }}>
                    <Text {...{ lang: locale() }} style={[{ color: colors.text, fontSize: 12, lineHeight: 15, fontWeight: '600' }, hyphenated, narrowed < 1 && { width: `${100 / narrowed}%`, maxWidth: `${100 / narrowed}%`, transform: [{ scaleX: narrowed }], transformOrigin: 'left' }]}>{twoLines(category, tileRoom)}</Text>
                  </View>
                </View>
                </View>
              </Pressable>
              {/* The count sits on the rim, like the heading of a badge card. */}
              <View pointerEvents="none" style={{ position: 'absolute', bottom: -7, left: 14, paddingHorizontal: 5, borderRadius: 7, backgroundColor: colors.bg }}>
                <Text style={{ color: done(list) === list.length ? colors.accent : colors.dim, fontSize: 11, lineHeight: 14, fontWeight: '700' }}>{`${done(list) === list.length ? '✓ ' : ''}${done(list)}/${list.length}`}</Text>
              </View>
              </View>
            );
          })}
        </View>
      )}
      {!list && !needle && open === MINE && (
        <>
          {back(t('‹ Alle Kategorien'), leaveAll)}
          <T big>{`🏅 ${t('Meine Abzeichen')}`}</T>
          <View style={grid}>{cards(sorted.map((b) => ({ b, tier: all.filter((x) => cardOf(x) === cardOf(b)).sort((x, y) => x.need - y.need) })))}</View>
        </>
      )}
      {!list && !needle && !!open && open !== MINE && (
        <>
          {back(t('‹ Alle Kategorien'), leaveAll)}
          <T big>{`${icons[open] ?? '🏅'} ${open}`}</T>
          {(open === t('Gastgeber') || open === t('Orte')) && !home && <T dim>{t('Lege zuerst unter Profil → Meine Orte dein Zuhause fest.')}</T>}
          <View style={grid}>
          {(() => {
            const list = all.filter((b) => b.category === open);
            // One card for each series or group: of a series the lowest tier not reached yet, or the top one when all
            // are; of a group the one that can be got next. With the filter only what you have.
            return cards([...new Set(shown.filter((b) => b.category === open).map(cardOf))]
              .map((key) => list.filter((b) => cardOf(b) === key).sort((a, b) => a.need - b.need))
              .map((tier) => {
                const have = tier.filter((b) => b.have >= b.need);
                const shown = tier[0].group ? nextOf(onlyEarned ? have : tier) : onlyEarned ? have.at(-1)! : tier.find((b) => b.have < b.need) ?? tier[tier.length - 1];
                return { tier, shown };
              })
              // Easiest first, by the colour that is on screen.
              .sort((a, b) => byDifficulty(a.shown, b.shown))
              .map(({ tier, shown }) => ({ b: shown, tier })));
          })()}
          </View>
        </>
      )}
    </>
  );
}
