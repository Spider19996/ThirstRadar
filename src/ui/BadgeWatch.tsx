// SPDX-License-Identifier: GPL-3.0-or-later
// Says when a badge was gained or lost, and when the worn one got a new colour. A lost one comes off your name by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, listAccounts } from '@/data';
import { badges, finest, readScene, readToken } from '@/lib/badges';
import { badgeInput, dropOldDates, getRefined, oldDates, pastDates } from '@/lib/badgeState';
import { t } from '@/lib/i18n';
import { DOTS, dress, finestColour, lastLevel, ripen } from '@/lib/refine';
import { useSession } from '@/lib/session';
import { useColors } from '.';

// News stays until it is closed, also over a reload.
let show: (lines: string[]) => void = () => {};
const stored = async (): Promise<string[]> => JSON.parse((await AsyncStorage.getItem('badgeNews')) || '[]');
// What this device has told each account about each badge, kept here only and never synced: once as gained,
// and as lost only after that.
type Told = Record<string, 'gained' | 'lost'>;
const TOLD = 'badgeTold:';
const getTold = async (id: string): Promise<Told | null> => JSON.parse((await AsyncStorage.getItem(TOLD + id)) || 'null');
// The finest colour each badge had while you wore it on this device, to tell a new one once.
const COLOURS = 'badgeColours:';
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
        let input = await badgeInput(me);
        // A new device may not have everything yet, and would note the wrong dates.
        if (!Object.keys(input.kept.dates).length && !api.looked()) return;
        const old = await oldDates();
        // Reached with an earlier version, though what it was given for may be gone from this device by now.
        // With several accounts nobody knows whose they are; then they only give the dates.
        if (old && (await listAccounts()).length === 1) {
          const { log, home, facts, kept } = input;
          const lacking = badges(log, home, facts).filter((b) => old[b.icon] && !kept.dates[b.icon] && !kept.lost.includes(b.icon)).map((b) => [b.icon, old[b.icon]]);
          if (lacking.length) {
            await api.keepBadges(Object.fromEntries(lacking));
            input = await badgeInput(me);
          }
        }
        const { log, home, facts, kept } = input;
        const all = badges(log, home, facts);
        const have = all.filter((b) => b.have >= b.need);
        const icons = have.map((b) => b.icon);
        const fresh = have.filter((b) => !kept.dates[b.icon]);
        // At first everything already there counts as told.
        const told: Told = (await getTold(me.id)) ?? Object.fromEntries([...icons, ...kept.lost].map((icon) => [icon, icons.includes(icon) ? 'gained' as const : 'lost' as const]));
        const newly = fresh.filter((b) => told[b.icon] !== 'gained');
        // Only what you deleted entries for, never because this device is behind or a friend has left.
        const gone = all.filter((b) => b.have < b.need && kept.lost.includes(b.icon) && told[b.icon] === 'gained');
        const earned = { ...kept.dates };
        if (fresh.length) {
          const now = Date.now();
          const undated = fresh.filter((b) => !old?.[b.icon] && !newly.includes(b)).map((b) => b.icon);
          const past = undated.length ? await pastDates(log, home, undated) : {};
          const dates = Object.fromEntries(fresh.map((b) => [b.icon, old?.[b.icon] ?? past[b.icon] ?? now]));
          await api.keepBadges(dates);
          Object.assign(earned, dates);
        }
        if (old) await dropOldDates();
        for (const b of have) told[b.icon] = 'gained';
        for (const b of gone) told[b.icon] = 'lost';
        await AsyncStorage.setItem(TOLD + me.id, JSON.stringify(told));
        const off = me.badges.some((icon) => !icon.startsWith('#') && !icons.includes(icon) && kept.lost.includes(icon));
        const worn = all.find((b) => b.icon === me.badges[0]);
        const refined = await getRefined();
        const ripe = ripen(all, earned, await api.wearing());
        const coloured: string[] = [];
        if (worn && !off) {
          const colours: Record<string, number> = JSON.parse((await AsyncStorage.getItem(COLOURS + me.id)) || '{}');
          const key = lastLevel(all, worn).icon;
          const { rarity, way } = finestColour(all, worn, ripe, refined);
          // A bought one you have just seen. What a badge has when first put on is not news either.
          if (way === 'age' && rarity > (colours[key] ?? rarity)) coloured.push(t('🎨 Neue Farbe für {name}: {color}', { name: `${worn.icon} ${worn.title}`, color: DOTS[rarity] }));
          if (rarity > (colours[key] ?? -1)) await AsyncStorage.setItem(COLOURS + me.id, JSON.stringify({ ...colours, [key]: rarity }));
        }
        if (off) await api.setBadges([]);
        else if (worn && (readToken(me.badges)?.auto ?? me.badges.filter((i) => readScene([i]) === undefined).length === 1)) {
          // Without a choice the finest effect is worn, also one that has just come with age. It is taken
          // back only for a lost badge, not because this device is behind.
          const next = dress(all, worn, ripe, refined, undefined, undefined, readScene(me.badges));
          const rarity = (list: string[]) => finest(list, icons)?.rarity ?? 0;
          if (gone.length ? next.join() !== me.badges.join() : rarity(next) > rarity(me.badges)) await api.setBadges(next);
        }
        await api.setUnlocked(icons);
        const lines = [
          ...newly.map((b) => t('🎉 Neues Abzeichen: {name}', { name: `${b.icon} ${b.title}` })),
          ...coloured,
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
