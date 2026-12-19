// SPDX-License-Identifier: GPL-3.0-or-later
// Every emoji in tabs, as on a keyboard, with a search over their names.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { EMOJI_GROUPS, EMOJI_NAMES_DE, EMOJI_NAMES_EN } from '@/lib/emojis';
import { locale, t } from '@/lib/i18n';
import { Chip, Input, showError, T, useColors } from '.';

const search = (query: string) => {
  const names = locale().startsWith('de') ? EMOJI_NAMES_DE : EMOJI_NAMES_EN;
  return names.split('\n').flatMap((line) => {
    const [emoji, words] = line.split('\t');
    return words.includes(query) ? [emoji] : [];
  }).slice(0, 80);
};

type Props = {
  /** Fills the tab in front, the favourites or suggestions. */
  first: readonly string[];
  selected: (emoji: string) => boolean;
  onPick: (emoji: string) => unknown;
  /** Lets the front tab be sorted: hold one and drag it. */
  onReorder?: (next: string[]) => unknown;
};

function EmojiGrid({ first, selected, onPick, onReorder }: Props) {
  const colors = useColors();
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const sortable = !!onReorder && !tab && !needle;
  // While something is being dragged: which one, and the slot it would drop into. The elements stay in their
  // places and only slide, and the held one follows the finger without rendering anything, so that it stays smooth.
  const [draft, setDraft] = useState<{ lifted: string; to: number }>();
  const held = useRef<{ emoji: string; x: number; y: number; timer?: ReturnType<typeof setTimeout>; dragging: boolean; moved: boolean }>(null);
  const emojis = needle ? search(needle) : tab ? EMOJI_GROUPS[tab - 1].emojis.split(' ') : first;
  const pick = (emoji: string) => Promise.resolve(onPick(emoji)).catch(showError);

  const cell = (emoji: string) => ({ width: '12.5%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: selected(emoji) ? colors.accent : 'transparent' }) as const;
  const moveTo = (order: readonly string[], emoji: string, to: number) => {
    const next = order.filter((o) => o !== emoji);
    next.splice(to, 0, emoji);
    return next;
  };
  const order = draft && moveTo(first, draft.lifted, draft.to);
  /** How far an emoji has to slide from where it stands to make room, in cells of its own size. */
  const slide = (emoji: string, i: number) => {
    const j = order!.indexOf(emoji);
    return `translate(${((j % 8) - (i % 8)) * 100}%, ${(Math.floor(j / 8) - Math.floor(i / 8)) * 100}%)`;
  };
  const drop = (el: HTMLElement) => {
    const h = held.current;
    if (!h) return;
    clearTimeout(h.timer);
    held.current = null;
    el.style.transform = '';
    if (order) Promise.resolve(onReorder?.(order)).catch(showError);
    else if (!h.moved) pick(h.emoji);
    setDraft(undefined);
  };

  return (
    <View style={{ gap: 8 }}>
      <Input placeholder={t('🔍 Emoji suchen')} value={query} onChangeText={setQuery} autoCapitalize="none" />
      {!needle && (
        <View style={{ flexDirection: 'row' }}>
          {[{ icon: '⭐', name: 'Favoriten' }, ...EMOJI_GROUPS].map((group, i) => (
            <Pressable
              key={group.icon}
              accessibilityRole="tab"
              accessibilityLabel={t(group.name)}
              accessibilityState={{ selected: tab === i }}
              onPress={() => setTab(i)}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 4, borderBottomWidth: 2, borderBottomColor: tab === i ? colors.accent : 'transparent' }}>
              <Text style={{ fontSize: 17 }}>{group.icon}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!needle && emojis.length === 0 && <T dim>{t('Nichts gefunden.')}</T>}
      {!needle && emojis.length === 0 && <T dim>{t('Noch keine Favoriten.')}</T>}
      {/* As tall as the emojis are, up to six rows: only a long tab scrolls. Every tab starts at the top. */}
      <ScrollView key={tab} nestedScrollEnabled style={{ flexGrow: 0, maxHeight: 240 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {emojis.map((emoji, i) =>
          sortable ? (
            // Plain elements: dragging needs the pointer itself, and the page must not scroll meanwhile.
            <div
              key={emoji}
              role="button"
              data-emoji={emoji}
              onPointerDown={(e) => {
                const el = e.currentTarget;
                el.setPointerCapture(e.pointerId);
                const h: NonNullable<typeof held.current> = { emoji, x: e.clientX, y: e.clientY, dragging: false, moved: false };
                h.timer = setTimeout(() => {
                  h.dragging = true;
                  el.style.transform = 'scale(1.35)';
                  setDraft({ lifted: emoji, to: i });
                }, 350);
                held.current = h;
              }}
              onPointerMove={(e) => {
                const h = held.current;
                if (!h) return;
                const x = e.clientX - h.x;
                const y = e.clientY - h.y;
                if (!h.dragging) {
                  // A finger never rests quite still: only a real move gives up the press.
                  if (Math.hypot(x, y) > 10) {
                    h.moved = true;
                    clearTimeout(h.timer);
                  }
                  return;
                }
                const el = e.currentTarget;
                el.style.transform = `translate(${x}px, ${y}px) scale(1.35)`;
                const col = Math.min(7, Math.max(0, Math.floor((el.offsetLeft + el.offsetWidth / 2 + x) / el.offsetWidth)));
                const row = Math.max(0, Math.floor((el.offsetTop - el.parentElement!.offsetTop + el.offsetHeight / 2 + y) / el.offsetHeight));
                const to = Math.min(first.length - 1, row * 8 + col);
                setDraft((d) => (d && d.to !== to ? { ...d, to } : d));
              }}
              onPointerUp={(e) => drop(e.currentTarget)}
              onPointerCancel={(e) => {
                clearTimeout(held.current?.timer);
                held.current = null;
                e.currentTarget.style.transform = '';
                setDraft(undefined);
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ width: '12.5%', height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, fontSize: 24, cursor: 'grab', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', background: selected(emoji) ? colors.accent : 'transparent',
                // The held one gets its transform by hand (above); leaving it out here keeps React from undoing it.
                ...(draft?.lifted === emoji ? { position: 'relative', zIndex: 1 } : { transform: draft ? slide(emoji, i) : undefined, transition: draft ? 'transform 150ms' : undefined }) }}>
              {emoji}
            </div>
          ) : (
            <Pressable key={emoji} accessibilityRole="button" accessibilityState={{ selected: selected(emoji) }} onPress={() => pick(emoji)} style={cell(emoji)}>
              <Text style={{ fontSize: 24 }}>{emoji}</Text>
            </Pressable>
          ),
        )}
      </ScrollView>
    </View>
  );
}

/** The picker with favourites of your own, kept under `store`: the same wherever emojis are chosen. */
export function EmojiPicker({ store, selected, onPick }: { store: string; selected: (emoji: string) => boolean; onPick: (emoji: string) => unknown }) {
  const [favourites, setFavourites] = useState<readonly string[]>([]);
  const [editing, setEditing] = useState(false);
  const [hint, setHint] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(store).then((f) => f && setFavourites(JSON.parse(f)));
  }, [store]);
  const keep = async (next: readonly string[]) => {
    setFavourites(next);
    await AsyncStorage.setItem(store, JSON.stringify(next));
  };
  return (
    <>
      <EmojiGrid
        first={favourites}
        selected={(emoji) => (editing ? favourites.includes(emoji) : selected(emoji))}
        onPick={(emoji) => (editing ? keep(favourites.includes(emoji) ? favourites.filter((e) => e !== emoji) : [...favourites, emoji]) : onPick(emoji))}
        onReorder={editing ? keep : undefined}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip wide label={editing ? t('Fertig') : t('✏️ Favoriten bearbeiten')} onPress={() => setEditing(!editing)} />
        {editing && <Chip icon="ⓘ" label={t('Erklärung')} selected={hint} onPress={() => setHint(!hint)} />}
      </View>
      {editing && hint && <T dim>{t('Antippen wählt deine Favoriten aus. Gedrückt halten und ziehen sortiert sie.')}</T>}
    </>
  );
}
