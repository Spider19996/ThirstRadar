// SPDX-License-Identifier: GPL-3.0-or-later
// Prints a new Web Push key pair. The private one is a secret: never commit it.
const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
console.log(`VAPID_PUBLIC_KEY (public):\n${Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url')}\n`);
console.log(`VAPID_PRIVATE_JWK (secret):\n${JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey))}`);
