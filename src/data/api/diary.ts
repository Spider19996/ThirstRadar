// SPDX-License-Identifier: GPL-3.0-or-later
import { random } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { trim, text } from '../core/state.ts';
import type { Api } from '../types.ts';
import { t } from '../../lib/i18n.ts';

export function diaryApi(o: Core) {
  const { quiet, shareHistory, act, read } = o;
  return {
    history: () => read((s) => s.log),
    addEntry: (entry) =>
      act(async (sk, s) => {
        s.log.push({ ...entry, key: `manual:${random(12)}`, mine: true, ...((await quiet?.()) && { test: true }) });
        trim(s);
        return shareHistory(sk, s);
      }),
    editEntry: (key, entry) =>
      act(async (sk, s) => {
        const found = s.log.find((e) => e.key === key);
        if (!found) throw new Error(t('Diesen Eintrag gibt es nicht mehr.'));
        Object.assign(found, { drink: text(entry.drink, 30), at: entry.at, until: entry.until, place: entry.place, position: entry.position });
        trim(s);
        await shareHistory(sk, s);
      }),
    deleteEntry: (key) =>
      act(async (sk, s) => {
        s.log = s.log.filter((e) => e.key !== key);
        await shareHistory(sk, s);
      }),
  } satisfies Partial<Api>;
}
