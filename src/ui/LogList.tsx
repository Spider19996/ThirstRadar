// SPDX-License-Identifier: GPL-3.0-or-later
// A log as a list, your own or a friend's: a heading for each day, one line for each entry.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import type { Friend, LogEntry } from '@/data/types';
import { clock } from '@/lib/dates';
import { drinkIcon } from '@/lib/drinks';
import { locale, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { lasted } from '@/lib/stats';
import { Card, useColors } from '@/ui';

/** So many entries are drawn at first, and again whenever the end comes near: a long log takes seconds as a whole. */
const STEP = 100;

/** `entries` newest first; `action` is what stands at the end of a line. */
export function LogList({ entries, friends, action }: { entries: LogEntry[]; friends: Friend[]; action?: (e: LogEntry) => ReactNode }) {
  const colors = useColors();
  const [shown, setShown] = useState(STEP);
  const end = useRef<ComponentRef<typeof View>>(null);
  const more = entries.length > shown;
  useEffect(() => {
    if (!more) return;
    // Watched anew after each step: as long as the end stays in sight nothing changes, and nothing would be told.
    const watch = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && setShown(shown + STEP));
    watch.observe(end.current as unknown as Element);
    return () => watch.disconnect();
  }, [more, shown]);
  return (
    <>
      {days(entries.slice(0, shown)).map(([day, list]) => (
        <View key={day} style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{day}</Text>
          <Card tight>
            {list.map((e) => <Line key={e.key} e={e} friends={friends} action={action} />)}
          </Card>
        </View>
      ))}
      {/* Reaches up from the end, so that the next ones are there before you are. */}
      {more && <View ref={end} style={{ position: 'absolute', bottom: 0, width: 1, height: 2000, pointerEvents: 'none' }} />}
    </>
  );
}

/** On its own, so that those already there are not drawn again with each step. */
function Line({ e, friends, action }: { e: LogEntry; friends: Friend[]; action?: (e: LogEntry) => ReactNode }) {
  const colors = useColors();
  const me = useSession()?.id;
  // In a friend's log you may be the company yourself.
  const company = (ids: string[]) => {
    const names = friends.filter((f) => ids.includes(f.id)).map((f) => f.name).join(', ');
    if (me && ids.includes(me)) return names ? t('mit dir und {names}', { names }) : t('mit dir');
    return names && t('mit {names}', { names });
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 20 }}>{drinkIcon(e.drink)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
          {`${clock(e.at)} · ${t(e.drink)}`}
        </Text>
        <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>
          {[e.place, lasted(e.at, e.until), company(e.with)].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {action?.(e)}
    </View>
  );
}

/** The entries by calendar day, newest first, under the name of the day. */
function days(entries: LogEntry[]): [string, LogEntry[]][] {
  const by = new Map<number, LogEntry[]>();
  const midnight = (at: number | string) => new Date(at).setHours(0, 0, 0, 0);
  for (const e of entries) by.set(midnight(e.at), [...(by.get(midnight(e.at)) ?? []), e]);
  const today = midnight(Date.now());
  return [...by].map(([day, list]) => {
    const date = new Date(day);
    // Rounded, as a day with a clock change is not 24 hours long.
    const ago = Math.round((day - today) / 86_400_000);
    const name = ago >= -1
      ? new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(ago, 'day')
      : date.toLocaleDateString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
    return [name.charAt(0).toUpperCase() + name.slice(1), list];
  });
}
