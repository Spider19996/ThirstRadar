// SPDX-License-Identifier: GPL-3.0-or-later
// Says when a badge was gained or lost. A lost one comes off your name by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import { badges, finest, readToken } from '@/lib/badges';
import { badgeInput, getEarned, getRefined, pastDates, setEarned } from '@/lib/badgeState';
import { t } from '@/lib/i18n';
import { dress } from '@/lib/refine';
import { useSession } from '@/lib/session';
import { useColors } from '.';

// News stays until it is closed, also over a reload.
let show: (lines: string[]) => void = () => {};
const stored = async (): Promise<string[]> => JSON.parse((await AsyncStorage.getItem('badgeNews')) || '[]');
// What this device has told about each badge, kept here only and never synced. The list of badges you
// have travels between your devices, and one that is behind (one friend fewer, say) takes a badge away
// there; this device would then find it again and call it new each time. So each badge is told once as
// gained, and as lost only after that.
type Told = Record<string, 'gained' | 'lost'>;
const TOLD = 'badgeTold';
const getTold = async (): Promise<Told | null> => JSON.parse((await AsyncStorage.getItem(TOLD)) || 'null');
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
        const earned = before ? { ...before } : await pastDates(log, home, icons);
        // Meanwhile another of your devices may have sent the real dates; the next look goes by them.
        if (!before && (await getEarned())) return;
        const gained = have.filter((b) => before && !before[b.icon]);
        const lost = all.filter((b) => before?.[b.icon] && b.have < b.need);
        for (const b of gained) earned[b.icon] = Date.now();
        for (const b of lost) delete earned[b.icon];
        // At first everything already earned counts as told.
        const told: Told = (await getTold()) ?? Object.fromEntries(Object.keys(before ?? earned).map((icon) => [icon, 'gained' as const]));
        const newly = gained.filter((b) => told[b.icon] !== 'gained');
        const gone = lost.filter((b) => told[b.icon] === 'gained');
        for (const b of newly) told[b.icon] = 'gained';
        for (const b of gone) told[b.icon] = 'lost';
        await AsyncStorage.setItem(TOLD, JSON.stringify(told));
        if (!before || gained.length || lost.length) {
          await setEarned(earned);
          api.syncSettings().catch(console.warn);
        }
        // What you wear has to hold now, whether or not this device saw you earn it. Not on the very
        // first look, when a new device may not have everything yet.
        const off = !!before && me.badges.some((icon) => !icon.startsWith('#') && !icons.includes(icon));
        const worn = all.find((b) => b.icon === me.badges[0]);
        if (off) await api.setBadges([]);
        else if (worn && (readToken(me.badges)?.auto ?? me.badges.length === 1)) {
          // Without a choice the finest effect is worn, also one that has just come with age. It is taken
          // back only for a lost badge, not because this device is behind.
          const next = dress(all, worn, earned, await getRefined());
          const rarity = (list: string[]) => finest(list, icons)?.rarity ?? 0;
          if (lost.length ? next.join() !== me.badges.join() : rarity(next) > rarity(me.badges)) await api.setBadges(next);
        }
        await api.setUnlocked(icons);
        const lines = [
          ...newly.map((b) => t('🎉 Neues Abzeichen: {name}', { name: `${b.icon} ${b.title}` })),
          ...gone.map((b) => t('💨 Abzeichen verloren: {name}', { name: `${b.icon} ${b.title}` })),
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
        <Text style={{ color: colors.dim, fontSize: 20 }}>❌</Text>
      </Pressable>
    </View>
  );
}
