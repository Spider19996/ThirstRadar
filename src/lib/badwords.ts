// SPDX-License-Identifier: GPL-3.0-or-later
// A filter for names and nicknames. It catches the usual insults and slurs, not every trick.

/** Found anywhere inside a word: long or unmistakable enough not to hit real names. */
const INSIDE = [
  'arschloch', 'arschgeige', 'arschgesicht', 'wichser', 'wixer', 'wixxer', 'hurensohn', 'hurenkind', 'fotze', 'schlampe',
  'missgeburt', 'misgeburt', 'schwuchtel', 'stricher', 'fickfehler', 'ficken', 'fickdich', 'scheiss', 'drecksau', 'drecksack', 'dreckschwein',
  'kackbratze', 'vollidiot', 'vollpfosten', 'schwanzlutscher', 'pimmel', 'spasti', 'kinderficker', 'siegheil', 'heilhitler', 'hitler',
  'nigger', 'nigga', 'fuck', 'asshole', 'arsehole', 'bitch', 'faggot', 'dickhead', 'cocksucker', 'whore', 'wanker', 'retard',
];
/** Only as a word of their own: inside other words they are harmless, as in Scunthorpe or Nazim. */
const WORD = [
  'arsch', 'hure', 'huren', 'nutte', 'ficker', 'fick', 'penner', 'idiot', 'depp', 'trottel', 'spast', 'mongo', 'behindert', 'kanake', 'kanacke',
  'neger', 'nazi', 'fotz', 'wichs', 'sau', 'penis', 'vagina', 'titten', 'muschi', 'cunt', 'cock', 'pussy', 'slut', 'nutten', 'bastard',
];

const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '€': 'e' };

/** Lower case, without accents, digits read as letters, and drawn-out letters pulled together. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0134578@$!€]/g, (c) => LEET[c] ?? c)
    .replace(/(.)\1{2,}/g, '$1');

export function isRude(name: string) {
  const words = plain(name).split(/[^a-z]+/).filter(Boolean);
  // "h u r e" and "a.r.s.c.h" are one word as well.
  if (words.length > 2 && words.every((w) => w.length === 1)) words.splice(0, words.length, words.join(''));
  return words.some((w) => WORD.includes(w) || INSIDE.some((bad) => w.includes(bad)));
}

/** The name, or nothing if it must not be shown. */
export const clean = (name: string) => (isRude(name) ? '' : name);
