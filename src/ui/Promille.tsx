// SPDX-License-Identifier: GPL-3.0-or-later
// Only you see this. It is never shared and never rewarded.
import { locale, t } from '@/lib/i18n';
import { clock } from '@/lib/dates';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { clearSips, getBody, getSips, removeLastSip } from '@/lib/prefs';
import { promille, soberAt, type Body, type Sip } from '@/lib/promille';
import { Button, Card, Chip, confirm, T, useColors } from '.';

/** The drinks of the last day and your body data, looked at again every minute. */
function useSips(changed: number) {
  const [state, setState] = useState<{ sips: Sip[]; body: Body | null; now: number }>({ sips: [], body: null, now: 0 });
  const load = useCallback(async () => setState({ sips: await getSips(), body: await getBody(), now: Date.now() }), []);
  useFocusEffect(useCallback(() => void load(), [load]));
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 60_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load, changed]);
  return { ...state, load };
}

/** The estimate in short, for the tab; nothing without body data. */
export function usePromilleText(changed: number) {
  const { sips, body, now } = useSips(changed);
  return body ? permille(promille(sips, body, now)) : undefined;
}

export function Promille({ changed }: { changed: number }) {
  const { sips, body, now, load } = useSips(changed);
  const value = body ? promille(sips, body, now) : 0;
  const sober = body ? soberAt(sips, body, now) : undefined;
  return (
    <View style={{ gap: 12 }}>
      <Card>
      {!body ? (
        <Button title={t('Promille schätzen: Körperdaten angeben')} secondary onPress={() => router.push({ pathname: '/settings/[section]', params: { section: 'body' } })} />
      ) : (
        <T>
          {`≈ ${permille(value)}`}
          {sober && value >= 0.05 ? ` ${t('(nüchtern gegen {time} Uhr)', { time: clock(sober) })}` : ''}
        </T>
      )}
      {body && now > 0 && <Curve sips={sips} body={body} now={now} />}
      {sips.length > 0 && (
        <>
          <T dim>{t('{drinks} in 24 h. Grobe Schätzung, kann deutlich abweichen. Nie zum Entscheiden, ob du fahren darfst.', {
            drinks: sips.length === 1 ? t('1 alkoholisches Getränk') : t('{n} alkoholische Getränke', { n: sips.length }),
          })}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip wide label={t('Letztes entfernen')} onPress={async () => { await removeLastSip(); await load(); }} />
            <Chip wide label={t('Alle entfernen')} onPress={() => confirm(t('Alle entfernen?'), t('Die Zählung der letzten 24 Stunden beginnt von vorn.'), t('Entfernen'), async () => { await clearSips(); await load(); })} />
          </View>
        </>
      )}
      </Card>
    </View>
  );
}

const HEIGHT = 110;
const permille = (v: number) => `${v.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ‰`;

/** From the first drink until sober: solid up to now, dashed for what is still to come. Touch it to read any time. */
function Curve({ sips, body, now }: { sips: Sip[]; body: Body; now: number }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState<number>();
  // With nothing to draw yet: a flat line from six hours ago to six hours ahead.
  const idle = 6 * 3_600_000;
  const start = sips.length ? Math.min(...sips.map((s) => s.at)) : now - idle;
  const end = sips.length ? Math.max(soberAt(sips, body, now) ?? now, now + 60_000) : now + idle;
  // Evenly spaced, plus the moments just before and after each drink, so that the steps are sharp.
  const times = [...new Set([...Array.from({ length: 61 }, (_, i) => start + ((end - start) * i) / 60), ...sips.flatMap((s) => [s.at - 1, s.at]), now])]
    .filter((at) => at >= start && at <= end)
    .sort((a, b) => a - b);
  const points = times.map((at) => ({ at, v: promille(sips, body, at) }));
  const peak = Math.max(0.5, ...points.map((p) => p.v));
  const x = (at: number) => 5 + ((at - start) / (end - start)) * (width - 10);
  const y = (v: number) => 5 + (1 - v / peak) * (HEIGHT - 10);
  const path = (list: typeof points) => list.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const at = touched ?? now;
  const read = (e: { nativeEvent: { locationX: number } }) =>
    setTouched(Math.min(end, Math.max(start, start + ((e.nativeEvent.locationX - 5) / (width - 10)) * (end - start))));
  return (
    <View style={{ gap: 4 }}>
      <T dim>{`${touched === undefined ? t('Jetzt') : clock(at)}: ${permille(promille(sips, body, at))} · ${t('Höchstwert {value}', { value: permille(Math.max(...points.map((p) => p.v))) })}`}</T>
      <View
        accessibilityRole="image"
        accessibilityLabel={t('Verlauf des geschätzten Promillewerts')}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={read}
        onResponderMove={read}
        onResponderRelease={() => setTouched(undefined)}
        onResponderTerminate={() => setTouched(undefined)}
        style={{ height: HEIGHT }}>
        {width > 0 && (
          <View pointerEvents="none">
            <Svg width={width} height={HEIGHT}>
              <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={colors.dim} strokeWidth={1} opacity={0.4} />
              <Path d={path(points.filter((p) => p.at <= now))} stroke={colors.accent} strokeWidth={2} fill="none" />
              <Path d={path(points.filter((p) => p.at >= now))} stroke={colors.accent} strokeWidth={2} strokeDasharray="5 5" fill="none" />
              <Line x1={x(at)} x2={x(at)} y1={0} y2={HEIGHT} stroke={colors.dim} strokeWidth={1} opacity={0.5} />
              <Circle cx={x(at)} cy={y(promille(sips, body, at))} r={5} fill={colors.accent} stroke={colors.card} strokeWidth={2} />
            </Svg>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T dim>{clock(start)}</T>
        <T dim>{clock(end)}</T>
      </View>
    </View>
  );
}
