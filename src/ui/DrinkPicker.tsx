// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { BASE_DRINKS, drinkIcon, familyOf, sizesFor, type Drink } from '@/lib/drinks';
import { getDrinks, removeDrink, setSize } from '@/lib/prefs';
import { api } from '@/data';
import { Button, confirm, Grid, Row, T, Tile, useColors } from '.';

/** The built-in drinks plus your own. */
export function DrinkPicker({ value, onChange, compact, label }: { value: string; onChange: (name: string) => void; compact?: boolean; label?: string }) {
  // Compact: tiles, everything in sight, for the announce menu.
  const Line = compact ? Grid : Row;
  const size = (ml: number) => (ml < 100 ? `${ml / 10} cl` : `${(ml / 1000).toLocaleString(locale())} l`);
  const choose = (name: string) => {
    setOpen(undefined);
    onChange(name);
  };
  const hold = (name: string) => {
    if (!drinks.some((k) => k.family === name)) return onChange(name);
    setOpen(open === name ? undefined : name);
  };
  const colors = useColors();
  const [drinks, setDrinks] = useState<Drink[]>(BASE_DRINKS);
  const load = () => getDrinks().then(setDrinks);
  useEffect(() => {
    load();
  }, []);
  const own = drinks.some((d) => d.name === value) && !BASE_DRINKS.some((d) => d.name === value);

  const chosen = drinks.find((d) => d.name === value);
  // The kinds only show after a long press, to keep the choice short.
  const [open, setOpen] = useState<string>();
  const kinds = open ? drinks.filter((d) => d.name === open || d.family === open) : [];

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        {!!label && <T dim>{label}</T>}
        <Text style={{ color: colors.dim, fontSize: 13 }}>{t('Lange drücken für Sorten.')}</Text>
      </View>
      <Line>
        {drinks.filter((d) => !d.family).map((d) => {
          const picked = d.name === familyOf(value);
          const name = picked && value !== d.name ? value : d.name;
          return compact ? (
            <Tile key={d.name} icon={drinkIcon(name)} label={t(name)} selected={picked} onPress={() => choose(d.name)} onLongPress={() => hold(d.name)} />
          ) : (
            // A chosen kind takes the place of its basic drink.
            <Button key={d.name} title={name === d.name ? t(name) : `${drinkIcon(name)} ${t(name)}`} secondary selected={picked} onPress={() => choose(d.name)} onLongPress={() => hold(d.name)} />
          );
        })}
      </Line>
      {kinds.length > 1 && compact && (
        <Grid>
          {kinds.map((d) => (
            <Tile key={d.name} icon={drinkIcon(d.name)} label={t(d.name)} selected={d.name === value} onPress={() => choose(d.name)} />
          ))}
        </Grid>
      )}
      {kinds.length > 1 && !compact && (
        <View style={{ gap: 6 }}>
          {kinds.map((d) => (
            <Button key={d.name} title={`${drinkIcon(d.name)} ${t(d.name)}`} secondary selected={d.name === value} onPress={() => choose(d.name)} />
          ))}
        </View>
      )}
      {!!chosen?.abv && (
        <Line>
          {sizesFor(chosen).map((ml) => {
            const pick = async () => {
              await setSize(chosen.name, ml);
              api.syncSettings().catch(console.warn);
              await load();
            };
            return compact ? <Tile key={ml} label={size(ml)} selected={ml === chosen.ml} onPress={pick} /> : <Button key={ml} title={size(ml)} secondary selected={ml === chosen.ml} onPress={pick} />;
          })}
        </Line>
      )}
      {own && (
        <Button
          title={t('„{name}“ löschen', { name: value })}
          secondary
          onPress={() => confirm(t('Getränk löschen?'), value, t('Löschen'), async () => {
            await removeDrink(value);
            api.syncSettings().catch(console.warn);
            onChange('Bier');
            await load();
          })}
        />
      )}
    </>
  );
}
