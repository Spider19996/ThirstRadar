// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Text, View } from 'react-native';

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
    <View accessibilityRole="progressbar" accessibilityLabel={text} style={{ marginTop: 10, borderWidth: 2, borderColor: colors.accent, borderRadius: 20, gap: 6, padding: 4, paddingTop: 12 }}>
      <View style={{ position: 'absolute', top: -11, left: 14, paddingHorizontal: 6, backgroundColor: colors.bg }}>
        <Text style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{`🍻 ${title}`}</Text>
      </View>
      {/* Built as when nobody is out, the mug standing where the flag does. */}
      <Card tight>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {/* A box as high as the glass itself, so the row centres what is seen and not the room for the foam. */}
          <View style={{ width: 44, height: 40 }}>
            <View testID="mug" style={{ position: 'absolute', left: -9, top: -21, transform: [{ scale: 0.6 }] }}>
              <Mug />
            </View>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{t('Wird gezapft …')}</Text>
            {text !== title && <Text style={{ color: colors.text, fontSize: 14 }}>{text}</Text>}
          </View>
        </View>
      </Card>
      {/* Stands where the call does when nobody is out. */}
      <Text style={{ color: colors.accent, fontSize: 17, lineHeight: 24, paddingVertical: 4, fontWeight: '800', textAlign: 'center' }}>{t('Gutes Bier braucht seine Zeit.')}</Text>
    </View>
  );
}

/** A mug that is being tapped, over and over. */
function Mug() {
  const colors = useColors();
  const [fill] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(fill, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.delay(400),
        Animated.timing(fill, { toValue: 0, duration: 600, easing: Easing.in(Easing.quad), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [fill]);
  const beer = fill.interpolate({ inputRange: [0, 1], outputRange: [6, 54] });
  // Sunk into the beer, so no gap shows below the round bubbles.
  const foam = fill.interpolate({ inputRange: [0, 1], outputRange: [3, 51] });
  return (
    <View style={{ width: 62, height: 76 }}>
      <View style={{ position: 'absolute', right: 0, top: 26, width: 24, height: 34, borderWidth: 5, borderColor: colors.text, borderRadius: 12 }} />
      <View style={{ width: 46, height: 66, marginTop: 10, borderWidth: 3, borderColor: colors.text, borderRadius: 8, backgroundColor: colors.card, overflow: 'hidden', justifyContent: 'flex-end' }}>
        <Animated.View style={{ height: beer, backgroundColor: colors.accent }} />
      </View>
      {/* The foam rides on the beer and spills over the rim at the top. */}
      <Animated.View style={{ position: 'absolute', left: 0, bottom: foam, flexDirection: 'row' }}>
        <View style={{ position: 'absolute', left: 3, width: 40, bottom: 0, height: 8, backgroundColor: '#fff8e7' }} />
        {[14, 18, 16].map((size, i) => (
          <View key={i} style={{ width: size, height: size, borderRadius: size / 2, marginLeft: i ? -2 : 1, marginBottom: i === 1 ? 0 : -2, backgroundColor: '#fff8e7' }} />
        ))}
      </Animated.View>
    </View>
  );
}

/** Beside a heading while the list below is already there but may be behind. */
export function Updating() {
  const colors = useColors();
  return useLooking() ? <ActivityIndicator size="small" color={colors.accent} accessibilityLabel={t('Wird aktualisiert …')} /> : null;
}
