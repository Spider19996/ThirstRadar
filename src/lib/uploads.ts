// SPDX-License-Identifier: GPL-3.0-or-later
// Pictures on their way: posting never waits for the servers. Each one is kept on the device until it is
// out, so that neither a dead connection nor closing the app loses it; it is tried again by itself.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { api } from '@/data';
import { keepPicture, upload } from './blossom';

export type Upload = { id: string; owner: string; caption: string; w: number; h: number; at: number; failed?: boolean };

const KEY = 'uploads';
const CACHE = 'outbox';
const RETRY_MS = 60_000;

let jobs: Upload[] = [];
let owner = '';
let running = false;
const listeners = new Set<() => void>();
/** The bytes while the app is open; also the only copy where the browser has no cache storage. */
const memory = new Map<string, Uint8Array>();
let failure: () => void = () => {};

const loaded = AsyncStorage.getItem(KEY).then((v) => {
  jobs = JSON.parse(v || '[]');
  listeners.forEach((l) => l());
});

async function change(next: (list: Upload[]) => Upload[]) {
  await loaded;
  jobs = next(jobs);
  listeners.forEach((l) => l());
  await AsyncStorage.setItem(KEY, JSON.stringify(jobs));
}

const store = async () => (typeof caches === 'undefined' ? undefined : caches.open(CACHE).catch(() => undefined));
const path = (id: string) => `/upload/${id}`;

export async function uploadBytes(id: string) {
  const held = memory.get(id);
  if (held) return held;
  const kept = await (await store())?.match(path(id));
  return kept && new Uint8Array(await kept.arrayBuffer());
}

export async function discardUpload(id: string) {
  await change((list) => list.filter((j) => j.id !== id));
  memory.delete(id);
  await (await store())?.delete(path(id));
}

async function send(job: Upload) {
  const bytes = await uploadBytes(job.id);
  // The browser cleared its storage: nothing left to send.
  if (!bytes) return discardUpload(job.id);
  const picture = await upload(bytes, job);
  await keepPicture(picture, bytes);
  // Another account meanwhile, or thrown away: it must not be posted now.
  if (owner !== job.owner || !jobs.some((j) => j.id === job.id)) return;
  await api.post(picture, job.caption);
  await discardUpload(job.id);
}

/** Sends what is waiting for this account, one after the other. */
export async function sendUploads() {
  if (running) return;
  running = true;
  try {
    await loaded;
    const tried = new Set<string>();
    for (;;) {
      const job = jobs.find((j) => j.owner === owner && !tried.has(j.id));
      if (!job) return;
      tried.add(job.id);
      await send(job).catch(async (error) => {
        console.warn(error);
        // Said once; the card in the feed keeps showing it.
        if (!job.failed) failure();
        await change((list) => list.map((j) => (j.id === job.id ? { ...j, failed: true } : j)));
      });
    }
  } finally {
    running = false;
  }
}

/** Takes a picture over and returns at once. */
export async function queueUpload(who: string, bytes: Uint8Array, size: { w: number; h: number }, caption: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  memory.set(id, bytes);
  await (await store())?.put(path(id), new Response(new Blob([bytes as BlobPart], { type: 'image/jpeg' }))).catch(() => {});
  await change((list) => [...list, { id, owner: who, caption, w: size.w, h: size.h, at: Date.now() }]);
  void sendUploads();
}

export async function retryUpload(id: string) {
  await change((list) => list.map((j) => (j.id === id ? { ...j, failed: false } : j)));
  await sendUploads();
}

/** Keeps trying while the app is open: at the start, when the connection returns and every minute. */
export function useUploader(who: string, onFailure: () => void) {
  useEffect(() => {
    owner = who;
    failure = onFailure;
    const go = () => void sendUploads().catch(console.warn);
    go();
    const timer = setInterval(go, RETRY_MS);
    window.addEventListener('online', go);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', go);
    };
  }, [who, onFailure]);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useUploads = () => useSyncExternalStore(subscribe, () => jobs, () => jobs);
