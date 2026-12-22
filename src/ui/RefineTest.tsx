// SPDX-License-Identifier: GPL-3.0-or-later
// Developer settings: tries out effects, points and age on made-up badges. Nothing is stored or sent.
import { useState } from 'react';
import { Text } from 'react-native';

import { badges, wornColor, wornEffect, wornLabel, wornStory, type Badge } from '@/lib/badges';
import { t } from '@/lib/i18n';
import { dress, lastLevel, points, refine, type Refined } from '@/lib/refine';
import { EffectPicker } from './EffectPicker';
import { Button, Card, Choices, explain, Group, T, useColors } from '.';

/** One badge of each kind: single white and green, a series ending red, and one ending orange. */
function samples() {
  const all = badges([]);
  const levels = (b: Badge) => all.filter((x) => x.series === b.series).length;
  const find = (rarity: number, series: boolean) => all.find((b) => b.rarity === rarity && levels(b) > 1 === series && lastLevel(all, b) === b)!;
  return [find(0, false), find(2, false), find(4, true), find(6, true)];
}

export function RefineTest() {
  const colors = useColors();
  const [list] = useState(samples);
  const [icon, setIcon] = useState(list[0].icon);
  const [finished, setFinished] = useState<'yes' | 'no'>('yes');
  const [months, setMonths] = useState(0);
  const [bonus, setBonus] = useState(100);
  const [bought, setBought] = useState<Refined>({});
  const [worn, setWorn] = useState<string[]>([]);

  const last = list.find((b) => b.icon === icon)!;
  const levels = badges([]).filter((b) => b.series === last.series).sort((a, b) => a.need - b.need);
  const all = badges([]).map((b) => ({ ...b, have: b.series === last.series && (finished === 'yes' || levels.length === 1 || b.icon === levels[0].icon) ? b.need : 0 }));
  const badge = all.find((b) => b.icon === (finished === 'yes' ? last.icon : levels[0].icon))!;
  const since = new Date();
  // One day more, so that the last day of a month cannot fall short.
  since.setDate(since.getDate() - 1);
  since.setMonth(since.getMonth() - months);
  const earned = { [last.icon]: since.getTime() };
  // Points for trying: an entry of its own that has "cost" less than nothing.
  const refined: Refined = { ...bought, test: { to: 0, paid: -bonus } };
  const icons = worn[0] === badge.icon ? worn : dress(all, badge, earned, refined);
  const reset = () => { setBought({}); setWorn([]); };
  const unlocked = all.filter((b) => b.have >= b.need).map((b) => b.icon);
  return (
    <Group title={t('Abzeichen veredeln testen')} info={<T dim>{t('Zum Ausprobieren mit erfundenen Punkten und erfundenem Alter. Nichts davon wird gespeichert oder gesendet.')}</T>}>
      <T dim>{t('Abzeichen')}</T>
      <Choices<string> value={icon} onChange={(v) => { setIcon(v); reset(); }} options={list.map((b) => [b.icon, `${b.icon} ${b.title}`] as const)} />
      {levels.length > 1 && (
        <>
          <T dim>{t('Letzte Stufe erreicht?')}</T>
          <Choices<'yes' | 'no'> value={finished} onChange={(v) => { setFinished(v); reset(); }} options={[['yes', t('Ja')], ['no', t('Nein')]]} />
        </>
      )}
      <T dim>{t('Alter')}</T>
      <Choices<number> value={months} onChange={(v) => { setMonths(v); setWorn([]); }} options={[[0, t('Neu')], [6, t('6 Monate')], [12, t('1 Jahr')], [24, t('2 Jahre')], [36, t('3 Jahre')]]} />
      <T dim>{t('Testpunkte')}</T>
      <Choices<number> value={bonus} onChange={(v) => { setBonus(v); reset(); }} options={[[0, '0'], [20, '20'], [100, '100'], [500, '500']]} />
      <Card effect={wornEffect(icons, unlocked)}>
        <T>{t('So sehen es deine Freunde')}</T>
        <Text accessibilityRole="button" onPress={() => { const story = wornStory(icons, unlocked)!; explain(story.title, story.text); }} style={{ color: wornColor(icons, unlocked) ?? colors.text, fontSize: 13, fontWeight: '700' }}>{wornLabel(icons)}</Text>
        <T dim>{t('💎 {n} Veredelungspunkte', { n: points(all, refined) })}</T>
        <EffectPicker
          all={all}
          badge={badge}
          worn={icons}
          earned={earned}
          refined={refined}
          onWear={setWorn}
          onRefine={(rarity) => {
            const next = refine(all, badge, earned, refined, rarity);
            if (!next) return;
            const { test: _test, ...rest } = next;
            setBought(rest);
            setWorn(dress(all, badge, earned, next, rarity));
          }}
        />
      </Card>
      <Button title={t('Zurücksetzen')} secondary onPress={reset} />
    </Group>
  );
}
