// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { useEffect, useState } from 'react';

import { BASE_DRINKS, drinkIcon, familyOf, sizesFor, type Drink } from '@/lib/drinks';
import { getDrinks, removeDrink, setSize } from '@/lib/prefs';
import { api } from '@/data';
import { Button, confirm, Row, Strip } from '.';

/** The built-in drinks plus your own. */
export function DrinkPicker({ value, onChange, compact }: { value: string; onChange: (name: string) => void; compact?: boolean }) {
  // Compact: everything in one scrolling line each, for the small announce menu.
  const Line = compact ? Strip : Row;
  const [drinks, setDrinks] = useState<Drink[]>(BASE_DRINKS);
  const load = () => getDrinks().then(setDrinks);
  useEffect(() => {
    load();
  }, []);
  const own = drinks.some((d) => d.name === value) && !BASE_DRINKS.some((d) => d.name === value);

  const chosen = drinks.find((d) => d.name === value);
  const kinds = drinks.filter((d) => d.name === familyOf(value) || d.family === familyOf(value));

  return (
    <>
      <Line>
        {drinks.filter((d) => !d.family).map((d) => (
          <Button key={d.name} title={t(d.name)} secondary selected={d.name === familyOf(value)} onPress={() => onChange(d.name)} />
        ))}
      </Line>
      {/* The kinds of the chosen one; the basic drink itself stays first. */}
      {kinds.length > 1 && (
        <Line>
          {kinds.map((d) => (
            <Button key={d.name} title={`${drinkIcon(d.name)} ${t(d.name)}`} secondary selected={d.name === value} onPress={() => onChange(d.name)} />
          ))}
        </Line>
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
