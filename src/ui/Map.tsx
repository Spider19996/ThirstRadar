// SPDX-License-Identifier: GPL-3.0-or-later
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import type { Position } from '@/data/types';

export function Map({ html, onPick }: { html: string; onPick?: (p: Position) => void }) {
  // The base URL gives the tile server the referrer its usage policy asks for.
  return (
    <WebView
      source={{ html, baseUrl: 'https://localhost/' }}
      style={{ flex: 1 }}
      // Lets the map be dragged although the page around it scrolls.
      nestedScrollEnabled
      onMessage={(e: WebViewMessageEvent) => onPick?.(JSON.parse(e.nativeEvent.data))}
      // Nothing may leave the app: only the map page itself is allowed to load.
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(r) => r.url === 'https://localhost/' || r.url === 'about:blank'}
    />
  );
}
