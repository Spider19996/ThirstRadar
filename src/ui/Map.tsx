// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useEffect, useRef } from 'react';

import type { Position } from '@/data/types';

export function Map({ html, onPick }: { html: string; onPick?: (p: Position) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const message = JSON.parse(e.data);
      // The map asks the app to remember its view. It keeps the origin so OpenStreetMap gets a referer (required by its tile policy).
      if (typeof message.layer === 'string') {
        try { localStorage.setItem('mapLayer', message.layer); } catch {}
      } else if (Array.isArray(message.hidden)) {
        try { localStorage.setItem('mapHidden', JSON.stringify(message.hidden)); } catch {}
      } else onPick?.(message);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onPick]);
  return <iframe ref={frame} title={t('Karte')} srcDoc={html} sandbox="allow-scripts allow-same-origin" style={{ flex: 1, border: 0 }} />;
}
