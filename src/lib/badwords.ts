// SPDX-License-Identifier: GPL-3.0-or-later
// A filter for names and nicknames. It catches the usual insults and slurs, not every trick.

/** Found anywhere inside a word, so that compounds count too: "MegaPussy", "Dorfdepp". */
const INSIDE = [
  'arsch', 'wichs', 'wixer', 'wixxer', 'hure', 'fotz', 'schlampe', 'nutte', 'pussy', 'muschi', 'titten', 'penis', 'vagina', 'fick',
  'missgeburt', 'misgeburt', 'schwuchtel', 'stricher', 'scheiss', 'drecksau', 'drecksack', 'dreckschwein', 'pottsau', 'saukerl', 'sauhund',
  'kackbratze', 'idiot', 'depp', 'trottel', 'penner', 'vollpfosten', 'behindert', 'bastard', 'schwanzlutscher', 'pimmel', 'spast',
  'mongo', 'kanake', 'kanacke', 'neger', 'nazi', 'siegheil', 'heilhitler', 'hitler',
  'pussi', 'megapuss', 'votze', 'kackfresse', 'hackfresse', 'saufresse', 'judensau', 'kacke', 'pisser', 'pissnelke', 'miststuck', 'miststueck',
  'dreckstuck', 'dreckstueck', 'flittchen', 'bumsen', 'sperma', 'vergewaltig', 'kinderschander', 'kinderschaender', 'padophil', 'paedophil',
  'spacko', 'spacken', 'vollhorst', 'fettsack', 'fettsau', 'schwachkopf', 'dummkopf', 'hohlkopf', 'sackgesicht', 'kruppel', 'krueppel',
  'zigeuner', 'riesenschwanz', 'schlappschwanz',
  'bullshit', 'shithead', 'dipshit', 'shitface', 'dumbass', 'jackass', 'douchebag', 'bollocks', 'scumbag', 'skank', 'pussie', 'pedophil',
  'nigger', 'nigga', 'fuck', 'asshole', 'arsehole', 'bitch', 'faggot', 'dickhead', 'cocksucker', 'cunt', 'slut', 'whore', 'wanker', 'retard',
];
/** Only as a word of their own: they are part of too many names, as in Dessau or Hancock. */
const WORD = ['sau', 'cock', 'puss', 'mose', 'moese', 'schwanz', 'assi', 'asi', 'tunte', 'tussi', 'luder', 'hirni', 'honk', 'pisse', 'bums',
  'ass', 'arse', 'shit', 'twat', 'prick', 'wank', 'tosser', 'moron', 'jerk', 'fag', 'tits', 'boobs', 'cum', 'rapist', 'tranny', 'kike', 'spic', 'chink', 'coon'];
/** Harmless words and names with one of the above inside; they are set aside before looking. */
const FINE = /scunthorpe|marsch|barsch|harsch|karsch|warsch|arschad|thure|schure|nazim|mongol|penisola/g;

const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '€': 'e' };

/** Lower case, without accents, digits read as letters. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0134578@$!€]/g, (c) => LEET[c] ?? c);

function check(text: string) {
  const words = text.split(/[^a-z]+/).filter(Boolean);
  // "h u r e" and "a.r.s.c.h" are one word as well.
  if (words.length > 2 && words.every((w) => w.length === 1)) words.splice(0, words.length, words.join(''));
  return words.some((w) => WORD.includes(w) || INSIDE.some((bad) => w.replace(FINE, ' ').includes(bad)));
}

/** What was found before: stored texts are looked at on every read, and a log has the same few drinks and places over and over. */
const looked = new Map<string, boolean>();
export function isRude(name: string) {
  let rude = looked.get(name);
  if (rude === undefined) {
    // Drawn-out letters are pulled together, to one or to two: "fuuuuck" and "pusssy".
    rude = ['$1', '$1$1'].some((to) => check(plain(name).replace(/(.)\1{2,}/g, to)));
    if (looked.size >= 5000) looked.clear();
    looked.set(name, rude);
  }
  return rude;
}

/** The name, or nothing if it must not be shown. */
export const clean = (name: string) => (isRude(name) ? '' : name);
