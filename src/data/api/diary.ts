// SPDX-License-Identifier: GPL-3.0-or-later
import { random } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { every, inOrder, note, text } from '../core/state.ts';
import type { Api } from '../types.ts';
import { t } from '../../lib/i18n.ts';

export function diaryApi(o: Core) {
  const { quiet, reached, deleteOwn, shareHistory, act, read } = o;
  return {
    history: () => read((s) => s.log),
    keptBadges: () =>
      read((s) => {
        const all = Object.entries(s.kept ?? {});
        return { dates: Object.fromEntries(all.filter(([, [, since]]) => since).map(([icon, [, since]]) => [icon, since])), lost: all.filter(([, [, since]]) => !since).map(([icon]) => icon) };
      }),
    keepBadges: (dates) =>
      act(async (_, s) => {
        const fresh = every(Object.keys(dates)).filter((icon) => !s.kept?.[icon]?.[1]);
        // One you lost has to be reached again: whoever asks may have looked before you deleted something.
        const again = fresh.some((icon) => s.kept?.[icon]) ? await reached(s.log) : [];
        for (const icon of fresh) if (!s.kept?.[icon] || again.includes(icon)) note(s, icon, dates[icon]);
      }),
    addEntry: (entry) =>
      act(async (sk, s) => {
        s.log.push({ ...entry, key: `manual:${random(12)}`, mine: true, ...((await quiet?.()) && { test: true }) });
        inOrder(s);
        return shareHistory(sk, s);
      }),
    editEntry: (key, entry) =>
      act(async (sk, s) => {
        const found = s.log.find((e) => e.key === key);
        if (!found) throw new Error(t('Diesen Eintrag gibt es nicht mehr.'));
        Object.assign(found, { drink: text(entry.drink, 30), at: entry.at, until: entry.until, place: entry.place, position: entry.position });
        inOrder(s);
        await shareHistory(sk, s);
      }),
    deleteEntry: (key) =>
      act(async (sk, s) => {
        await deleteOwn(s, key);
        await shareHistory(sk, s);
      }),
  } satisfies Partial<Api>;
}
