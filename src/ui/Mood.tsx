// SPDX-License-Identifier: GPL-3.0-or-later
// How you feel, apart from any drink. It goes away by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Mood as Feeling } from '@/data/types';
import { locale, t } from '@/lib/i18n';
import { useData } from '@/lib/useData';
import { Card, Chip, EmojiInput, T, useColors } from '.';

// Sorted like on a keyboard. The first tab holds your favourites.
const GROUPS: { icon: string; name: string; emojis: string[] }[] = [
  { icon: '😀', name: 'Gesichter', emojis: ['🤩', '😄', '🤣', '😊', '😍', '😎', '🥳', '🙂', '😇', '🤓', '🤪', '🫠', '🤔', '😐', '🙄', '😬', '😴', '🥱', '😩', '😢', '😭', '😤', '😡', '🤯', '🥵', '🥶', '🤒', '🤢', '🥴', '🤗', '🫡'] },
  { icon: '🍻', name: 'Essen und Trinken', emojis: ['🍻', '🍺', '🍷', '🥂', '🍸', '🍹', '🥃', '🍾', '☕', '🫖', '🧃', '💧', '🍕', '🍔', '🌭', '🥨', '🍟', '🥗', '🍝', '🍦', '🍰'] },
  { icon: '⚽', name: 'Unterwegs', emojis: ['🏠', '🏖️', '⛺', '🌳', '💼', '📚', '🎮', '⚽', '🏋️', '🚴', '🏃', '🛌', '🎵', '🎬', '🎉', '💃', '🕺', '🚗', '🚆', '✈️'] },
  { icon: '❤️', name: 'Zeichen', emojis: ['❤️', '💔', '🔥', '✨', '⭐', '👍', '👎', '💪', '🙏', '👀', '💤', '💯', '❓', '❗', '🆘', '👻'] },
];
const MOODS = ['🤩', '😄', '😎', '🥳', '🙂', '😐', '😴', '🥱', '😩', '😢', '😡', '🤒', '🥵', '🤔', '🍻', '🏠'];
const load = () => api.moods();

const until = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

/** The heading of the list below, with your mood as a small button beside it. */
export function Mood({ title }: { title: string }) {
  const [moods, reload] = useData<Feeling[]>(load, []);
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [favourites, setFavourites] = useState(MOODS);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState(0);
  useEffect(() => {
    AsyncStorage.getItem('moodFavorites').then((f) => f && setFavourites(JSON.parse(f)));
  }, []);
  const toggle = async (emoji: string) => {
    const next = favourites.includes(emoji) ? favourites.filter((e) => e !== emoji) : [...favourites, emoji];
    setFavourites(next);
    await AsyncStorage.setItem('moodFavorites', JSON.stringify(next));
  };
  const mine = moods.find((m) => m.mine);
  const set = async (emoji: string | null) => {
    await api.setMood(emoji, Number(await AsyncStorage.getItem('moodHours')) || 8);
    await reload();
  };

  const others = moods.filter((m) => !m.mine);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flexShrink: 1 }}>
          <T big>{title}</T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mine ? t('Deine Stimmung: {mood} bis {time} Uhr', { mood: mine.emoji, time: until(mine.until) }) : t('🙂 Stimmung zeigen')}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={{ borderRadius: 999, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{mine ? `${mine.emoji} ${until(mine.until)}` : '🙂 ＋'}</Text>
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
        <Card>
          <T dim>{t('🙂 Stimmung zeigen')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {['⭐', ...GROUPS.map((g) => g.icon)].map((icon, index) => (
              <Chip key={icon} wide icon={icon} label={index ? t(GROUPS[index - 1].name) : t('Favoriten')} selected={tab === index} onPress={() => setTab(index)} />
            ))}
          </View>
          <T dim>{tab ? t(GROUPS[tab - 1].name) : t('Favoriten')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(tab ? GROUPS[tab - 1].emojis : favourites).map((emoji) => (
              <Chip
                key={emoji}
                icon={emoji}
                label={emoji}
                selected={editing ? favourites.includes(emoji) : mine?.emoji === emoji}
                onPress={() => (editing ? toggle(emoji) : set(mine?.emoji === emoji ? null : emoji))}
              />
            ))}
          </View>
          {editing && <EmojiInput label={t('Zu den Favoriten')} onAdd={(emoji) => (favourites.includes(emoji) ? undefined : toggle(emoji))} />}
          {editing && <T dim>{t('Antippen wählt deine Favoriten aus.')}</T>}
          <Chip label={editing ? t('Fertig') : t('✏️ Favoriten bearbeiten')} onPress={() => setEditing(!editing)} />
        </Card>
      )}
    </>
  );
}
