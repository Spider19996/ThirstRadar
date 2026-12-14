// SPDX-License-Identifier: GPL-3.0-or-later
/** `ml` and `abv` (percent by volume) only feed the private blood alcohol estimate. */
export type Drink = { name: string; ml: number; abv: number };

export const BASE_DRINKS: Drink[] = [
  { name: 'Bier', ml: 500, abv: 5 },
  { name: 'Radler', ml: 500, abv: 2.5 },
  { name: 'Wein', ml: 200, abv: 12 },
  { name: 'Cocktail', ml: 300, abv: 12 },
  { name: 'Alkoholfrei', ml: 330, abv: 0 },
  { name: 'Kaffee', ml: 200, abv: 0 },
];
