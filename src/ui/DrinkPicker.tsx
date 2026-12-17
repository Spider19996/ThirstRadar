// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { BASE_DRINKS, drinkIcon, familyOf, sizesFor, type Drink } from '@/lib/drinks';
import { getDrinks, removeDrink, setSize } from '@/lib/prefs';
import { api } from '@/data';
import { Button, confirm, Row, Strip, T, useColors } from '.';

/** The built-in drinks plus your own. */
export function DrinkPicker({ value, onChange, compact, label }: { value: string; onChange: (name: string) => void; compact?: boolean; label?: string }) {
  // Compact: everything in one scrolling line each, for the small announce menu.
  const Line = compact ? Strip : Row;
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
          return (
            <Button
              key={d.name}
              // A chosen kind takes the place of its basic drink.
              title={picked && value !== d.name ? `${drinkIcon(value)} ${t(value)}` : t(d.name)}
              secondary
              selected={picked}
              onPress={() => {
                setOpen(undefined);
                onChange(d.name);
              }}
              onLongPress={() => {
                if (!drinks.some((k) => k.family === d.name)) return onChange(d.name);
                setOpen(open === d.name ? undefined : d.name);
              }}
            />
          );
        })}
      </Line>
      {kinds.length > 1 && (
        <View style={{ gap: 6 }}>
          {kinds.map((d) => (
            <Button
              key={d.name}
              title={`${drinkIcon(d.name)} ${t(d.name)}`}
              secondary
              selected={d.name === value}
              onPress={() => {
                setOpen(undefined);
                onChange(d.name);
              }}
            />
          ))}
        </View>
      )}
      {!!chosen?.abv && (
        <Line>
          {sizesFor(chosen).map((ml) => (
            <Button
              key={ml}
              title={ml < 100 ? `${ml / 10} cl` : `${(ml / 1000).toLocaleString(locale())} l`}
              secondary
              selected={ml === chosen.ml}
              onPress={async () => {
                await setSize(chosen.name, ml);
                api.syncSettings().catch(console.warn);
                await load();
              }}
            />
          ))}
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
