// SPDX-License-Identifier: GPL-3.0-or-later
/** `ml` and `abv` (percent by volume) only feed the private blood alcohol estimate. */
export type Drink = { name: string; ml: number; abv: number };

export const BASE_DRINKS: Drink[] = [
  { name: 'Bier', ml: 500, abv: 5 },
  { name: 'Radler', ml: 500, abv: 2.5 },
  { name: 'Wein', ml: 200, abv: 12 },
  { name: 'Sekt', ml: 100, abv: 11 },
  { name: 'Cocktail', ml: 300, abv: 12 },
  { name: 'Longdrink', ml: 300, abv: 8 },
  { name: 'Likör', ml: 40, abv: 20 },
  { name: 'Schnaps', ml: 40, abv: 38 },
  { name: 'Whisky', ml: 40, abv: 40 },
  { name: 'Alkoholfrei', ml: 330, abv: 0 },
  { name: 'Kaffee', ml: 200, abv: 0 },
];

const ICONS: Record<string, string> = {
  Bier: '🍺', Radler: '🍋', Wein: '🍷', Sekt: '🥂', Cocktail: '🍹', Longdrink: '🍸', Likör: '🍸', Schnaps: '🥃', Whisky: '🥃', Alkoholfrei: '🥤', Kaffee: '☕',
};
/** What a drink looks like on the map; your own drinks get the mug. */
export const drinkIcon = (name?: string) => (name && ICONS[name]) || '🍺';

/** The glasses and bottles to choose from, by how strong the drink is. */
export function sizesFor({ ml, abv }: Drink): number[] {
  const usual = abv >= 25 ? [20, 40] : abv >= 9 ? [100, 125, 200, 250, 300, 400] : [200, 300, 330, 400, 500, 1000];
  return [...new Set([...usual, ml])].sort((a, b) => a - b);
}
