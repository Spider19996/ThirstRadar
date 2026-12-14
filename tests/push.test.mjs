// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker/push.js';

test('the forwarder signs for real push services and calls nothing else', async () => {
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const env = {
    VAPID_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)),
    VAPID_PUBLIC_KEY: 'public', VAPID_SUBJECT: 'https://example.org',
  };
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => void calls.push([url, init.headers]);
  try {
    const endpoints = ['https://web.push.apple.com/abc', 'https://fcm.googleapis.com/fcm/send/x', 'https://evil.example/x',
      'http://web.push.apple.com/abc', 'https://push.apple.com.evil.example/x'];
    const res = await worker.fetch(new Request('https://w.example', { method: 'POST', body: JSON.stringify({ endpoints }) }), env);
    assert.equal(res.status, 204);
    assert.deepEqual(calls.map((c) => c[0]).sort(), endpoints.slice(0, 2).sort());
    assert.ok(calls[0][1].TTL);
    const apple = calls.find((c) => c[0].includes('apple'));
    const [head, claims, signature] = apple[1].Authorization.match(/t=([^,]+),/)[1].split('.');
    const { aud, exp } = JSON.parse(Buffer.from(claims, 'base64url'));
    assert.equal(aud, 'https://web.push.apple.com');
    assert.ok(exp - Date.now() / 1000 <= 24 * 3600, 'Apple rejects longer tokens');
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey,
      Buffer.from(signature, 'base64url'), new TextEncoder().encode(`${head}.${claims}`)));
  } finally {
    globalThis.fetch = real;
  }
});
