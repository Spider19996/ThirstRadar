// SPDX-License-Identifier: GPL-3.0-or-later
// Rings friends through our forwarder (worker/push.js). Only their push addresses are sent, nothing
// about who or where: the content arrives encrypted over the relays when the app is opened.
export type PushKind = 'checkin' | 'response';

const url = process.env.EXPO_PUBLIC_PUSH_URL;

export async function sendPush(endpoints: string[], _kind: PushKind) {
  if (!url || !endpoints.length) return;
  await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoints }) });
}
