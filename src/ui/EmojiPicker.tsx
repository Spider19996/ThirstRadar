// SPDX-License-Identifier: GPL-3.0-or-later
// Every emoji in tabs, as on a keyboard, without opening one.
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { EMOJI_GROUPS } from '@/lib/emojis';
import { t } from '@/lib/i18n';
import { showError, useColors } from '.';

/** `first` fills the tab in front, the favourites or suggestions. */
export function EmojiPicker({ first, selected, onPick }: { first: readonly string[]; selected: (emoji: string) => boolean; onPick: (emoji: string) => unknown }) {
  const colors = useColors();
  const [tab, setTab] = useState(0);
  const emojis = tab ? EMOJI_GROUPS[tab - 1].emojis.split(' ') : first;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row' }}>
        {[{ icon: '⭐', name: 'Favoriten' }, ...EMOJI_GROUPS].map((group, i) => (
          <Pressable
            key={group.icon}
            accessibilityRole="tab"
            accessibilityLabel={t(group.name)}
            accessibilityState={{ selected: tab === i }}
            onPress={() => setTab(i)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 4, borderBottomWidth: 2, borderBottomColor: tab === i ? colors.accent : 'transparent' }}>
            <Text style={{ fontSize: 17 }}>{group.icon}</Text>
          </Pressable>
        ))}
      </View>
      {/* A tab of its own scroll position: every tab starts at the top. */}
      <ScrollView key={tab} nestedScrollEnabled style={{ height: 200 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {emojis.map((emoji) => (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityState={{ selected: selected(emoji) }}
            onPress={() => Promise.resolve(onPick(emoji)).catch(showError)}
            style={{ width: '12.5%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: selected(emoji) ? colors.accent : 'transparent' }}>
            <Text style={{ fontSize: 24 }}>{emoji}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
