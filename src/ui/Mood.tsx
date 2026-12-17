// SPDX-License-Identifier: GPL-3.0-or-later
// How you feel, apart from any drink. It goes away by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Mood as Feeling } from '@/data/types';
import { locale, t } from '@/lib/i18n';
import { useData } from '@/lib/useData';
import { Card, Chip, Strip, T, useColors } from '.';

const MOODS = ['🤩', '😄', '😎', '🥳', '🙂', '😐', '😴', '🥱', '😩', '😢', '😡', '🤒', '🥵', '🤔', '🍻', '🏠'];
const load = () => api.moods();

const until = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

/** The heading of the list below, with your mood as a small button beside it. */
export function Mood({ title }: { title: string }) {
  const [moods, reload] = useData<Feeling[]>(load, []);
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState(8);
  useEffect(() => {
    AsyncStorage.getItem('moodHours').then((h) => h && setHours(Number(h)));
  }, []);
  const mine = moods.find((m) => m.mine);
  const set = async (emoji: string | null, length = hours) => {
    await api.setMood(emoji, length);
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
          <Strip>
            {MOODS.map((emoji) => (
              <Chip key={emoji} label={emoji} icon={emoji} selected={mine?.emoji === emoji} onPress={() => set(mine?.emoji === emoji ? null : emoji)} />
            ))}
          </Strip>
          <T dim>{t('Verschwindet nach')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[2, 4, 8, 24].map((h) => (
              <Chip
                key={h}
                wide
                label={`${h} h`}
                selected={h === hours}
                onPress={async () => {
                  setHours(h);
                  await AsyncStorage.setItem('moodHours', String(h));
                  if (mine) await set(mine.emoji, h);
                }}
              />
            ))}
          </View>
        </Card>
      )}
    </>
  );
}
