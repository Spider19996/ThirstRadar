# Refining badges

Status: built. The rules live in `src/lib/refine.ts`, the picker in `src/ui/EffectPicker.tsx`. The
developer settings have a sandbox to try it with made-up points and age.

Every badge starts in its own colour and can rise up to orange. There are two ways up, besides the
levels of its series.

## What can be refined

- A badge with a single level: as soon as it is earned.
- A series with several levels: not until its **last** level is earned, and only if that one is not
  orange yet. Until then the only way up is the next level.
- The age of a series counts from the day its last level was earned. The effect applies to the whole
  series, so the name of an earlier level can be worn with it.

That leaves 324 things to refine: 270 single badges and 54 finished series (5 end green, 2 blue,
36 red, 11 purple). The 14 series ending orange need nothing.

## 1. Age (free, counted from the day the badge, or a series' last level, was earned)

| Effect | Earliest after |
|---|---|
| Blue | 6 months |
| Red | 1 year |
| Purple | 2 years |
| Orange | 3 years |

## 2. Refinement points (the shortcut)

The numbers come from the badges as they are: 535 badges in 338 series. 270 series have only one
level (129 white, 134 green, 7 red); for them refinement and age are the only way up.

Every earned badge gives points once, by its own colour. Rarer colours give much more:

| | White | Yellow | Green | Blue | Red | Purple | Orange |
|---|---|---|---|---|---|---|---|
| Points per badge | 1 | 2 | 3 | 6 | 10 | 16 | 25 |
| Badges that exist | 176 | 12 | 193 | 39 | 68 | 25 | 22 |

All badges together give 2,643 points.

Price of one step for **one** badge, the same for every badge:

| to Blue | to Red | to Purple | to Orange |
|---|---|---|---|
| 15 | 30 | 60 | 120 |

From white, yellow or green all the way to orange costs 225 points.

What that means (the badge counts per player are assumptions, not measured):

| Player | Badges | About | Enough for, for example |
|---|---|---|---|
| Casual | 50 (30 white, 20 green) | 90 points | two badges to red (45 each) |
| Active | 150 (mostly white and green, a few rarer) | 380 points | one badge to orange and two more to red |
| Very active | 300 | 1,000 points | four badges to orange |
| Everything | 535 | 2,643 points | eleven badges to orange |

## Rules

- Higher levels of the same series keep unlocking their effect, as today.
- Refining only goes up: a green badge starts at green. Every plainer colour than the best one reached
  can be worn as well.
- Without a choice ("Automatic") the finest effect is worn, also one that has just come with age.
- Badges already earned count retroactively, for points and for age.
- Spent points stay spent.
- Refining never gives points, and neither does rising by age. Points come only from earning a badge,
  once, by its original colour. A white badge refined to orange still counts 1, not 25.

## What others see

Tapping a friend's badge shows what it took, and in addition how the worn effect was reached:

| Way | Mark | Text |
|---|---|---|
| Level of the series | none | "Effect: reached with <name of the level>" |
| Age | ⏳ | "Effect: earned by age, held for 2 years" |
| Refinement | 💎 | "Effect: refined with points" |

The mark also stands behind the badge name, so age is visible without tapping. If a level was
reached both ways, age wins, as it is the more valuable one.

The friend's app reports the way; it cannot be verified.

## Between devices

- Bought effects are synced with the other settings and merged, so a device that is behind cannot undo
  what was paid for.
- Friends get the effect as a short mark behind the worn badge (`#5a`: purple by age). Older versions of
  the app ignore it and show the badge's own effect.
