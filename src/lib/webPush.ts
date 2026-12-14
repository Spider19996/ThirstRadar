// SPDX-License-Identifier: GPL-3.0-or-later
// Push for the web app, also on iPhones once it is on the home screen (iOS 16.4 or later).
const vapid = process.env.EXPO_PUBLIC_VAPID_KEY;
const base = process.env.EXPO_BASE_URL ?? '';

export const webPushPossible = () => !!vapid && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const webPushAllowed = () => webPushPossible() && Notification.permission === 'granted';

const bytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** The address friends ring, once permission is given. */
export async function subscribe(): Promise<string> {
  await navigator.serviceWorker.register(`${base}/sw.js`);
  const worker = await navigator.serviceWorker.ready;
  const subscription =
    (await worker.pushManager.getSubscription()) ??
    (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(vapid!) }));
  const { keys } = subscription.toJSON();
  // The keys let friends encrypt what the notification says.
  return keys?.p256dh && keys.auth ? `${subscription.endpoint}#${keys.p256dh}.${keys.auth}` : subscription.endpoint;
}
