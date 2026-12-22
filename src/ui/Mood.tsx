// SPDX-License-Identifier: GPL-3.0-or-later
// How you feel, apart from any drink. It goes away by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';

import { api } from '@/data';
import type { Mood as Feeling } from '@/data/types';
import { t } from '@/lib/i18n';
import { clock } from '@/lib/dates';
import { useData } from '@/lib/useData';
import { Plus, T, useColors } from '.';
import { EmojiPicker } from './EmojiPicker';
import { Updating } from './Loading';

const load = () => api.moods();


/** The heading of the list below, with your mood as a small button beside it. */
export function Mood({ title, children, busy, onOpen }: { title: string; children?: ReactNode; /** Shows beside the heading when the list may be behind. */ busy?: boolean; /** Called when the mood menu opens, so that the page can close its other menu. */ onOpen?: () => unknown }) {
  const { width } = useWindowDimensions();
  const [moods, reload] = useData<Feeling[]>(load, []);
  const colors = useColors();
  const [open, setOpen] = useState(false);
  // Shown at once; sending it to your friends takes a moment.
  const [chosen, setChosen] = useState<{ emoji: string; until: number } | null>();
  const latest = useRef(0);
  const mine = chosen === undefined ? moods.find((m) => m.mine) : chosen;
  const set = async (emoji: string | null) => {
    const turn = ++latest.current;
    const hours = Number(await AsyncStorage.getItem('moodHours')) || 4;
    if (turn !== latest.current) return;
    setChosen(emoji ? { emoji, until: Date.now() + hours * 3_600_000 } : null);
    try {
      await api.setMood(emoji, hours);
      await reload();
    } finally {
      // Only the newest tap hands over to what is really stored.
      if (turn === latest.current) setChosen(undefined);
    }
  };

  const others = moods.filter((m) => !m.mine);
  return (
    // No card around it: the heading stands free, as on the other tabs.
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {/* Never breaks: on a narrow phone, or in a language with more letters, it gets smaller. */}
          <Text numberOfLines={1} style={{ flexShrink: 1, color: colors.text, fontWeight: '700', fontSize: Math.min(24, (width - (mine ? 140 : 100)) / ((title.length + 3) * 0.55)) }}>{`🍻 ${title}`}</Text>
          {busy && <Updating />}
        </View>
        <Pressable
          testID="tour-mood"
          accessibilityRole="button"
          accessibilityLabel={mine ? t('Deine Stimmung: {mood} bis {time} Uhr', { mood: mine.emoji, time: clock(mine.until) }) : t('🙂 Stimmung zeigen')}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            if (!open) onOpen?.();
            setOpen(!open);
          }}
          style={{ borderRadius: 999, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{mine ? `${mine.emoji} ${clock(mine.until)}` : '🙂'}</Text>
          {!mine && <Plus size={13} color={colors.text} />}
        </Pressable>
      </View>
      {others.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {others.map((m) => (
            <View key={m.userId} style={{ borderRadius: 999, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 4 }}>
              <Text style={{ color: colors.text, fontSize: 14 }}>{`${m.emoji} ${m.name}`}</Text>
            </View>
          ))}
        </View>
      )}
      {open && (
        <View style={{ gap: 8, borderRadius: 12, backgroundColor: colors.card, padding: 10 }}>
          <T dim>{t('🙂 Stimmung zeigen')}</T>
          <EmojiPicker store="moodFavorites" selected={(emoji) => mine?.emoji === emoji} onPick={(emoji) => set(mine?.emoji === emoji ? null : emoji)} />
        </View>
      )}
      {children}
    </View>
  );
}
