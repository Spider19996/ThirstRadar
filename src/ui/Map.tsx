// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useEffect, useRef } from 'react';

import type { Position } from '@/data/types';

export function Map({ html, onPick }: { html: string; onPick?: (p: Position) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!onPick) return;
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow) onPick(JSON.parse(e.data));
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onPick]);
  return <iframe ref={frame} title={t('Karte')} srcDoc={html} sandbox="allow-scripts allow-same-origin" style={{ flex: 1, border: 0 }} />;
}
