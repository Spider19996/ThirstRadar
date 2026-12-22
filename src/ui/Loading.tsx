// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { api } from '@/data';
import { t } from '@/lib/i18n';
import { Card, useColors } from '.';

/** True until the relays have been asked, after opening the app and after coming back to it. */
export function useLooking() {
  const [looking, setLooking] = useState(() => !api.looked());
  useEffect(() => {
    const check = () => setLooking(!api.looked());
    check();
    return api.onSynced(check);
  }, []);
  return looking;
}

/** In place of "nothing here", as long as that is not certain. Drawn like the cards that are on their way. */
export function Loading({ text }: { text: string }) {
  const colors = useColors();
  const title = t('Lädt …');
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={text} style={{ marginTop: 10, borderWidth: 2, borderColor: colors.accent, borderRadius: 20, padding: 4, paddingTop: 12 }}>
      <View style={{ position: 'absolute', top: -11, left: 14, paddingHorizontal: 6, backgroundColor: colors.bg }}>
        <Text style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{`🍻 ${title}`}</Text>
      </View>
      <Card tight>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
          {/* Where there is nothing more to say, grey bars stand for the name and the line below it. */}
          <View style={{ flex: 1, gap: 8 }}>
            {text !== title ? (
              <Text style={{ color: colors.text, fontSize: 14 }}>{text}</Text>
            ) : (
              ['55%', '80%'].map((width) => <View key={width} style={{ width: width as `${number}%`, height: 10, borderRadius: 5, backgroundColor: colors.dim, opacity: 0.3 }} />)
            )}
          </View>
        </View>
      </Card>
    </View>
  );
}

/** Beside a heading while the list below is already there but may be behind. */
export function Updating() {
  const colors = useColors();
  return useLooking() ? <ActivityIndicator size="small" color={colors.accent} accessibilityLabel={t('Wird aktualisiert …')} /> : null;
}
