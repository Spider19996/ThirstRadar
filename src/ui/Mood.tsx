// SPDX-License-Identifier: GPL-3.0-or-later
// How you feel, apart from any drink. It goes away by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Mood as Feeling } from '@/data/types';
import { locale, t } from '@/lib/i18n';
import { useData } from '@/lib/useData';
import { Card, Chip, Input, showError, T, useColors } from '.';

// The favourites to start with, and more to pick from after a long press.
const MORE = ['🤣', '😊', '😍', '🤪', '😇', '🤓', '🫠', '😬', '🙄', '😤', '😭', '🤯', '🥶', '🤢', '🥴', '🤗', '🫡', '💪', '🎉', '🍷', '☕', '🏖️', '💼', '📚', '🎮', '⚽', '🚴', '🛌', '❤️', '💔', '🔥', '👻'];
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
  const [custom, setCustom] = useState('');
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
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(editing ? [...new Set([...favourites, ...MOODS, ...MORE])] : favourites).map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={emoji}
                accessibilityState={{ selected: editing ? favourites.includes(emoji) : mine?.emoji === emoji }}
                onPress={() => (editing ? toggle(emoji) : set(mine?.emoji === emoji ? null : emoji)).catch(showError)}
                onLongPress={() => setEditing(!editing)}
                // A long press on a phone would otherwise open the text menu.
                {...{ onContextMenu: (e: { preventDefault(): void }) => e.preventDefault() }}
                style={{ width: 44, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: (editing ? favourites.includes(emoji) : mine?.emoji === emoji) ? colors.accent : colors.bg }}>
                <Text selectable={false} style={{ fontSize: 20 }}>{emoji}</Text>
              </Pressable>
            ))}
          </View>
          {editing && (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Input placeholder={t('Eigenes Emoji')} value={custom} onChangeText={setCustom} maxLength={16} />
              </View>
              <Chip
                icon="＋"
                label={t('Zu den Favoriten')}
                onPress={async () => {
                  const emoji = custom.trim();
                  if (!/^\p{Extended_Pictographic}/u.test(emoji)) return;
                  if (!favourites.includes(emoji)) await toggle(emoji);
                  setCustom('');
                }}
              />
            </View>
          )}
          <T dim>{editing ? t('Antippen wählt deine Favoriten aus.') : t('Lange drücken für Favoriten.')}</T>
          {editing && <Chip label={t('Fertig')} onPress={() => setEditing(false)} />}
        </Card>
      )}
    </>
  );
}
