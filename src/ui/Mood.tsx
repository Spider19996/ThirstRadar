// SPDX-License-Identifier: GPL-3.0-or-later
// How you feel, apart from any drink. It goes away by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { Mood as Feeling } from '@/data/types';
import { locale, t } from '@/lib/i18n';
import { useData } from '@/lib/useData';
import { Card, Chip, Strip, T } from '.';

const MOODS = ['🤩', '😄', '😎', '🥳', '🙂', '😐', '😴', '🥱', '😩', '😢', '😡', '🤒', '🥵', '🤔', '🍻', '🏠'];
const load = () => api.moods();

export function Mood() {
  const [moods, reload] = useData<Feeling[]>(load, []);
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

  return (
    <Card>
      {moods.filter((m) => !m.mine).map((m) => (
        <T key={m.userId}>{`${m.emoji}  ${m.name}`}</T>
      ))}
      <Chip
        label={mine ? t('Deine Stimmung: {mood} bis {time} Uhr', { mood: mine.emoji, time: new Date(mine.until).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) }) : t('🙂 Stimmung zeigen')}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <>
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
        </>
      )}
    </Card>
  );
}
