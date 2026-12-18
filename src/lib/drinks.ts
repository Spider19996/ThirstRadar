// SPDX-License-Identifier: GPL-3.0-or-later
/** `ml` and `abv` (percent by volume) only feed the private blood alcohol estimate. */
/** `family` names the basic drink this is a kind of; basic drinks have none. */
export type Drink = { name: string; ml: number; abv: number; family?: string };

// name, ml, percent, icon. The first of each list is the basic one, the rest are its kinds.
type Row = [string, number, number, string];
const FAMILIES: Row[][] = [
  [['Bier', 500, 5, '🍺'], ['Pils', 500, 4.9, '🍺'], ['Helles', 500, 5, '🍺'], ['Weizen', 500, 5.4, '🍺'], ['Dunkel', 500, 5, '🍺'], ['Schwarzbier', 500, 4.8, '🍺'], ['Bock', 500, 6.8, '🍺'], ['Kölsch / Alt', 200, 4.8, '🍺'], ['Radler', 500, 2.5, '🍋']],
  [['Wein', 200, 12, '🍷'], ['Weißwein', 200, 12, '🥂'], ['Rotwein', 200, 13, '🍷'], ['Rosé', 200, 12, '🍷'], ['Weinschorle', 250, 6, '🍷'], ['Glühwein', 200, 10, '🍷']],
  [['Sekt', 100, 11, '🥂'], ['Prosecco', 100, 11, '🥂'], ['Champagner', 100, 12, '🍾']],
  [['Cocktail', 300, 12, '🍹'], ['Mojito', 300, 10, '🍹'], ['Caipirinha', 250, 15, '🍹'], ['Aperol Spritz', 200, 9, '🍊']],
  [['Longdrink', 300, 8, '🍸'], ['Gin Tonic', 300, 9, '🍸'], ['Wodka Energy', 300, 8, '🍸'], ['Cola-Rum', 300, 9, '🍸']],
  [['Likör', 40, 20, '🍸'], ['Kräuterlikör', 40, 35, '🌿']],
  [['Schnaps', 40, 38, '🥃'], ['Wodka', 40, 40, '🥃'], ['Korn', 20, 32, '🥃'], ['Tequila', 40, 38, '🌵'], ['Obstler', 20, 40, '🍐'], ['Whisky', 40, 40, '🥃']],
  [['Alkoholfrei', 330, 0, '🥤'], ['Wasser', 330, 0, '💧'], ['Limo / Cola', 330, 0, '🥤'], ['Saft', 250, 0, '🧃'], ['Energy', 250, 0, '⚡'], ['Kaffee', 200, 0, '☕'], ['Tee', 250, 0, '🫖'], ['Alkoholfreies Bier', 500, 0, '🍺']],
];

export const BASE_DRINKS: Drink[] = FAMILIES.flatMap(([[base, ...rest], ...kinds]) => [
  { name: base, ml: rest[0], abv: rest[1] },
  ...kinds.map(([name, ml, abv]) => ({ name, ml, abv, family: base })),
]);

/** The basic drink behind a name; own drinks are their own. */
export const familyOf = (name: string) => BASE_DRINKS.find((d) => d.name === name)?.family ?? name;

const ICONS: Record<string, string> = Object.fromEntries(FAMILIES.flat().map(([name, , , icon]) => [name, icon]));
/** What a drink looks like on the map; your own drinks get the mug. */
export const drinkIcon = (name?: string) => (name && ICONS[name]) || '🍺';

/** The glasses and bottles to choose from, by how strong the drink is. */
export function sizesFor({ ml, abv }: Drink): number[] {
  const usual = abv >= 25 ? [20, 40] : abv >= 9 ? [100, 125, 200, 250, 300, 400] : [200, 300, 330, 400, 500, 1000];
  return [...new Set([...usual, ml])].sort((a, b) => a - b);
}
