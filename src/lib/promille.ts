// SPDX-License-Identifier: GPL-3.0-or-later
// Rough estimate only: Widmark's formula with body water after Watson.
export type Body = { sex: 'm' | 'f' | 'x'; weight: number; height: number; age: number };
export type Sip = { at: number; ml: number; abv: number };

/** Permille broken down per hour; a cautious middle value. */
const PER_HOUR = 0.15;

function bodyWater({ sex, weight, height, age }: Body): number {
  const male = 2.447 - 0.09516 * age + 0.1074 * height + 0.3362 * weight;
  const female = -2.097 + 0.1069 * height + 0.2466 * weight;
  return sex === 'm' ? male : sex === 'f' ? female : (male + female) / 2;
}

export const validBody = (b: Body) =>
  b.weight >= 30 && b.weight <= 300 && b.height >= 120 && b.height <= 230 && b.age >= 16 && b.age <= 110;

export function promille(sips: Sip[], body: Body, now = Date.now()): number {
  const water = bodyWater(body);
  let level = 0;
  let last = 0;
  for (const s of [...sips].sort((a, b) => a.at - b.at)) {
    if (s.at > now) break;
    level = Math.max(0, level - (PER_HOUR * (s.at - last)) / 3_600_000);
    // Grams of alcohol, about 15 % never reach the blood, which is about 80 % water
    // and weighs 1.055 kg a litre: permille is grams per kilogram of blood.
    level += (s.ml * (s.abv / 100) * 0.8 * 0.85 * 0.8) / (1.055 * water);
    last = s.at;
  }
  return Math.max(0, level - (PER_HOUR * (now - last)) / 3_600_000);
}

/** Roughly when the estimate reaches zero, or null if it already has. */
export function soberAt(sips: Sip[], body: Body, now = Date.now()): number | null {
  const level = promille(sips, body, now);
  return level > 0 ? now + (level / PER_HOUR) * 3_600_000 : null;
}
