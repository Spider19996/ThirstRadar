// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/data';
import type { LogEntry, Position } from '@/data/types';
import { badges } from '@/lib/badges';
import { getHome } from '@/lib/prefs';
import { useSession } from '@/lib/session';
import { Button, Card, Input, T, useColors } from '.';

export function Badges({ log }: { log: LogEntry[] }) {
  const colors = useColors();
  const worn = useSession()?.badges ?? [];
  const [home, setHome] = useState<Position | null>(null);
  const [open, setOpen] = useState<string>();
  const [query, setQuery] = useState('');
  useEffect(() => {
    getHome().then(setHome);
  }, [log]);
  const all = badges(log, home);
  const done = (list: typeof all) => list.filter((b) => b.have >= b.need).length;
  const needle = query.trim().toLowerCase();
  const found = needle ? all.filter((b) => `${b.title} ${b.goal} ${b.category} ${b.level}`.toLowerCase().includes(needle)) : [];
  const card = (b: (typeof all)[number]) => {
    const unlocked = b.have >= b.need;
    const on = worn.includes(b.icon);
    return (
      <Card key={b.title}>
        <T big>{`${unlocked ? b.icon : '🔒'} ${b.title}`}</T>
        <T dim>{`${b.level} · ${b.goal} · ${b.have}/${b.need}`}</T>
        {(unlocked || on) && (
          <Button title={on ? t('✓ Wird getragen') : t('Am Namen tragen')} secondary selected={on} onPress={() => api.setBadges(on ? [] : [b.icon])} />
        )}
      </Card>
    );
  };

  return (
    <>
      <T big>{t('Deine Abzeichen')}</T>
      <T>{t('{done} von {all} freigeschaltet', { done: done(all), all: all.length })}</T>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: all.length, now: done(all) }}
        style={{ height: 12, borderRadius: 6, backgroundColor: colors.card, overflow: 'hidden' }}>
        <View style={{ height: 12, width: `${(done(all) / all.length) * 100}%`, backgroundColor: colors.accent }} />
      </View>
      <T dim>{t('Eines davon kannst du am Namen tragen.')}</T>
      <T dim>{t('Alles wird insgesamt gezählt, Pausen sind erlaubt. „Treffen“ heißt: Mindestens ein Freund war mit dabei.')}</T>
      <Input placeholder={t('🔍 Abzeichen suchen')} value={query} onChangeText={setQuery} />
      {needle !== '' && found.length === 0 && <T dim>{t('Kein Abzeichen passt dazu.')}</T>}
      {found.map(card)}
      {!needle &&
        [...new Set(all.map((b) => b.category))].map((category) => {
          const list = all.filter((b) => b.category === category);
          const shown = open === category;
          return (
            <View key={category} style={{ gap: 8 }}>
              <Button title={`${shown ? '▾' : '▸'} ${category} · ${done(list)}/${list.length}`} secondary onPress={() => setOpen(shown ? undefined : category)} />
              {shown && (category === t('Zuhause') || category === t('Unterwegs')) && !home && <T dim>{t('Lege zuerst unter Profil → Privatsphäre dein Zuhause fest.')}</T>}
              {shown && list.map(card)}
            </View>
          );
        })}
    </>
  );
}
