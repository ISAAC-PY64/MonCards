'use strict';

// Conexão ruim: a resposta de um pedido pode se perder depois de o servidor já ter feito tudo. O site repete o
// pedido com o mesmo número (requestId), e nada pode ser feito nem cobrado duas vezes.

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

for (const file of ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'missions', 'game-actions', 'ranking', 'game-server', 'memory-store']) {
  require(path.join(__dirname, '..', 'shared', `${file}.js`));
}
const data = name => require(path.join(__dirname, '..', 'data', `${name}.json`));
const catalogs = {
  monsters: data('monsters').monsters, cards: data('cards').cards, abilities: data('abilities').abilities,
  elements: data('elements'), rules: data('combat_rules'), battleEffects: data('battle_effects'),
  discovery: data('discovery'), missions: data('missions'), characters: data('characters').characters
};
const { handleAction } = globalThis.MonCardsServer;
const START = Date.parse('2026-12-22T09:00:00Z');
const MIN = 60000;
const copy = value => JSON.parse(JSON.stringify(value));
let ids = 0;
const newId = () => `00000000-0000-4000-9000-${String(++ids).padStart(12, '0')}`;

function world() {
  const store = globalThis.MonCardsMemoryStore.createMemoryStore();
  const clock = { now: START };
  const notices = [];
  const act = (userId, action, payload, requestId) => handleAction(store, userId, action, payload, {
    now: clock.now, catalogs, random: Math.random, randomInt: n => Math.floor(Math.random() * n), uuid: () => crypto.randomUUID(),
    notify: event => notices.push(event), requestId
  });
  // Faz o pedido, "perde" a resposta e repete: tem de voltar o mesmo resultado, sem mudar mais nada.
  const twice = async (userId, action, payload) => {
    const id = newId();
    const first = copy(await act(userId, action, payload, id));
    const before = copy(store.db);
    const sent = notices.length;
    const again = copy(await act(userId, action, payload, id));
    assert.deepEqual(again.result, first.result, `${action}: mesmo resultado`);
    assert.deepEqual(copy(store.db), before, `${action}: nada mudou na repetição`);
    assert.equal(again.version, first.version, action);
    assert.equal(notices.length, sent, `${action}: nenhum aviso repetido`);
    return first;
  };
  return { store, clock, act, twice, state: id => store.db.states[id].state };
}

async function rich() {
  const w = world();
  for (const id of ['ana', 'bia']) {
    await w.act(id, 'player.bootstrap', { username: id, displayName: id, timeZone: 'Europe/Rome' });
    const state = w.state(id);
    const base = state.monsters[0];
    state.monsters = ['Ignis', 'Aquilo', 'Sylvi', 'Ignis', 'Ignis'].map((species, index) => ({ ...base, id: species, monsterId: species, instanceId: `inst-${String(index + 1).repeat(32)}`, level: 10, active: index < 3, equipment: [] }));
    Object.assign(state.profile, { coins: 5000, brilhos: 5000 });
    state.pendingDiscovery = null;
  }
  return w;
}

test('pedido repetido: compras, baús, ovos, fusão, batalhas e estudo valem uma vez só', async () => {
  const w = await rich();
  await w.twice('ana', 'chest.open', { type: 'basico' });
  const egg = Object.keys(data('discovery').eggs || {})[0] || data('discovery').eggs?.[0]?.id;
  await w.twice('ana', 'egg.buy', { type: egg });
  await w.twice('ana', 'egg.open', { type: egg });
  await w.twice('ana', 'discovery.dismiss', {});
  await w.twice('ana', 'monster.sellRepeated', { instanceIds: [`inst-${'4'.repeat(32)}`] });
  await w.twice('ana', 'monster.feed', { targetId: `inst-${'1'.repeat(32)}`, sourceId: `inst-${'5'.repeat(32)}` });
  await w.twice('ana', 'monster.shine', { instanceId: `inst-${'2'.repeat(32)}` });
  await w.twice('ana', 'study.start', { minutes: 30 });
  w.clock.now += 30 * MIN;
  const { result } = await w.twice('ana', 'study.finish', {});
  assert.equal(result.reward.blocks, 3);
  const fight = await w.twice('ana', 'ranked.battle', {});
  assert.ok(fight.result.battle.log.length, 'a repetição traz a luta inteira para o replay');
  assert.ok(JSON.stringify(w.state('ana').lastRequest).length < 4000, 'a luta não fica guardada inteira');
  const { result: { challengeId } } = await w.twice('ana', 'challenge.create', { opponent: 'bia', bet: 50 });
  assert.equal(Object.keys(w.store.db.challenges).length, 1);
  await w.twice('bia', 'challenge.accept', { challengeId });
});

test('pedido repetido ao mesmo tempo (o primeiro ainda não terminou): só um vale', async () => {
  const w = await rich();
  const before = w.state('ana').profile.coins;
  const id = newId();
  const type = Object.keys(data('discovery').eggs || {})[0] || data('discovery').eggs?.[0]?.id;
  const answers = await Promise.all([1, 2, 3].map(() => w.act('ana', 'egg.buy', { type }, id)));
  assert.equal(before - w.state('ana').profile.coins, 100);
  assert.equal(new Set(answers.map(answer => JSON.stringify(answer.result))).size, 1);
  // Pedidos diferentes continuam valendo cada um.
  await w.act('ana', 'egg.buy', { type }, newId());
  await w.act('ana', 'egg.buy', { type }, 'número inválido');
  await w.act('ana', 'egg.buy', { type });
  assert.equal(before - w.state('ana').profile.coins, 400);
});

