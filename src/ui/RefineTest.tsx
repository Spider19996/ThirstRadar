// SPDX-License-Identifier: GPL-3.0-or-later
// Developer settings: the badge of a test friend, with made-up age and points. It stays on this device.
import { Text } from 'react-native';

import type { TestFriend } from '@/data/testFriend';
import { badges, wornColor, wornEffect, wornLabel, wornStory } from '@/lib/badges';
import { t } from '@/lib/i18n';
import { dress, points, refine, type Refined } from '@/lib/refine';
import { EffectPicker } from './EffectPicker';
import { Button, Card, Choices, explain, T, useColors } from '.';

type Trial = NonNullable<TestFriend['refine']>;
const START: Trial = { finished: true, months: 0, bonus: 100, bought: {}, worn: [], unlocked: [] };

export function RefineTest({ name, icon, trial = START, onChange }: { name: string; icon: string; trial?: Trial; onChange: (trial?: Trial) => unknown }) {
  const colors = useColors();
  const known = badges([]);
  const own = known.find((b) => b.icon === icon);
  if (!own) return null;
  const levels = known.filter((b) => b.series === own.series).sort((a, b) => a.need - b.need);
  const last = levels[levels.length - 1];

  /** What these settings make of the badge. */
  const work = ({ finished, months, always, bonus, bought }: Trial) => {
    const all = known.map((b) => ({ ...b, have: b.series === own.series && (finished || b.need <= own.need) ? b.need : 0 }));
    // One day more, so that the last day of a month cannot fall short.
    const since = new Date();
    since.setDate(since.getDate() - 1);
    since.setMonth(since.getMonth() - months * (always ? 3 : 1));
    // Points for trying: an entry of its own that has "cost" less than nothing.
    const refined: Refined = { ...bought, test: { to: 0, paid: -bonus } };
    return { all, badge: all.find((b) => b.icon === icon)!, earned: { [last.icon]: since.getTime() }, refined };
  };
  const { all, badge, earned, refined } = work(trial);
  /** Other circumstances start again with the finest effect. */
  const set = (change: Partial<Trial>, choice?: number) => {
    const next = { ...trial, ...change };
    const w = work(next);
    return onChange({ ...next, worn: change.worn ?? dress(w.all, w.badge, w.earned, w.refined, choice), unlocked: w.all.filter((b) => b.have >= b.need).map((b) => b.icon) });
  };
  const worn = trial.worn.length ? trial.worn : dress(all, badge, earned, refined);
  const unlocked = all.filter((b) => b.have >= b.need).map((b) => b.icon);
  return (
    <>
      {last.icon !== icon && (
        <>
          <T dim>{t('Letzte Stufe erreicht?')}</T>
          <Choices<'yes' | 'no'> value={trial.finished ? 'yes' : 'no'} onChange={(v) => set({ finished: v === 'yes', bought: {} })} options={[['yes', t('Ja')], ['no', t('Nein')]]} />
        </>
      )}
      <T dim>{t('Alter des Abzeichens')}</T>
      <Choices<number> value={trial.months} onChange={(months) => set({ months })} options={[[0, t('Neu')], [1, t('1 Monat')], [3, t('3 Monate')], [6, t('6 Monate')], [12, t('1 Jahr')], [24, t('2 Jahre')], [36, t('3 Jahre')]]} />
      <T dim>{t('Die ganze Zeit getragen?')}</T>
      <Choices<'yes' | 'no'> value={trial.always ? 'yes' : 'no'} onChange={(v) => set({ always: v === 'yes' })} options={[['yes', t('Ja')], ['no', t('Nein')]]} />
      <T dim>{t('Testpunkte')}</T>
      <Choices<number> value={trial.bonus} onChange={(bonus) => set({ bonus, bought: {} })} options={[[0, '0'], [20, '20'], [100, '100'], [500, '500']]} />
      {/* As their card shows it to you. */}
      <Card effect={wornEffect(worn, unlocked)}>
        <T>{name}</T>
        <Text accessibilityRole="button" onPress={() => { const story = wornStory(worn, unlocked)!; explain(story.title, story.text); }} style={{ color: wornColor(worn, unlocked) ?? colors.text, fontSize: 13, fontWeight: '700' }}>{wornLabel(worn)}</Text>
        <T dim>{t('💎 {n} Veredelungspunkte', { n: points(all, refined) })}</T>
        <EffectPicker
          all={all}
          badge={badge}
          worn={worn}
          earned={earned}
          refined={refined}
          onWear={(icons) => set({ worn: icons })}
          onRefine={(rarity) => {
            const next = refine(all, badge, earned, refined, rarity);
            if (!next) return;
            const { test: _test, ...bought } = next;
            return set({ bought }, rarity);
          }}
        />
      </Card>
      <Button title={t('Veredeln zurücksetzen')} secondary onPress={() => onChange(undefined)} />
    </>
  );
}
