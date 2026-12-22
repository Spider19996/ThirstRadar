// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker/push.js';
import { encryptPush } from '../src/data/push.ts';

test('the forwarder signs for real push services and calls nothing else', async () => {
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const env = {
    VAPID_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)),
    VAPID_PUBLIC_KEY: 'public', VAPID_SUBJECT: 'https://example.org',
  };
  const calls = [];
  const real = globalThis.fetch;
  let answer = 201;
  globalThis.fetch = async (url, init) => (calls.push([url, init.headers]), new Response(null, { status: answer }));
  try {
    const endpoints = ['https://web.push.apple.com/abc', 'https://fcm.googleapis.com/fcm/send/x', 'https://evil.example/x',
      'https://jmt17.google.com/fcm/send/y', 'http://web.push.apple.com/abc', 'https://push.apple.com.evil.example/x'];
    const res = await worker.fetch(new Request('https://w.example', { method: 'POST', body: JSON.stringify({ endpoints }) }), env);
    assert.deepEqual(await res.json(), { failed: ['evil.example', 'web.push.apple.com', 'push.apple.com.evil.example'] }, 'what is not called is named');
    assert.deepEqual(calls.map((c) => c[0]).sort(), [...endpoints.slice(0, 2), endpoints[3]].sort());
    assert.ok(calls[0][1].TTL);
    const apple = calls.find((c) => c[0].includes('apple'));
    const [head, claims, signature] = apple[1].Authorization.match(/t=([^,]+),/)[1].split('.');
    const { aud, exp } = JSON.parse(Buffer.from(claims, 'base64url'));
    assert.equal(aud, 'https://web.push.apple.com');
    assert.ok(exp - Date.now() / 1000 <= 24 * 3600, 'Apple rejects longer tokens');
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey,
      Buffer.from(signature, 'base64url'), new TextEncoder().encode(`${head}.${claims}`)));

    // A refusal comes back as its status, so the developer test can say why nothing arrived.
    answer = 403;
    const refused = await worker.fetch(new Request('https://w.example', { method: 'POST', body: JSON.stringify({ endpoints: endpoints.slice(0, 1) }) }), env);
    assert.deepEqual(await refused.json(), { failed: [403] });
  } finally {
    globalThis.fetch = real;
  }
});

/** What a browser does with a push (RFC 8291). */
async function decrypt(data, keys, auth) {
  const salt = data.slice(0, 16);
  const theirs = data.slice(21, 21 + data[20]);
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, curve, false, []) }, keys.privateKey, 256);
  const hkdf = async (s, secret, info, length) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info },
      await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), length * 8));
  const ikm = await hkdf(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), ours, theirs]), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const iv = await hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  return Buffer.from(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data.slice(21 + data[20])));
}

test('the text of a push can only be read with the keys of the receiving browser', async () => {
  const keys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const p256dh = Buffer.from(await crypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  const data = await encryptPush('Robin, Zum Anker', p256dh, Buffer.from(auth).toString('base64url'));
  const plain = await decrypt(data, keys, auth);
  assert.equal(plain.at(-1), 2);
  assert.equal(plain.subarray(0, -1).toString(), 'Robin, Zum Anker');
});

test('a reminder is held until it is due, can be withdrawn, and does nothing without a store', async () => {
  const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const memory = new Map();
  const store = {
    put: async (k, v) => void memory.set(k, v),
    get: async (k) => memory.get(k) ?? null,
    delete: async (k) => void memory.delete(k),
    list: async ({ prefix }) => ({ keys: [...memory.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
  const env = { VAPID_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)), VAPID_PUBLIC_KEY: 'p', VAPID_SUBJECT: 'https://example.org', REMINDERS: store };
  // The user count lives in the same store and is written in the first minutes of every hour.
  const held = () => [...memory.keys()].filter((k) => k.startsWith('i:')).length;
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => void calls.push(url);
  const post = (data, e = env) => worker.fetch(new Request('https://w.example', { method: 'POST', body: JSON.stringify(data) }), e);
  const endpoint = 'https://fcm.googleapis.com/fcm/send/me';
  const text = Buffer.from('sealed').toString('base64');
  try {
    const soon = Math.floor(Date.now() / 1000) + 3600;
    await post({ endpoints: [endpoint], bodies: [text], at: soon, ids: ['plan|me'] });
    assert.deepEqual(calls, [], 'nothing is sent yet');
    assert.equal(held(), 1);
    await worker.scheduled({}, env);
    assert.deepEqual(calls, [], 'not due');

    // Due: held ones go out once.
    memory.set('i:plan|me', JSON.stringify({ endpoint, text, at: Math.floor(Date.now() / 1000) - 1 }));
    await worker.scheduled({}, env);
    assert.deepEqual(calls, [endpoint]);
    assert.equal(held(), 0);

    // Withdrawn.
    await post({ endpoints: [endpoint], bodies: [text], at: soon, ids: ['plan|me'] });
    await post({ cancel: ['plan|me'] });
    assert.equal(held(), 0);

    // Without a store nothing breaks, and an address that is no push service is not kept.
    assert.equal((await post({ endpoints: [endpoint], bodies: [text], at: soon, ids: ['x'] }, { ...env, REMINDERS: undefined })).status, 204);
    await post({ endpoints: ['https://evil.example/x'], bodies: [text], at: soon, ids: ['evil'] });
    assert.equal(held(), 0);
  } finally {
    globalThis.fetch = real;
  }
});

test('the forwarder counts active users by an anonymous hash, once each, for 30 days', async () => {
  const store = new Map();
  const kv = {
    get: async (k) => store.get(k)?.v ?? null,
    put: async (k, v, o) => void store.set(k, { v, o }),
    delete: async (k) => void store.delete(k),
    list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
  const ask = async (active) => (await worker.fetch(new Request('https://w.example', { method: 'POST', body: JSON.stringify({ active }) }), { REMINDERS: kv })).json();
  assert.deepEqual(await ask('0123456789abcdef0123456789abcdef'), { active: 1 });
  await ask('0123456789abcdef0123456789abcdef');
  await ask('ffffffffffffffffffffffffffffffff');
  await ask('not a hash');
  await worker.scheduled({}, { REMINDERS: kv });
  await kv.put('count:active', String((await kv.list({ prefix: 'a:' })).keys.length));
  assert.deepEqual(await ask(null), { active: 2 });
  assert.equal(store.get('a:ffffffffffffffffffffffffffffffff').o.expirationTtl, 30 * 86_400);
});
