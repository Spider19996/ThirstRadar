// SPDX-License-Identifier: GPL-3.0-or-later
/** `ml` and `abv` (percent by volume) only feed the private blood alcohol estimate. */
/** `family` names the basic drink this is a kind of; basic drinks have none. */
export type Drink = { name: string; ml: number; abv: number; family?: string };

// name, ml, percent, icon. The first of each list is the basic one, the rest are its kinds.
type Row = [string, number, number, string];
const FAMILIES: Row[][] = [
  [['Bier', 500, 5, '🍺'], ['Pils', 500, 4.9, '🍄'], ['Helles', 500, 5, '☀️'], ['Export', 500, 5.3, '🚢'], ['Weizen', 500, 5.4, '🌾'], ['Kellerbier', 500, 5.2, '🛢️'], ['Märzen', 500, 5.8, '🎪'], ['Dunkel', 500, 5, '🌙'], ['Schwarzbier', 500, 4.8, '🖤'], ['Bock', 500, 6.8, '🐐'], ['Kölsch / Alt', 200, 4.8, '⛪'], ['IPA', 330, 6.5, '🐘'], ['Radler', 500, 2.5, '🚲']],
  [['Wein', 200, 12, '🍷'], ['Weißwein', 200, 12, '🍇'], ['Rotwein', 200, 13, '🍒'], ['Rosé', 200, 12, '🌹'], ['Weinschorle', 250, 6, '💦'], ['Glühwein', 200, 10, '🎄'], ['Apfelwein', 250, 6, '🍎'], ['Cider', 330, 4.5, '🍏']],
  [['Sekt', 100, 11, '🥂'], ['Prosecco', 100, 11, '✨'], ['Champagner', 100, 12, '🍾'], ['Hugo', 200, 7, '🌸']],
  [['Cocktail', 300, 12, '🍹'], ['Mojito', 300, 10, '🌱'], ['Caipirinha', 250, 15, '🍈'], ['Aperol Spritz', 200, 9, '🍊'], ['Piña Colada', 300, 13, '🍍'], ['Margarita', 150, 18, '🧂'], ['Sex on the Beach', 300, 11, '🏖️'], ['Long Island Iced Tea', 300, 20, '🗽'], ['Moscow Mule', 250, 10, '🐴']],
  [['Longdrink', 300, 8, '🍸'], ['Gin Tonic', 300, 9, '🧊'], ['Wodka Energy', 300, 8, '🔋'], ['Wodka Lemon', 300, 9, '🍋'], ['Cola-Rum', 300, 9, '🏴‍☠️'], ['Whisky Cola', 300, 9, '🤠']],
  [['Likör', 40, 20, '🍶'], ['Kräuterlikör', 40, 35, '🌿'], ['Pfefferminzlikör', 20, 18, '🍃'], ['Sahnelikör', 40, 17, '🐮']],
  [['Schnaps', 40, 38, '🥃'], ['Wodka', 40, 40, '🥔'], ['Korn', 20, 32, '🌽'], ['Tequila', 40, 38, '🌵'], ['Obstler', 20, 40, '🍐'], ['Whisky', 40, 40, '🪵'], ['Rum', 40, 40, '🦜'], ['Gin', 40, 40, '🫐'], ['Ouzo', 40, 38, '🏛️']],
  [['Alkoholfrei', 330, 0, '🚗'], ['Wasser', 330, 0, '💧'], ['Limo / Cola', 330, 0, '🥤'], ['Apfelschorle', 330, 0, '🫧'], ['Saft', 250, 0, '🧃'], ['Energy', 250, 0, '⚡'], ['Kaffee', 200, 0, '☕'], ['Tee', 250, 0, '🫖'], ['Alkoholfreies Bier', 500, 0, '🍻']],
];

export const BASE_DRINKS: Drink[] = FAMILIES.flatMap(([[base, ...rest], ...kinds]) => [
  { name: base, ml: rest[0], abv: rest[1] },
  ...kinds.map(([name, ml, abv]) => ({ name, ml, abv, family: base })),
]);

const FAMILY = new Map(BASE_DRINKS.map((d) => [d.name, d.family]));
/** The basic drink behind a name; own drinks are their own. */
export const familyOf = (name: string) => FAMILY.get(name) ?? name;

/** The names of your own drinks that have alcohol. */
export const strongOnes = (drinks: Drink[]) => drinks.filter((d) => d.abv > 0 && !FAMILY.has(d.name)).map((d) => d.name);

const ICONS: Record<string, string> = Object.fromEntries(FAMILIES.flat().map(([name, , , icon]) => [name, icon]));
/** What a drink looks like on the map; your own drinks get the mug. */
export const drinkIcon = (name?: string) => (name && ICONS[name]) || '🍺';

/** The glasses and bottles to choose from, by how strong the drink is. */
export function sizesFor({ ml, abv }: Drink): number[] {
  const usual = abv >= 25 ? [20, 40] : abv >= 9 ? [100, 125, 200, 250, 300, 400] : [200, 300, 330, 400, 500, 1000];
  return [...new Set([...usual, ml])].sort((a, b) => a - b);
}
