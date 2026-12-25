(function (root) {
  'use strict';

  // Web Push só com WebCrypto (Deno e Node), sem dependências:
  // conteúdo cifrado aes128gcm (RFC 8291 / RFC 8188) e identificação VAPID (RFC 8292).

  const text = value => new TextEncoder().encode(value);
  const concat = (...parts) => {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) { out.set(part, offset); offset += part.length; }
    return out;
  };
  const toBase64Url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromBase64Url = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));

  const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
  const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };

  async function hkdf(salt, secret, info, length) {
    const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
  }

  // `fixed` ({ keyPair, salt }) existe só para conferir com o exemplo da RFC nos testes.
  async function encrypt(message, { p256dh, auth }, fixed = {}) {
    const receiverPublic = fromBase64Url(p256dh);
    const receiverKey = await crypto.subtle.importKey('raw', receiverPublic, ECDH, false, []);
    const sender = fixed.keyPair || await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
    const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey));
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, sender.privateKey, 256));
    const secret = await hkdf(fromBase64Url(auth), shared, concat(text('WebPush: info\0'), receiverPublic, senderPublic), 32);
    const salt = fixed.salt || crypto.getRandomValues(new Uint8Array(16));
    const contentKey = await hkdf(salt, secret, text('Content-Encoding: aes128gcm\0'), 16);
    const nonce = await hkdf(salt, secret, text('Content-Encoding: nonce\0'), 12);
    const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
    const plain = concat(text(message), new Uint8Array([2])); // 2 = último (e único) registro
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));
    return concat(salt, new Uint8Array([0, 0, 16, 0, senderPublic.length]), senderPublic, cipher);
  }

  async function generateVapidKeys() {
    const pair = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
    return {
      publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
      privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey)
    };
  }

  async function vapidHeader(endpoint, { publicKey, privateJwk }, subject, now) {
    const encode = value => toBase64Url(text(JSON.stringify(value)));
    const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject };
    const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode(claims)}`;
    const key = await crypto.subtle.importKey('jwk', privateJwk, ECDSA, false, ['sign']);
    const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(unsigned)));
    return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${publicKey}`;
  }

  // Pedido pronto para o fetch.
  async function buildRequest(subscription, payload, vapid, { subject, now, ttl = 3600 }) {
    return {
      method: 'POST',
      headers: {
        Authorization: await vapidHeader(subscription.endpoint, vapid, subject, now),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttl),
        Urgency: 'normal'
      },
      body: await encrypt(JSON.stringify(payload), subscription)
    };
  }

  const api = { encrypt, generateVapidKeys, vapidHeader, buildRequest, toBase64Url, fromBase64Url };
  root.MonCardsWebPush = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
