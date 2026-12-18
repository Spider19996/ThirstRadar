// SPDX-License-Identifier: GPL-3.0-or-later
// How many people used the app in the last 30 days, all of them, not only friends. Once a day the app
// tells the push forwarder (worker/push.js) that it is in use: as a hash of the account that cannot be
// turned back into it. The forwarder keeps it 30 days and only ever answers with the number.
import { useEffect, useState } from 'react';

const url = process.env.EXPO_PUBLIC_PUSH_URL;
const KEY = 'activeSaid';

async function hashOf(id: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`durstradar-active|${id}`)));
  return Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Says once a day that this account is in use and resolves to the number of active users, or null. */
export async function activeUsers(account: string): Promise<number | null> {
  if (!url) return null;
  const today = new Date().toISOString().slice(0, 10);
  const said = localStorage.getItem(KEY) === `${account}|${today}`;
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: said ? null : await hashOf(account) }) });
  const n = (await res.json())?.active;
  if (!said) localStorage.setItem(KEY, `${account}|${today}`);
  return typeof n === 'number' ? n : null;
}

/** The number, once known; nothing while offline or without a forwarder. */
export function useActiveUsers(account?: string) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!account) return;
    let stale = false;
    activeUsers(account).then((v) => !stale && setN(v), () => {});
    return () => void (stale = true);
  }, [account]);
  return n;
}
