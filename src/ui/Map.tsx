// SPDX-License-Identifier: GPL-3.0-or-later
import { WebView } from 'react-native-webview';

export function Map({ html }: { html: string }) {
  // The base URL gives the tile server the referrer its usage policy asks for.
  return (
    <WebView
      source={{ html, baseUrl: 'https://localhost/' }}
      style={{ flex: 1 }}
      // Nothing may leave the app: only the map page itself is allowed to load.
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(r) => r.url === 'https://localhost/' || r.url === 'about:blank'}
    />
  );
}
