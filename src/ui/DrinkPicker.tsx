// SPDX-License-Identifier: GPL-3.0-or-later
import { locale, t } from '@/lib/i18n';
import { useEffect, useState } from 'react';

import { BASE_DRINKS, sizesFor, type Drink } from '@/lib/drinks';
import { addDrink, getDrinks, removeDrink, setSize } from '@/lib/prefs';
import { api } from '@/data';
import { Button, confirm, Input, Row, T } from '.';

/** The built-in drinks plus your own. */
export function DrinkPicker({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const [drinks, setDrinks] = useState<Drink[]>(BASE_DRINKS);
  const [draft, setDraft] = useState<{ name: string; ml: string; abv: string }>();
  const load = () => getDrinks().then(setDrinks);
  useEffect(() => {
    load();
  }, []);
  const own = drinks.some((d) => d.name === value) && !BASE_DRINKS.some((d) => d.name === value);

  const chosen = drinks.find((d) => d.name === value);

  return (
    <>
      <Row>
        {drinks.map((d) => (
          <Button key={d.name} title={t(d.name)} secondary selected={d.name === value} onPress={() => onChange(d.name)} />
        ))}
        <Button title={draft ? t('Abbrechen') : t('➕ Eigenes')} secondary onPress={() => setDraft(draft ? undefined : { name: '', ml: '', abv: '' })} />
      </Row>
      {!!chosen?.abv && (
        <Row>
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
        </Row>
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
      {draft && (
        <>
          <Input placeholder={t('Name, z. B. Apfelwein')} value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={30} />
          <Input placeholder={t('Menge in ml, z. B. 300')} value={draft.ml} onChangeText={(ml) => setDraft({ ...draft, ml })} keyboardType="numeric" />
          <Input placeholder={t('Alkohol in %, z. B. 5,5')} value={draft.abv} onChangeText={(abv) => setDraft({ ...draft, abv })} keyboardType="numeric" />
          <T dim>{t('Menge und Prozente dienen nur der Promille-Schätzung.')}</T>
          <Button
            title={t('Getränk speichern')}
            onPress={async () => {
              const name = draft.name.trim();
              const ml = Number(draft.ml.replace(',', '.'));
              const abv = Number(draft.abv.replace(',', '.'));
              if (!name || !draft.abv.trim() || !(ml > 0 && ml <= 2000) || !(abv >= 0 && abv <= 96))
                throw new Error(t('Bitte Name, Menge (bis 2000 ml) und Prozente (0 bis 96) angeben.'));
              await addDrink({ name, ml, abv });
                api.syncSettings().catch(console.warn);
              await load();
              onChange(name);
              setDraft(undefined);
            }}
          />
        </>
      )}
    </>
  );
}
