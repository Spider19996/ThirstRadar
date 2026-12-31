// SPDX-License-Identifier: GPL-3.0-or-later
// Chooses the effect of a worn badge, and refines it with points. Also used by the developer settings.
import { Pressable, Text, View } from 'react-native';

import { finest, readScene, readToken, type Badge } from '@/lib/badges';
import { locale, t } from '@/lib/i18n';
import { cost, DOTS, dress, lastLevel, LOWEST, nextColour, points, refinable, ways, wornAt, type Refined } from '@/lib/refine';
import { Chip, confirm, explain, notice, useColors } from '.';
import { SILVER } from './Shine';

/** The animations, by the colour each first comes with. */
const SCENES = ['Rahmen', 'Schimmer', 'Glühen', 'Wellen', 'Glut', 'Nebel', 'Korona'];

const HEX = [SILVER, '#eab308', '#3fb950', '#3b82f6', '#ef4444', '#a855f7', '#f97316'];

/** Read when asked, outside of rendering. */
const today = () => Date.now();

export function EffectPicker({ all, badge, worn, earned, refined, onWear, onRefine }: {
  all: Badge[]; badge: Badge; worn: string[];
  /** Since when each badge is yours, as `ripen` makes it. The badge shown here is being worn. */
  earned: Record<string, number>; refined: Refined;
  onWear: (icons: string[]) => unknown;
  /** Buys this colour and wears it. */
  onRefine: (rarity: number) => unknown;
}) {
  const colors = useColors();
  const reach = ways(all, badge, earned, refined);
  const next = nextColour(all, badge, earned, refined);
  // Counted as in a calendar, to fit the date a tap on the colour names.
  const days = next ? Math.round((new Date(next.at).setHours(0, 0, 0, 0) - new Date(today()).setHours(0, 0, 0, 0)) / 86_400_000) : 0;
  const token = readToken(worn);
  // The colour chosen by hand; without one the finest is worn.
  const chosen = token ? (token.auto ? undefined : token.rarity) : finest(worn)?.icon !== badge.icon ? finest(worn)?.rarity : undefined;
  const best = reach.reduce((top, x, rarity) => (x.way ? rarity : top), 0);
  const colour = chosen !== undefined && reach[chosen].way ? chosen : best;
  const scene = Math.min(readScene(worn) ?? colour, best);
  const put = (rarity: number | undefined, animation?: number) => onWear(dress(all, badge, earned, refined, rarity, undefined, animation));
  /** A colour not reached yet: says what is missing, and sells it if it can be bought. */
  const offer = (wanted: number) => {
    const last = lastLevel(all, badge);
    if (!refinable(last)) {
      const level = all.some((b) => b.series === badge.series && b.rarity === wanted);
      return notice(level || last.rarity === 6 ? t('Diese Stufe hast du bei diesem Abzeichen noch nicht.') : t('Erreiche erst die letzte Stufe dieses Abzeichens. Danach kannst du es veredeln.'));
    }
    // Yellow and green cannot be bought, but come along with blue.
    const rarity = Math.max(wanted, LOWEST);
    const have = points(all, refined);
    const values = { color: DOTS[wanted], cost: cost(all, badge, earned, refined, rarity), have, date: new Date(wornAt(earned[last.icon] ?? today(), wanted)).toLocaleDateString(locale()) };
    const text = `${t('Trägst du es weiter, kommt {color} am {date} von allein.', values)}\n${wanted < rarity ? t('Sofort gibt es {color} zusammen mit 🔵 für {cost} Punkte, du hast {have}.', values) : t('Sofort kostet sie {cost} Punkte, du hast {have}.', values)}`;
    if (values.cost > have) return explain(`${DOTS[wanted]} ${t('Noch nicht freigeschaltet')}`, text);
    confirm(`${DOTS[rarity]} ${t('Veredeln?')}`, `${text} ${t('Ausgegebene Punkte gibt es nicht zurück.')}`, t('Für {cost} Punkte veredeln', values), () => onRefine(rarity));
  };
  return (
    <>
      {/* Every colour is shown; those not reached yet are greyed out and say what is missing. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 2 }}>
        {DOTS.map((dot, rarity) => {
          const way = reach[rarity].way;
          // Plain dots; the chosen one carries a tick, and a second tap lets the best one follow again.
          return (
            <Pressable key={dot} accessibilityRole="button" accessibilityLabel={dot} accessibilityState={{ selected: chosen === rarity }} hitSlop={6} onPress={() => (chosen === rarity ? put(undefined, readScene(worn)) : way ? put(rarity, scene) : offer(rarity))}
              style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: HEX[rarity], opacity: way ? 1 : 0.3, alignItems: 'center', justifyContent: 'center' }}>
              {chosen === rarity && <Text style={{ color: '#000', fontSize: 16, fontWeight: '800' }}>✓</Text>}
            </Pressable>
          );
        })}
      </View>
      {/* From no effect at all (-1) up to the finest animation reached. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Chip label="‹" onPress={() => put(chosen, ((scene + best + 2) % (best + 2)) - 1)} />
        <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: colors.text, fontSize: 15 }}>{`${t(scene < 0 ? 'Kein Effekt' : SCENES[scene])} · ${scene + 2}/${best + 2}`}</Text>
        <Chip label="›" onPress={() => put(chosen, ((scene + 2) % (best + 2)) - 1)} />
      </View>
      {next && (
        <Text style={{ color: colors.dim, fontSize: 12 }}>
          {`⏳ ${days > 1 ? t('{color} in {n} Tagen', { color: DOTS[next.rarity], n: days }) : t('{color} spätestens morgen', { color: DOTS[next.rarity] })} · ${t('beim Tragen 3× so schnell')}`}
        </Text>
      )}
    </>
  );
}
