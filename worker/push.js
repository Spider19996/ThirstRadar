// SPDX-License-Identifier: GPL-3.0-or-later
// Cloudflare Worker: rings friends' phones. It holds the Web Push key and nothing else. What a push
// says arrives already encrypted for the receiving browser, so it learns neither who nor where.

// Only real push services may be called, or this would forward requests to anywhere.
const HOSTS = /^(fcm\.googleapis\.com|jmt\d+\.google\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST' };

const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encode = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)));

/** VAPID: proves to the push service that the sender owns the key the phone subscribed with. */
async function authorization(endpoint, env) {
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({
    aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT,
  })}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${base64url(signature)}, k=${env.VAPID_PUBLIC_KEY}`;
}

/** Base64 from the app; push services take 4096 bytes at most. */
const payload = (text) => {
  if (typeof text !== 'string' || text.length > 5464) return null;
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
};

const allowed = (endpoint) => {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && HOSTS.test(url.hostname);
  } catch {
    return false;
  }
};

/** The server of an address that is not called, so that a push service moving house does not go unnoticed. */
const serverOf = (endpoint) => {
  try {
    return new URL(endpoint).hostname;
  } catch {
    return 'no address';
  }
};

/** One push, to a real push service only. */
async function deliver(endpoint, data, env) {
  const headers = { TTL: '3600', Urgency: 'high', Authorization: await authorization(endpoint, env) };
  return fetch(endpoint, data ? { method: 'POST', headers: { ...headers, 'Content-Encoding': 'aes128gcm' }, body: data } : { method: 'POST', headers });
}

const DAY = 86_400;
// Active users: each app says once a day that it is in use, as a hash nobody can turn back into an account.
// Kept 30 days; the number is counted once an hour and is all that anybody gets back.
const ACTIVE = /^[0-9a-f]{32}$/;
const ACTIVE_DAYS = 30;

async function countActive(env) {
  let n = 0;
  let cursor;
  do {
    const page = await env.REMINDERS.list({ prefix: 'a:', cursor });
    n += page.keys.length;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  await env.REMINDERS.put('count:active', String(n));
  return n;
}

const idOf = (id) => (typeof id === 'string' && id.length <= 200 ? `i:${id}` : null);

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (request.method !== 'POST') return new Response('POST only', { status: 405, headers: CORS });
    const body = await request.json().catch(() => null);
    const done = () => new Response(null, { status: 204, headers: CORS });
    const ids = Array.isArray(body?.ids) ? body.ids.slice(0, 40).map(idOf) : [];

    // "I am in use", and how many are.
    if (body && 'active' in body) {
      if (!env.REMINDERS) return Response.json({ active: null }, { headers: CORS });
      if (typeof body.active === 'string' && ACTIVE.test(body.active)) await env.REMINDERS.put(`a:${body.active}`, '1', { expirationTtl: ACTIVE_DAYS * DAY });
      const kept = Number(await env.REMINDERS.get('count:active'));
      return Response.json({ active: kept || (await countActive(env)) }, { headers: CORS });
    }

    // A reminder that is not needed any more.
    if (Array.isArray(body?.cancel)) {
      if (env.REMINDERS) await Promise.allSettled(body.cancel.slice(0, 40).map(idOf).filter(Boolean).map((key) => env.REMINDERS.delete(key)));
      return done();
    }

    const endpoints = Array.isArray(body?.endpoints) ? body.endpoints : [];
    const pushes = endpoints.map((endpoint, i) => [endpoint, payload(body.bodies?.[i]), body.bodies?.[i], ids[i]]).filter(([endpoint]) => allowed(endpoint)).slice(0, 40);

    // Held until `at` (seconds). The text is encrypted for the receiving browser, so what is kept here reads as noise.
    const at = Number(body?.at);
    if (at) {
      const now = Date.now() / 1000;
      if (env.REMINDERS && at > now && at < now + 400 * DAY)
        await Promise.allSettled(pushes.filter(([, data, , key]) => data && key).map(([endpoint, , text, key]) => env.REMINDERS.put(key, JSON.stringify({ endpoint, text, at }), { expiration: Math.ceil(at) + 7 * DAY })));
      return done();
    }

    const sent = await Promise.allSettled(pushes.map(([endpoint, data]) => deliver(endpoint, data, env)));
    // What a push service refused (its status code) or which server is not known; nothing about who was rung.
    const failed = [
      ...sent.filter((s) => s.status !== 'fulfilled' || !s.value.ok).map((s) => s.value?.status ?? 0),
      ...endpoints.slice(0, 40).filter((endpoint) => !allowed(endpoint)).map(serverOf),
    ];
    if (!failed.length) return done();
    console.warn('push refused', failed.join(' '));
    return Response.json({ failed }, { headers: CORS });
  },

  /** Every few minutes: sends what has come due. */
  async scheduled(_event, env) {
    if (!env.REMINDERS) return;
    if (new Date().getUTCMinutes() < 5) await countActive(env).catch(() => {});
    let cursor;
    do {
      const page = await env.REMINDERS.list({ prefix: 'i:', cursor });
      for (const { name } of page.keys) {
        const held = JSON.parse((await env.REMINDERS.get(name)) ?? 'null');
        if (!held || held.at > Date.now() / 1000) continue;
        await env.REMINDERS.delete(name);
        if (allowed(held.endpoint)) await deliver(held.endpoint, payload(held.text), env).catch(() => {});
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  },
};