test('estudo encerrado sem conexão: vale o tempo feito, no dia em que terminou, e só para a sessão certa', async () => {
  const w = await rich();
  w.clock.now = Date.parse('2026-12-22T21:30:00Z'); // 22h30 em Roma
  const first = await w.act('ana', 'study.start', { minutes: 60 });
  const { id } = first.state.activeStudySession;
  w.clock.now += 10 * 60 * MIN; // manhã seguinte
  await assert.rejects(w.act('ana', 'study.finish', { sessionId: 'outra', minutes: 25, late: true }), /Nenhuma sessão/);
  const { result, state } = await w.act('ana', 'study.finish', { sessionId: id, minutes: 25, late: true });
  assert.equal(result.reward.elapsedMinutes, 25);
  assert.equal(state.streak.lastDate, '2026-12-22');
  assert.equal(state.dayLog['2026-12-22'].minutes, 25);
  // No dia seguinte, a sequência continua.
  await w.act('ana', 'study.start', { minutes: 20 });
  w.clock.now += 20 * MIN;
  assert.equal((await w.act('ana', 'study.finish', {})).state.streak.count, state.streak.count + 1);
  // O dia novo já começou no jogo: o tempo atrasado entra nele, sem bagunçar as datas.
  const again = await w.act('bia', 'study.start', { minutes: 60 });
  w.clock.now += 24 * 60 * MIN;
  w.state('bia').daily.date = '2026-12-24';
  const late = await w.act('bia', 'study.finish', { sessionId: again.state.activeStudySession.id, minutes: 999, late: true });
  assert.equal(late.result.reward.elapsedMinutes, 60, 'nunca mais que a duração escolhida');
  assert.equal(late.state.daily.date, '2026-12-24');
});

// ---------- MonCards2 ----------
const G = require('../MonCards2/rules/game.js');
const Server2 = require('../MonCards2/rules/server.js');
const Local = require('../MonCards2/js/local.js');
const data2 = (() => {
  const read = name => require(path.join(__dirname, '..', 'MonCards2', 'data', `${name}.json`));
  return { monsters: read('monsters').monsters, abilities: read('abilities').abilities, cards: read('cards').cards, elements: read('elements'), rules: read('combat_rules'), battleEffects: read('battle_effects'), region: read('region-1') };
})();

test('MonCards2, pedido repetido: focos, lutas, baús, ovos, loja, duelos e mensagens valem uma vez só', async () => {
  const store = Local.createStore();
  const [ana, bia] = ['aaaa', 'bbbb'];
  store.db.people = { [ana]: { username: 'ana', displayName: 'Ana' }, [bia]: { username: 'bia', displayName: 'Bia' } };
  store.db.links = [{ requester_id: ana, addressee_id: bia, status: 'accepted' }];
  let now = START;
  const act = (user, action, payload, requestId) => Server2.handleAction(store, user, action, payload, { now, data: data2, randomInt: n => Math.floor(Math.random() * n), uuid: () => crypto.randomUUID(), requestId });
  const twice = async (user, action, payload) => {
    const id = newId();
    const first = copy(await act(user, action, payload, id));
    const before = copy(store.db);
    const again = copy(await act(user, action, payload, id));
    assert.deepEqual(copy(store.db), before, `${action}: nada mudou na repetição`);
    assert.deepEqual({ ...again.result }, { ...first.result }, `${action}: mesmo resultado`);
    return first;
  };
  for (const user of [ana, bia]) {
    await act(user, 'load', { timeZone: 'Europe/Rome' });
    await twice(user, 'starter.choose', { id: 'Ignis' });
    await twice(user, 'demo.start');
    now += 11000;
    await twice(user, 'demo.finish');
  }
  await twice(ana, 'focus.start', { minutes: 30 });
  now += 30 * MIN;
  assert.equal((await twice(ana, 'focus.finish', {})).result.minutes, 30);
  const state = store.db.states[ana].state;
  Object.assign(state, { energyPoints: 24 * 500, gold: 1000, xp: 1000 });
  await twice(ana, 'shop.buy', { item: 'vida' });
  await twice(ana, 'stop.training', { stop: 0 });
  store.db.states[ana].state.monsters[0].level = 40;
  let fights = 0;
  for (const stop of data2.region.stops.filter(item => item.id > 0 && item.id <= 5)) {
    for (let guard = 0; !G.progressOf(store.db.states[ana].state, stop.id).done && guard < 40; guard++) {
      const live = stop.kind === 'fight' && guard % 2 === 0;
      const action = { fight: 'stop.fight', boss: 'stop.fight', chest: 'stop.chest', egg: 'stop.egg', story: 'stop.story' }[stop.kind];
      const answer = await twice(ana, action, { stop: stop.id, ...(live ? { live } : {}) });
      if (live) await twice(ana, 'fight.finish', { seed: answer.result.fight.seed, commands: [[0, 'a']] });
      fights += action === 'stop.fight' ? 1 : 0;
    }
  }
  assert.ok(fights >= 3);
  assert.ok(JSON.stringify(store.db.states[ana].state.lastRequest).length < 4000);
  await twice(ana, 'friend.duel', { username: 'bia', live: true });
  assert.equal(store.db.duels.reduce((sum, item) => sum + item.low_wins + item.high_wins, 0), 1);
  const id = newId();
  await act(ana, 'chat.send', { username: 'bia', text: 'oi' }, id);
  await act(ana, 'chat.send', { username: 'bia', text: 'oi' }, id);
  assert.equal(store.db.messages.length, 1);
  await act(ana, 'chat.send', { username: 'bia', text: 'oi' }, newId());
  assert.equal(store.db.messages.length, 2, 'mandar a mesma palavra de novo, de propósito, continua valendo');
});
