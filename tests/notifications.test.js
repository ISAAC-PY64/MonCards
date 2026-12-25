'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

for (const file of ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'ranking', 'notifications', 'web-push', 'game-actions', 'game-server', 'memory-store']) {
  require(path.join(__dirname, '..', 'shared', `${file}.js`));
}
const Rules = globalThis.MonCardsNotifications;
const WebPush = globalThis.MonCardsWebPush;
// Roma está em UTC+1 em dezembro.
const at = hour => Date.parse(`2026-12-22T${String(hour).padStart(2, '0')}:05:00+01:00`);
const player = (extra = {}) => ({
  timeZone: 'Europe/Rome', settings: {}, studying: false, pending: [],
  streak: { count: 4, lastDate: '2026-12-21' }, daily: { date: '2026-12-21', generalMinutes: 60, languageXp: 3 }, ...extra
});
const kind = (who, hour) => Rules.dueReminder(who, at(hour))?.kind ?? null;

test('lembrete de estudo: no horário escolhido e só para quem ainda não estudou', () => {
  assert.equal(kind(player(), 17), null);
  assert.equal(kind(player(), 18), 'study');
  assert.equal(kind(player({ settings: { notifications: { hour: 9 } } }), 9), 'study');
  assert.equal(kind(player({ settings: { notifications: { hour: 9 } } }), 11), null);
  assert.equal(kind(player({ settings: { notifications: { study: false } } }), 18), null);
  assert.equal(kind(player({ daily: { date: '2026-12-22', generalMinutes: 10 } }), 18), null);
  assert.equal(kind(player({ daily: { date: '2026-12-22', generalMinutes: 0, languageXp: 2 } }), 18), null);
  assert.equal(kind(player({ studying: true }), 18), null);
});

test('sequência: avisa à noite só quando ela realmente acaba hoje', () => {
  assert.equal(kind(player(), 20), 'streak');
  const partial = Rules.dueReminder(player({ daily: { date: '2026-12-22', generalMinutes: 15 } }), at(21));
  assert.match(partial.title, /4 dias acaba hoje/);
  assert.match(partial.body, /5 min/);
  assert.equal(kind(player({ streak: { count: 5, lastDate: '2026-12-22' }, daily: { date: '2026-12-22', generalMinutes: 30 } }), 20), null);
  assert.equal(kind(player({ streak: { count: 5, lastDate: '2026-12-19' } }), 20), null);
  assert.equal(kind(player({ settings: { notifications: { streak: false } } }), 21), null);
});

test('nada sai das 22 h às 8 h; desafios da noite são avisados de manhã', () => {
  const waiting = player({ pending: [new Date(at(2)).toISOString()], settings: { notifications: { hour: 8 } } });
  for (const hour of [22, 23]) assert.equal(kind(waiting, hour), null);
  for (const hour of [0, 3, 7]) assert.equal(kind(waiting, hour), null);
  assert.equal(kind(waiting, 8), 'battle-night');
  assert.equal(kind(player({ pending: [new Date(at(8)).toISOString()] }), 9), null);
  const event = { kind: 'incoming', challenge: { id: 'x', challenger_name: 'Ana', opponent_name: 'Bia', bet: 10 } };
  assert.equal(Rules.battleNotice(event, player(), at(23)), null);
  assert.match(Rules.battleNotice(event, player(), at(15)).body, /Ana desafiou você \(aposta de 10 moedas\)/);
  assert.equal(Rules.battleNotice(event, player({ settings: { notifications: { battle: false } } }), at(15)), null);
});

test('preferências: padrão para contas antigas e validação do que o jogador manda', () => {
  assert.deepEqual(Rules.settingsOf(undefined), { study: true, hour: 18, streak: true, battle: true });
  assert.equal(Rules.settingsOf({ notifications: { hour: 3 } }).hour, 18);
  const { applyAction } = globalThis.MonCardsGame;
  const ctx = { now: at(10), today: '2026-12-22', yesterday: '2026-12-21' };
  const state = { settings: { duplicatePolicy: 'keep' }, daily: { date: '2026-12-22' } };
  const next = applyAction(state, 'settings.notifications', { hour: 9, battle: false }, ctx).state.settings;
  assert.deepEqual(next, { duplicatePolicy: 'keep', notifications: { study: true, hour: 9, streak: true, battle: false } });
  assert.throws(() => applyAction(state, 'settings.notifications', { hour: 23 }, ctx), /Horário inválido/);
  assert.throws(() => applyAction(state, 'settings.notifications', { study: 'sim' }, ctx), /Preferência inválida/);
});

