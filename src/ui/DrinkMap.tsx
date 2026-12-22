// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';

import type { LogEntry } from '@/data/types';
import { dateTime } from '@/lib/dates';
import { navigateTo } from '@/lib/device';
import { drinkIcon } from '@/lib/drinks';
import { mapHtml } from '@/lib/mapHtml';
import { Map } from '@/ui/Map';

/** Where the drinks of a log were, one pin each. */
export function DrinkMap({ entries }: { entries: LogEntry[] }) {
  const markers = entries.flatMap((e) => (e.position ? [{ ...e.position, icon: drinkIcon(e.drink), label: `${t(e.drink)} · ${dateTime(e.at)}` }] : []));
  return <Map html={mapHtml(markers, undefined, { navigate: true })} onPick={navigateTo} />;
}
