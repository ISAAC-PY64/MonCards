'use strict';

// Usar uma carta repetida de um monstro para dar XP a outra da mesma espécie.
const assert = require('node:assert/strict');
const test = require('node:test');

globalThis.MonCardsEconomy = require('../shared/economy.js');
globalThis.MonCardsEngine = require('../shared/engine.js');
globalThis.MonCardsProgression = require('../shared/progression.js');
globalThis.MonCardsStudyRewards = require('../shared/study-rewards.js');
globalThis.MonCardsIdentity = require('../shared/identity.js');
globalThis.MonCardsDiscovery = require('../shared/discovery.js');
const game = require('../shared/game-actions.js');
const engine = globalThis.MonCardsEngine;

const data = name => require(`../data/${name}.json`);
const catalogs = {
  monsters: data('monsters').monsters,
  cards: data('cards').cards,
  abilities: data('abilities').abilities,
  elements: data('elements'),
  rules: data('combat_rules'),
  battleEffects: data('battle_effects'),
  discovery: data('discovery')
};
const ctx = { catalogs, now: Date.parse('2026-12-23T12:00:00Z'), today: '2026-12-23', yesterday: '2026-12-22', random: () => 0.5, randomInt: () => 0, uuid: () => 'sessao' };
const inst = char => `inst-${char.repeat(32)}`;

function stateWith(monsters) {
  const state = game.createInitialState(ctx, { timeZone: 'UTC' });
  state.monsters = monsters.map(([char, monsterId, level, extra = {}]) => ({
    id: monsterId, monsterId, instanceId: inst(char), variant: '1', level, xp: 0, active: false, equipment: [], ...extra
  }));
  return state;
}

test('a carta usada some e dá 400 XP + metade do XP que ela já tinha', () => {
  const state = stateWith([['a', 'Ignis', 3], ['b', 'Ignis', 1], ['c', 'Aquilo', 1]]);
  assert.equal(game.feedXpOf(state.monsters[1]), 400);
  const invested = engine.xpForNext(1) + engine.xpForNext(2) + 10;
  assert.equal(game.feedXpOf({ ...state.monsters[0], xp: 10 }), 400 + Math.floor(invested / 2));

  const { state: next, result, events } = game.applyAction(state, 'monster.feed', { targetId: inst('a'), sourceId: inst('b') }, ctx);
  assert.equal(result.xp, 400);
  assert.deepEqual(next.monsters.map(monster => monster.instanceId), [inst('a'), inst('c')]);
  let expected = engine.xpForNext(1) + engine.xpForNext(2) + 400;
  let level = 1;
  while (expected >= engine.xpForNext(level)) expected -= engine.xpForNext(level++);
  assert.deepEqual([next.monsters[0].level, next.monsters[0].xp], [level, expected]);
  assert.equal(result.level, level);
  assert.ok(events.some(event => /recebeu 400 XP/.test(event.detail)));
  assert.ok(events.some(event => /alcançou nível/.test(event.title)));
});

test('as cartas de efeito da carta usada voltam para a coleção', () => {
  const state = stateWith([['a', 'Ignis', 10], ['b', 'Ignis', 6, { equipment: ['CARD-X'] }]]);
  state.collection = ['CARD-Y'];
  const { state: next } = game.applyAction(state, 'monster.feed', { targetId: inst('a'), sourceId: inst('b') }, ctx);
  assert.deepEqual(next.collection.sort(), ['CARD-X', 'CARD-Y']);
});

test('só vale entre cartas do mesmo monstro, abaixo do nível máximo e fora de uma descoberta pendente', () => {
  const state = stateWith([['a', 'Ignis', 3], ['b', 'Aquilo', 1], ['c', 'Ignis', 50], ['d', 'Ignis', 1]]);
  const feed = (targetId, sourceId, base = state) => () => game.applyAction(base, 'monster.feed', { targetId, sourceId }, ctx);
  assert.throws(feed(inst('a'), inst('b')), /mesmo monstro/);
  assert.throws(feed(inst('a'), inst('a')), /outra carta/);
  assert.throws(feed(inst('c'), inst('d')), /nível máximo/);
  assert.throws(feed(inst('a'), inst('f')), /não encontrado/);
  const pending = { ...state, pendingDiscovery: { instanceId: inst('d') } };
  assert.throws(feed(inst('a'), inst('d'), pending), /descoberta/);
  // Uma carta no nível máximo pode ser usada em outra.
  const { state: next } = game.applyAction(state, 'monster.feed', { targetId: inst('a'), sourceId: inst('c') }, ctx);
  assert.ok(next.monsters[0].level > 30);
});

test('troca de repetidas por moedas: 50 cada, com as cartas de efeito de volta', () => {
  const state = stateWith([['a', 'Ignis', 3, { active: true }], ['b', 'Ignis', 1, { equipment: ['CARD-X'] }], ['c', 'Ignis', 2], ['d', 'Aquilo', 1]]);
  state.collection = [];
  const before = state.profile.coins;
  const { state: next, result } = game.applyAction(state, 'monster.sellRepeated', { instanceIds: [inst('b'), inst('c')] }, ctx);
  assert.deepEqual([result.count, result.coins, next.profile.coins - before], [2, 100, 100]);
  assert.deepEqual(next.monsters.map(monster => monster.instanceId), [inst('a'), inst('d')]);
  assert.deepEqual(next.collection, ['CARD-X']);
});

test('troca de repetidas: fica uma de cada, a equipe não entra e pedidos inválidos são recusados', () => {
  const state = stateWith([['a', 'Ignis', 3, { active: true }], ['b', 'Ignis', 1], ['c', 'Aquilo', 1], ['d', 'Aquilo', 1]]);
  const sell = (instanceIds, base = state) => () => game.applyAction(base, 'monster.sellRepeated', { instanceIds }, ctx);
  assert.throws(sell([inst('a')]), /equipe/);
  assert.throws(sell([inst('c'), inst('d')]), /pelo menos uma/);
  assert.throws(sell([inst('b'), inst('b')]), /Escolha as cartas/);
  for (const bad of [undefined, [], 'x']) assert.throws(sell(bad), /Escolha as cartas/);
  assert.throws(sell([inst('f')]), /não encontrado/);
  assert.throws(sell([inst('b')], { ...state, pendingDiscovery: { instanceId: inst('b') } }), /descoberta/);
  assert.equal(state.monsters.length, 4, 'nada muda quando é recusado');
});
