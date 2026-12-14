// SPDX-License-Identifier: GPL-3.0-or-later
// Real HTML forms: password managers only notice those.
import { useState, type CSSProperties, type FormEvent } from 'react';

import { offerToSave } from '@/lib/passwords';
import { t } from '@/lib/i18n';
import { showError, useColors } from '.';

/** With `value` the form saves that key, without it the form asks for one. */
export function KeyForm({ name, value, onKey }: { name?: string; value?: string; onKey?: (key: string) => Promise<unknown> }) {
  const c = useColors();
  const [typed, setTyped] = useState('');
  const save = value !== undefined;
  const field: CSSProperties = { font: 'inherit', fontSize: 16, padding: 12, borderRadius: 12, border: `1px solid ${c.card}`, background: c.card, color: c.text };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (save) await offerToSave(name!, value);
      else await onKey!(typed);
    } catch (error) {
      showError(error);
    }
  };
  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: 'system-ui, sans-serif' }}>
      <input name="username" autoComplete="username" aria-label={t('Dein Name')} placeholder={t('Dein Name')} defaultValue={name} readOnly={save} style={field} />
      <input
        name="password"
        type="password"
        autoComplete={save ? 'new-password' : 'current-password'}
        aria-label={t('Sicherungsschlüssel (nsec1…)')}
        placeholder={t('Sicherungsschlüssel (nsec1…)')}
        value={save ? value : typed}
        readOnly={save}
        onChange={(e) => setTyped(e.target.value)}
        style={field}
      />
      <button type="submit" style={{ ...field, border: `1px solid ${c.accent}`, background: 'transparent', borderRadius: 24, fontWeight: 600, cursor: 'pointer' }}>
        {save ? t('In Passwortmanager speichern') : t('Wiederherstellen')}
      </button>
    </form>
  );
}
