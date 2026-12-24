// SPDX-License-Identifier: GPL-3.0-or-later
// Chooses the effect of a worn badge, and refines it with points. Also used by the developer settings.
import { Text, View } from 'react-native';

import { finest, readToken, type Badge } from '@/lib/badges';
import { locale, t } from '@/lib/i18n';
import { cost, dress, lastLevel, LOWEST, nextColour, points, refinable, ways, wornAt, type Refined } from '@/lib/refine';
import { Chip, confirm, explain, notice, useColors } from '.';

// The colours of the effects, as in the legend.
const DOTS = ['⚪', '🟡', '🟢', '🔵', '🔴', '🟣', '🟠'];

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
  const chosen = token ? (token.auto ? undefined : token.rarity) : worn[1] ? finest(worn)?.rarity : undefined;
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
      <Text style={{ color: colors.dim, fontSize: 12 }}>{t('Effekt')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip label={t('Automatisch')} selected={chosen === undefined} onPress={() => onWear(dress(all, badge, earned, refined))} />
        {/* Every colour is shown; those not reached yet are greyed out and say what is missing. */}
        {DOTS.map((dot, rarity) => {
          const way = reach[rarity].way;
          return <Chip key={dot} label={`${dot}${way === 'age' ? ' ⏳' : way === 'points' ? ' 💎' : ''}`} dim={!way} selected={chosen === rarity} onPress={() => (way ? onWear(dress(all, badge, earned, refined, rarity)) : offer(rarity))} />;
        })}
      </View>
      {next && (
        <Text style={{ color: colors.dim, fontSize: 12 }}>
          {`⏳ ${days > 1 ? t('{color} in {n} Tagen', { color: DOTS[next.rarity], n: days }) : t('{color} spätestens morgen', { color: DOTS[next.rarity] })} · ${t('getragen zählt jeder Tag dreifach')}`}
        </Text>
      )}
    </>
  );
}
