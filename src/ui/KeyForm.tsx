// SPDX-License-Identifier: GPL-3.0-or-later
// A real HTML form: password managers only fill those in.
import { useState, type CSSProperties, type FormEvent } from 'react';

import { t } from '@/lib/i18n';
import { showError, useColors } from '.';

/** Asks for the secret key. */
export function KeyForm({ onKey }: { onKey: (key: string) => Promise<unknown> }) {
  const c = useColors();
  const [typed, setTyped] = useState('');
  const field: CSSProperties = { font: 'inherit', fontSize: 16, padding: 12, borderRadius: 12, border: `1px solid ${c.card}`, background: c.card, color: c.text };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await onKey(typed);
    } catch (error) {
      showError(error);
    }
  };
  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: 'system-ui, sans-serif' }}>
      {/* Out of sight, but managers file the key under a name. */}
      <input name="username" autoComplete="username" tabIndex={-1} aria-hidden="true" style={{ display: 'none' }} />
      <input
        name="password"
        type="password"
        autoComplete="current-password"
        aria-label={t('Sicherungsschlüssel (nsec1…)')}
        placeholder={t('Sicherungsschlüssel (nsec1…)')}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        style={field}
      />
      <button type="submit" style={{ ...field, border: `1px solid ${c.accent}`, background: 'transparent', borderRadius: 24, fontWeight: 600, cursor: 'pointer' }}>
        {t('Wiederherstellen')}
      </button>
    </form>
  );
}
