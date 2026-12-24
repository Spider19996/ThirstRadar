// SPDX-License-Identifier: GPL-3.0-or-later
// How you feel, apart from any drink. It goes away by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Mood as Feeling } from '@/data/types';
import { t } from '@/lib/i18n';
import { clock } from '@/lib/dates';
import { onTourClose } from '@/lib/tour';
import { useContentWidth, useWide } from '@/ui/layout';
import { useData } from '@/lib/useData';
import { Plus, T, useColors } from '.';
import { EmojiPicker } from './EmojiPicker';

const load = () => api.moods();


/** The moods: your friends' for the top of the list, and yours as a button that floats at the bottom right. */
export function useMood(/** Called when the mood menu opens, so that the page can close its other menu. */ onOpen?: () => unknown) {
  const [moods, reload] = useData<Feeling[]>(load, []);
  const colors = useColors();
  const maxWidth = useContentWidth();
  const wide = useWide();
  const [open, setOpen] = useState(false);
  useEffect(() => onTourClose(() => setOpen(false)), []);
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
  return {
    others: others.length > 0 && (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {others.map((m) => (
          <View key={m.userId} style={{ borderRadius: 999, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 4 }}>
            <Text style={{ color: colors.text, fontSize: 14 }}>{`${m.emoji} ${m.name}`}</Text>
          </View>
        ))}
      </View>
    ),
    // Takes no room itself: it hangs above whatever comes below it.
    floating: (
      // As wide as the content, so that on a wide screen the button stays by it and not by the window's edge.
      <View style={{ height: 0, zIndex: 1, width: '100%', maxWidth, alignSelf: 'center' }}>
        {/* On a wide screen the bar below reaches up by 20. */}
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 8, right: 8, bottom: wide ? 26 : 6, alignItems: 'flex-end', gap: 8 }}>
          {open && (
            <View style={{ alignSelf: 'stretch', gap: 8, borderRadius: 12, backgroundColor: colors.card, padding: 10, boxShadow: '0 2px 12px rgba(0,0,0,0.5)' }}>
              <T dim>{t('🙂 Stimmung zeigen')}</T>
              <EmojiPicker store="moodFavorites" selected={(emoji) => mine?.emoji === emoji} onPick={(emoji) => set(mine?.emoji === emoji ? null : emoji)} />
            </View>
          )}
          <Pressable
            testID="tour-mood"
            accessibilityRole="button"
            accessibilityLabel={mine ? t('Deine Stimmung: {mood} bis {time} Uhr', { mood: mine.emoji, time: clock(mine.until) }) : t('🙂 Stimmung zeigen')}
            accessibilityState={{ expanded: open }}
            onPress={() => {
              if (!open) onOpen?.();
              setOpen(!open);
            }}
            style={{ borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.accent, paddingHorizontal: 14, height: 46, flexDirection: 'row', alignItems: 'center', gap: 6, boxShadow: '0 2px 10px rgba(0,0,0,0.5)' }}>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>{mine ? `${mine.emoji} ${clock(mine.until)}` : '🙂'}</Text>
            {!mine && <Plus size={13} color={colors.text} />}
          </Pressable>
        </View>
      </View>
    ),
    close: () => setOpen(false),
  };
}