test('só aceita endereços de serviços de notificação conhecidos', () => {
  const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
  const valid = endpoint => Rules.validSubscription({ endpoint, ...keys });
  for (const url of ['https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://db5p.notify.windows.com/w/?token=x']) assert.ok(valid(url), url);
  for (const url of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://fcm.googleapis.com.exemplo.com/x', 'https://exemplo.com/fcm.googleapis.com', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'nada', null]) assert.ok(!valid(url), String(url));
  assert.ok(!Rules.validSubscription({ endpoint: 'https://fcm.googleapis.com/x', p256dh: 'curta', auth: keys.auth }));
});

test('a criptografia bate com o exemplo da RFC 8291', async () => {
  const publicKey = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
  const raw = WebPush.fromBase64Url(publicKey);
  const jwk = { kty: 'EC', crv: 'P-256', x: WebPush.toBase64Url(raw.slice(1, 33)), y: WebPush.toBase64Url(raw.slice(33)) };
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' };
  const keyPair = {
    publicKey: await crypto.subtle.importKey('jwk', jwk, algorithm, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, algorithm, true, ['deriveBits'])
  };
  const body = await WebPush.encrypt('When I grow up, I want to be a watermelon', {
    p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg'
  }, { keyPair, salt: WebPush.fromBase64Url('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(WebPush.toBase64Url(body), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('o pedido leva uma assinatura VAPID válida para o serviço de destino', async () => {
  const keys = await WebPush.generateVapidKeys();
  const now = at(10);
  const header = await WebPush.vapidHeader('https://web.push.apple.com/abc', keys, 'https://exemplo.com', now);
  const [, token, key] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(key, keys.publicKey);
  const [head, claims, signature] = token.split('.');
  const payload = JSON.parse(Buffer.from(claims, 'base64url'));
  assert.equal(payload.aud, 'https://web.push.apple.com');
  assert.ok(payload.exp * 1000 > now && payload.exp * 1000 <= now + 86400000);
  const publicKey = await crypto.subtle.importKey('raw', WebPush.fromBase64Url(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, WebPush.fromBase64Url(signature), Buffer.from(`${head}.${claims}`)));
});

test('idioma: a ação guarda a escolha e as notificações saem nesse idioma', () => {
  const { applyAction } = globalThis.MonCardsGame;
  const ctx = { now: at(10), today: '2026-12-22', yesterday: '2026-12-21' };
  const state = { settings: { duplicatePolicy: 'keep' }, daily: { date: '2026-12-22' } };
  const settings = applyAction(state, 'settings.language', { language: 'en' }, ctx).state.settings;
  assert.deepEqual(settings, { duplicatePolicy: 'keep', language: 'en' });
  assert.throws(() => applyAction(state, 'settings.language', { language: 'fr' }, ctx), /Idioma inválido/);
  assert.equal(applyAction({ ...state, settings }, 'settings.notifications', { hour: 9 }, ctx).state.settings.language, 'en');
  assert.equal(Rules.dueReminder(player({ settings }), at(18)).title, 'Time to study');
  assert.match(Rules.dueReminder(player({ settings }), at(20)).title, /4-day streak/);
  const event = { kind: 'incoming', challenge: { id: 'x', challenger_name: 'Ana', opponent_name: 'Bia', bet: 10 } };
  assert.equal(Rules.battleNotice(event, player({ settings }), at(15)).body, 'Ana challenged you (10-coin bet).');
});

test('convite de amizade: aviso próprio, respeitando a noite e a preferência', () => {
  const event = { kind: 'friend-request', friend: { id: 'x', name: 'Ana' } };
  const notice = Rules.battleNotice(event, player(), at(15));
  assert.deepEqual([notice.kind, notice.section, notice.limit, notice.tag], ['friend', 'amigos', 3, 'friend-x']);
  assert.match(notice.body, /Ana quer ser seu amigo/);
  assert.equal(Rules.battleNotice({ ...event, kind: 'friend-accepted' }, player({ settings: { language: 'en' } }), at(15)).body, 'You and Ana are now friends.');
  assert.equal(Rules.battleNotice(event, player(), at(23)), null);
  assert.equal(Rules.battleNotice(event, player({ settings: { notifications: { battle: false } } }), at(15)), null);
});
