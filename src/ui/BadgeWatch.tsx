// SPDX-License-Identifier: GPL-3.0-or-later
// Says when a badge was gained or lost. A lost one comes off your name by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import { badges } from '@/lib/badges';
import { badgeInput, getEarned, pastDates, setEarned } from '@/lib/badgeState';
import { t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '.';

// News stays until it is closed, also over a reload.
let show: (lines: string[]) => void = () => {};
const stored = async (): Promise<string[]> => JSON.parse((await AsyncStorage.getItem('badgeNews')) || '[]');
async function tellBadgeNews(lines: string[]) {
  const all = [...(await stored()), ...lines].slice(-20);
  await AsyncStorage.setItem('badgeNews', JSON.stringify(all));
  show(all);
}

export function BadgeWatch() {
  const me = useSession()!;
  const colors = useColors();
  const [news, setNews] = useState<string[]>([]);
  useEffect(() => {
    show = setNews;
    stored().then(setNews);
    return () => void (show = () => {});
  }, []);
  useEffect(() => {
    let busy = false;
    const look = async () => {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const { log, home, facts } = await badgeInput(me);
        const all = badges(log, home, facts);
        const have = all.filter((b) => b.have >= b.need);
        const icons = have.map((b) => b.icon);
        const before = await getEarned();
        const earned = before ? { ...before } : pastDates(log, home, icons);
        const gained = have.filter((b) => before && !before[b.icon]);
        const lost = all.filter((b) => before?.[b.icon] && b.have < b.need);
        for (const b of gained) earned[b.icon] = Date.now();
        for (const b of lost) delete earned[b.icon];
        if (!before || gained.length || lost.length) {
          await setEarned(earned);
          api.syncSettings().catch(console.warn);
        }
        // What you wear has to hold now, whether or not this device saw you earn it. Not on the very
        // first look, when a new device may not have everything yet.
        const off = !!before && me.badges.some((icon) => !icons.includes(icon));
        if (off) await api.setBadges([]);
        await api.setUnlocked(icons);
        const lines = [
          ...gained.map((b) => t('🎉 Neues Abzeichen: {name}', { name: `${b.icon} ${b.title}` })),
          ...lost.map((b) => t('💨 Abzeichen verloren: {name}', { name: `${b.icon} ${b.title}` })),
          ...(off ? [t('Du trägst es nicht mehr am Namen.')] : []),
        ];
        if (lines.length) await tellBadgeNews(lines);
      } catch (error) {
        console.warn(error);
      } finally {
        busy = false;
      }
    };
    look();
    const timer = setInterval(look, 30_000);
    return () => clearInterval(timer);
  }, [me]);
  if (!news.length) return null;
  return (
    <View accessibilityRole="alert" style={{ position: 'absolute', zIndex: 10, top: 8, left: 8, right: 8, maxWidth: 520, marginHorizontal: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.card, padding: 14 }}>
      <Text style={{ flex: 1, color: colors.text, fontSize: 15, fontWeight: '700' }}>{[...news.slice(-4), ...(news.length > 4 ? [t('… und {n} weitere', { n: news.length - 4 })] : [])].join('\n')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Schließen')} hitSlop={12} onPress={() => { setNews([]); AsyncStorage.removeItem('badgeNews').catch(console.warn); }}>
        <Text style={{ color: colors.dim, fontSize: 20 }}>✕</Text>
      </Pressable>
    </View>
  );
}
