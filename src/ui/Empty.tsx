// SPDX-License-Identifier: GPL-3.0-or-later
// A page with nothing on it yet, with some character: a sign, a saying and what to do about it.
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Card, useColors } from '.';
import { Frame } from './Frame';

/** `plain` leaves out the yellow frame, which belongs to the first page and the friends. */
export function Empty({ heading, plain, icon, title, text, call }: { heading: string; plain?: boolean; icon?: string; title?: ReactNode; text?: ReactNode; call: string[] }) {
  const c = useColors();
  const inside = (
    <>
      {!!icon && (
        <Card tight>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 24 }}>{icon}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>{title}</Text>
              <Text style={{ color: c.text, fontSize: 14 }}>{text}</Text>
            </View>
          </View>
        </Card>
      )}
      <Text style={{ color: c.accent, fontSize: 17, lineHeight: 24, paddingVertical: 4, fontWeight: '800', textAlign: 'center' }}>
        {/* Each sentence in one piece; the next moves below where both do not fit. */}
        {call.map((line, i) => (
          <Text key={line}>
            {i > 0 && ' '}
            <Text style={{ display: 'inline-block' } as object}>{line}</Text>
          </Text>
        ))}
      </Text>
    </>
  );
  if (!plain) return <Frame title={heading}>{inside}</Frame>;
  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header" style={{ color: c.accent, fontSize: 14, fontWeight: '700' }}>{heading}</Text>
      {inside}
    </View>
  );
}
