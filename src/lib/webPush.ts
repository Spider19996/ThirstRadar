// SPDX-License-Identifier: GPL-3.0-or-later
// Push for the web app, also on iPhones once it is on the home screen (iOS 16.4 or later).
import { currentLang } from '@/lib/i18n';
import { canForward, sendPush, type PushNote } from '@/data/push';

const vapid = process.env.EXPO_PUBLIC_VAPID_KEY;
const base = process.env.EXPO_BASE_URL ?? '';

export const webPushPossible = () => !!vapid && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const webPushAllowed = () => webPushPossible() && Notification.permission === 'granted';

const allowed = new Set<() => void>();
/** Calls back once notifications have been allowed in the app; returns how to stop. */
export const onPushAllowed = (l: () => void) => {
  allowed.add(l);
  return () => void allowed.delete(l);
};
export const tellPushAllowed = () => allowed.forEach((l) => l());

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

/** Leaves the names for the service worker, which builds the notification text and cannot read the app's storage. */
export async function shareNotifyNames(friends: { id: string; name: string; ownName?: string }[], mode: 'nickname' | 'username') {
  if (typeof caches === 'undefined' || !webPushPossible()) return;
  // Every friend, as the app shows them: a name it filtered out must not come back through a notification.
  const names = Object.fromEntries(friends.map((f) => [f.id, f.name]));
  const own = Object.fromEntries(friends.map((f) => [f.id, f.ownName ?? f.name]));
  await (await caches.open('notify')).put('names.json', new Response(JSON.stringify({ mode, names, own })));
}

/**
 * Rings this device itself after 5 s. Directly, the app hands the note to its service worker, which
 * needs no server; `viaServer` sends it the way a friend's push arrives. False without permission.
 */
export async function ringMyself(note: PushNote, viaServer = false) {
  if (!('serviceWorker' in navigator && 'Notification' in window) || (await Notification.requestPermission()) !== 'granted') return false;
  // The service worker does the waiting, as a phone pauses an app that is left.
  const later = { ...note, delay: 5 };
  if (viaServer) {
    if (!canForward || !webPushPossible()) return false;
    const failed = await sendPush([await subscribe()], later);
    if (failed?.length) throw new Error(`Push: ${failed.join(', ')}`);
  } else {
    await navigator.serviceWorker.register(`${base}/sw.js`);
    (await navigator.serviceWorker.ready).active?.postMessage({ note: later });
  }
  return true;
}

/** Also without notifications: the service worker keeps the app's files for the next start. */
export function keepAppFiles() {
  if ('serviceWorker' in navigator && !__DEV__) navigator.serviceWorker.register(`${base}/sw.js`).catch(console.warn);
}

/** Fetches a newer service worker if one is published; it takes over at once. */
export async function updateWorker() {
  if (!('serviceWorker' in navigator) || __DEV__) return;
  await (await navigator.serviceWorker.getRegistration(`${base}/`))?.update();
}

/** Has the worker keep the published version, all its files included, so that it starts even with a poor network. */
export async function keepVersion() {
  if (!('serviceWorker' in navigator) || __DEV__) return;
  const worker = (await navigator.serviceWorker.ready).active;
  const { port1, port2 } = new MessageChannel();
  await new Promise<void>((done, fail) => {
    const timer = setTimeout(() => fail(new Error('The worker does not answer')), 60_000);
    port1.onmessage = (e) => {
      clearTimeout(timer);
      port1.close();
      if (e.data) done();
      else fail(new Error('The version could not be kept'));
    };
    worker?.postMessage({ keep: currentLang() }, [port2]);
  });
}
