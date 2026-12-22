// SPDX-License-Identifier: GPL-3.0-or-later
// Every emoji in tabs, as on a keyboard, with a search over their names.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { locale, t } from '@/lib/i18n';
import { later, useLater } from '@/lib/later';
import { Chip, Input, showError, T, useColors } from '.';

const all = later(() => import('@/lib/emojis'));

const search = ({ EMOJI_NAMES_DE, EMOJI_NAMES_EN }: typeof import('@/lib/emojis'), query: string) => {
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
  // Until the list is there, the favourites are.
  const [list, failed] = useLater(all);
  const groups = list?.EMOJI_GROUPS ?? [];
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const sortable = !!onReorder && !tab && !needle;
  // The order while something is being dragged.
  const [draft, setDraft] = useState<{ order: string[]; lifted: string }>();
  const held = useRef<{ emoji: string; timer?: ReturnType<typeof setTimeout>; dragging: boolean; moved: boolean }>(null);
  const emojis = needle ? (list ? search(list, needle) : []) : tab ? groups[tab - 1].emojis.split(' ') : (draft?.order ?? first);
  const pick = (emoji: string) => Promise.resolve(onPick(emoji)).catch(showError);

  const cell = (emoji: string) => ({ width: '12.5%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: selected(emoji) ? colors.accent : 'transparent' }) as const;
  const drop = () => {
    const h = held.current;
    if (!h) return;
    clearTimeout(h.timer);
    held.current = null;
    if (h.dragging && draft) Promise.resolve(onReorder?.(draft.order)).catch(showError);
    else if (!h.moved) pick(h.emoji);
    setDraft(undefined);
  };

  return (
    <View style={{ gap: 8 }}>
      <Input placeholder={t('🔍 Emoji suchen')} value={query} onChangeText={setQuery} autoCapitalize="none" />
      {!needle && (
        <View style={{ flexDirection: 'row' }}>
          {[{ icon: '⭐', name: 'Favoriten' }, ...groups].map((group, i) => (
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
      {!list && failed && <T dim>{t('Konnte nicht geladen werden. Bist du online?')}</T>}
      {!!needle && !!list && emojis.length === 0 && <T dim>{t('Nichts gefunden.')}</T>}
      {!needle && emojis.length === 0 && <T dim>{t('Noch keine Favoriten.')}</T>}
      {/* As tall as the emojis are, up to six rows: only a long tab scrolls. Every tab starts at the top. */}
      <ScrollView key={tab} nestedScrollEnabled style={{ flexGrow: 0, maxHeight: 240 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {emojis.map((emoji) =>
          sortable ? (
            // Plain elements: dragging needs the pointer itself, and the page must not scroll meanwhile.
            <div
              key={emoji}
              role="button"
              data-emoji={emoji}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const h: NonNullable<typeof held.current> = { emoji, dragging: false, moved: false };
                h.timer = setTimeout(() => {
                  h.dragging = true;
                  setDraft({ order: [...first], lifted: emoji });
                }, 350);
                held.current = h;
              }}
              onPointerMove={(e) => {
                const h = held.current;
                if (!h) return;
                if (!h.dragging) {
                  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) {
                    h.moved = true;
                    clearTimeout(h.timer);
                  }
                  return;
                }
                const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-emoji]')?.getAttribute('data-emoji');
                if (!over || over === h.emoji) return;
                setDraft((d) => {
                  if (!d) return d;
                  const order = d.order.filter((o) => o !== d.lifted);
                  order.splice(d.order.indexOf(over), 0, d.lifted);
                  return { ...d, order };
                });
              }}
              onPointerUp={drop}
              onPointerCancel={() => {
                clearTimeout(held.current?.timer);
                held.current = null;
                setDraft(undefined);
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ width: '12.5%', height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, fontSize: 24, cursor: 'grab', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', background: selected(emoji) ? colors.accent : 'transparent', transform: draft?.lifted === emoji ? 'scale(1.35)' : undefined }}>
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
export function EmojiPicker({ store, initial = [], selected, onPick }: { store: string; /** Favourites until you choose your own. */ initial?: readonly string[]; selected: (emoji: string) => boolean; onPick: (emoji: string) => unknown }) {
  const [favourites, setFavourites] = useState<readonly string[]>(initial);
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
