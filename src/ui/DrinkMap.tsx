// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { View } from 'react-native';

import type { LogEntry } from '@/data/types';
import { dateTime } from '@/lib/dates';
import { navigateTo } from '@/lib/device';
import { drinkIcon } from '@/lib/drinks';
import { mapHtml } from '@/lib/mapHtml';
import { Map } from '@/ui/Map';
import { Choices, T } from '.';

type Span = 'today' | 'week' | 'month' | 'all';

/** When a span begins. A day lasts until 6 in the morning, so that a night out stays in one piece. */
function since(span: Span) {
  if (span === 'all') return 0;
  const day = new Date(Date.now() - 6 * 3_600_000);
  day.setHours(6, 0, 0, 0);
  day.setDate(day.getDate() - { today: 0, week: 6, month: 29 }[span]);
  return day.getTime();
}

/** Where the drinks of a log were. `entries` come newest first. */
export function DrinkMap({ entries }: { entries: LogEntry[] }) {
  const [span, setSpan] = useState<Span>('all');
  const from = since(span);
  const markers = entries.flatMap((e) => (e.position && e.at >= from ? [{ ...e.position, icon: drinkIcon(e.drink), label: `${t(e.drink)} · ${dateTime(e.at)}` }] : []));
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 8, gap: 6 }}>
        <Choices<Span> value={span} onChange={setSpan} options={[['today', t('Heute')], ['week', t('7 Tage')], ['month', t('30 Tage')], ['all', t('Alles')]]} />
        {markers.length === 0 && <T dim>{entries.some((e) => e.position) ? t('Kein Eintrag mit Ort in diesem Zeitraum.') : t('Noch kein Eintrag mit Ort.')}</T>}
      </View>
      <Map html={mapHtml(markers, undefined, { log: true })} onPick={navigateTo} />
    </View>
  );
}
