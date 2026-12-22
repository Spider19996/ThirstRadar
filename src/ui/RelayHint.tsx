// SPDX-License-Identifier: GPL-3.0-or-later
// Says when relays do not answer: clearly to everybody when none is left, and quietly to the operator,
// who can swap them, when some are missing.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, refreshMs } from '@/data';
import { adminKey, applyRelays, lookForRelays, relaysChanged } from '@/data/relayChoice';
import { t } from '@/lib/i18n';
import { Chip, explain, useColors } from '.';

const RED = '#ef4444';
/** Short gaps are normal on the move: some relays may be missing for a while, all of them only briefly. */
const SOME = 2 * 60_000;
const ALL = 15_000;
/** Closed by hand: stays closed for these relays until the app is opened again. */
let closed = '';

export function RelayHint() {
  const colors = useColors();
  const [relays, setRelays] = useState(() => api.relays());
  const [operator] = useState(() => !!adminKey());
  useEffect(() => {
    const look = () => setRelays(api.relays());
    const timer = setInterval(look, refreshMs);
    const stop = api.onSynced(look);
    return () => { clearInterval(timer); stop(); };
  }, []);
  const none = relays.every((r) => r.downFor > ALL);
  // The list may have been changed for everybody, and only the spares can tell.
  useEffect(() => {
    if (none) lookForRelays(true).catch(console.warn);
  }, [none, relays]);
  const down = relays.filter((r) => r.downFor > (none ? ALL : SOME));
  const key = none ? 'none' : down.map((r) => r.name).join();
  if (!down.length || closed === key || (!none && !operator)) return null;
  const color = none ? RED : colors.dim;
  const title = none ? t('Kein Relay erreichbar') : t('Nicht erreichbar: {names}', { names: down.map((r) => r.name).join(', ') });
  const text = none ? t('Neues kommt gerade nicht an. Was du machst, wird gesendet, sobald wieder eins da ist.') : t('Die App läuft über die anderen Relays weiter.');
  const list = relays.map((r) => `${down.includes(r) ? '🔴' : '🟢'} ${r.name}`).join('\n');
  return (
    <View accessibilityRole={none ? 'alert' : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: none ? 2 : 1, borderColor: none ? RED : colors.card, backgroundColor: none ? `${RED}1f` : colors.card, paddingHorizontal: 14, paddingVertical: 10 }}>
      <Text style={{ fontSize: none ? 24 : 16 }}>📡</Text>
      <Pressable accessibilityRole="button" style={{ flex: 1, gap: 2 }} onPress={() => explain(t('Relays'), `${text}\n\n${list}`)}>
        <Text style={{ color, fontSize: none ? 16 : 13, fontWeight: '700' }}>{title}</Text>
        <Text style={{ color, fontSize: 13 }}>{text}</Text>
      </Pressable>
      {none && relaysChanged() && <Chip label={t('Neu laden')} onPress={applyRelays} />}
      {!none && (
        <Pressable accessibilityRole="button" accessibilityLabel={t('Verstanden')} hitSlop={12} onPress={() => { closed = key; setRelays(api.relays()); }}>
          <Text style={{ color, fontSize: 16 }}>✕</Text>
        </Pressable>
      )}
    </View>
  );
}
