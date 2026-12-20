// SPDX-License-Identifier: GPL-3.0-or-later
// The Android quick settings tile opens the app with `?quick=bier`. A few seconds to stop it, because any
// link can carry that, and a finger can slip in the quick settings.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Modal, View } from 'react-native';

import { api } from '@/data';
import { currentPosition } from '@/lib/device';
import { t } from '@/lib/i18n';
import { addSip } from '@/lib/prefs';
import { Button, notice, showError, T, useColors } from '.';

/** Read once, at the start. */
let asked = typeof location !== 'undefined' && new URLSearchParams(location.search).get('quick') === 'bier';
/** Out of the address once dealt with, so that a reload does not ask again. Earlier, the router puts it back. */
const tidy = () => history.replaceState(history.state, '', location.pathname);

async function send() {
  const position = await currentPosition();
  const hours = Number(await AsyncStorage.getItem('visibleHours')) || 2;
  await api.checkIn({ drink: 'Bier', position, hours });
  await addSip('Bier');
  notice(t('🍺 Bier gemeldet. Deine Freunde wissen Bescheid.'));
}

export function QuickBeer() {
  const colors = useColors();
  const [left, setLeft] = useState(() => (asked ? 3 : 0));
  useEffect(() => {
    if (!left) return;
    const timer = setTimeout(() => {
      setLeft(left - 1);
      if (left > 1 || !asked) return;
      asked = false;
      tidy();
      send().catch(showError);
    }, 1000);
    return () => clearTimeout(timer);
  }, [left]);
  if (!left) return null;
  const stop = () => {
    asked = false;
    tidy();
    setLeft(0);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={stop}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ backgroundColor: colors.card, borderRadius: 24, padding: 22, gap: 12, width: '100%', maxWidth: 360 }}>
          <T big>{t('🍺 Bier wird in {n} s gemeldet', { n: left })}</T>
          <Button title={t('Abbrechen')} onPress={stop} />
        </View>
      </View>
    </Modal>
  );
}
