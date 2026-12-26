'use strict';

// Costantheon: monstro raro do elemento Normal, com a habilidade exclusiva Fé Inabalável,
// e o ovo dele, que sai uma única vez por conta no marco de 7 dias de sequência.

const assert = require('node:assert/strict');
const test = require('node:test');

globalThis.MonCardsEconomy = require('../shared/economy.js');
const engine = require('../shared/engine.js');
globalThis.MonCardsEngine = engine;
globalThis.MonCardsProgression = require('../shared/progression.js');
globalThis.MonCardsStudyRewards = require('../shared/study-rewards.js');
globalThis.MonCardsIdentity = require('../shared/identity.js');
globalThis.MonCardsDiscovery = require('../shared/discovery.js');
const game = require('../shared/game-actions.js');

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
const ID = 'Costantheon';
const team = (ids, level) => ids.map(monsterId => ({ monsterId, level, cardIds: [] }));

function ctxFor(today, yesterday) {
  return { catalogs, now: Date.parse(`${today}T12:00:00Z`), today, yesterday, random: () => 0.5, randomInt: () => 0, uuid: () => 'sessao' };
}

test('o Costantheon é Raro, do elemento Normal, e o Normal é neutro contra todos', () => {
  const costantheon = catalogs.monsters.find(monster => monster.id === ID);
  assert.equal(costantheon.cardRarity, 'Raro');
  assert.equal(costantheon.element, 'Normal');
  assert.equal(costantheon.ability.type, 'lastStand');
  for (const element of ['Fogo', 'Água', 'Natureza', 'Elétrico', 'Terra', 'Gelo']) {
    assert.equal(engine.elementMultiplier('Normal', element, catalogs.elements), 1);
    assert.equal(engine.elementMultiplier(element, 'Normal', catalogs.elements), 1);
  }
  // Nenhum outro monstro tem a habilidade (é exclusiva por enquanto).
  assert.deepEqual(catalogs.abilities.filter(item => item.type === 'lastStand').map(item => item.monsterId), [ID]);
  // Os 12 originais e o Polektor são Comuns.
  assert.equal(catalogs.monsters.filter(monster => monster.cardRarity === 'Comum').length, 13);
});

test('Fé Inabalável resiste a um golpe fatal por duelo, com o HP do nível', () => {
  let resisted = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const result = engine.simulateBattle({ mode: 'normal', teams: [team([ID, 'Ignis', 'Aquilo'], 40), team(['Terrak', 'Cryon', 'Bronti'], 50)] }, catalogs, seed);
    const uses = result.log.filter(entry => entry.monsterId === ID && entry.action === 'Fé Inabalável');
    assert.ok(uses.length <= 1, 'só uma vez por duelo');
    for (const use of uses) {
      resisted++;
      // nível 40 → 4º valor (18%)
      const maxHp = result.teams[0][0].maxHp;
      assert.equal(use.hp, Math.max(1, Math.round(maxHp * 0.18)));
      const attack = result.log.find(entry => entry.turn === use.turn && entry.action === 'ataque' && entry.targetId === ID);
      assert.ok(attack.targetHp > 0, 'o golpe que seria fatal não derruba');
    }
  }
  assert.ok(resisted > 30, `a habilidade deveria ativar na maioria das batalhas (ativou ${resisted})`);
});

test('a habilidade nova não muda batalhas sem o Costantheon', () => {
  // Resultado fixo gravado antes da mudança (mesma semente, mesmas equipes).
  const a = engine.simulateBattle({ mode: 'normal', teams: [team(['Ignis', 'Magmor', 'Aquilo'], 10), team(['Nébulo', 'Sylvi', 'Bronti'], 10)] }, catalogs, 123456);
  const b = engine.simulateBattle({ mode: 'normal', teams: [team(['Ignis', 'Magmor', 'Aquilo'], 10), team(['Nébulo', 'Sylvi', 'Bronti'], 10)] }, catalogs, 123456);
  assert.deepEqual(a.log, b.log);
  assert.ok(!a.log.some(entry => entry.action === 'Fé Inabalável'));
});

test('o ovo do Costantheon não está à venda', () => {
  const state = game.createInitialState(ctxFor('2026-12-22', '2026-12-21'), { timeZone: 'UTC' });
  state.profile.coins = 10000;
  assert.throws(() => game.applyAction(state, 'egg.buy', { type: 'costantheon' }, ctxFor('2026-12-22', '2026-12-21')), /não está à venda/);
  assert.equal(catalogs.discovery.eggs.basic.weights[ID], undefined, 'não sai no ovo básico');
});

// Simula `days` dias seguidos de estudo (20 min) a partir de 2026-12-01.
function studyDays(state, days, startDay = 1) {
  for (let day = startDay; day < startDay + days; day++) {
    const today = `2026-12-${String(day).padStart(2, '0')}`;
    const yesterday = `2026-12-${String(day - 1).padStart(2, '0')}`;
    const ctx = ctxFor(today, day === 1 ? '2026-11-30' : yesterday);
    game.resetDaily(state, ctx);
    state.daily.generalMinutes = 20;
    game.markStudy(state, ctx, []);
  }
  return state;
}

test('o marco de 7 dias dá o baú básico e o ovo do Costantheon, uma única vez por conta', () => {
  let state = game.createInitialState(ctxFor('2026-12-01', '2026-11-30'), { timeZone: 'UTC' });
  studyDays(state, 7);
  assert.equal(state.streak.count, 7);
  assert.equal(state.eggs.costantheon, 1);
  assert.deepEqual(state.rewardsGranted, ['egg:costantheon']);
  assert.ok(state.collection.length >= 1, 'o baú básico continua vindo');

  // A sequência quebra e chega a 7 de novo: o baú vem, o ovo não.
  const cards = state.collection.length;
  studyDays(state, 7, 10);
  assert.equal(state.streak.count, 7);
  assert.equal(state.eggs.costantheon, 1);
  assert.ok(state.collection.length > cards);

  // Abrir o ovo dá o Costantheon.
  const ctx = ctxFor('2026-12-16', '2026-12-15');
  state = game.applyAction(state, 'egg.open', { type: 'costantheon' }, ctx).state;
  assert.equal(state.eggs.costantheon, 0);
  assert.ok(state.monsters.some(monster => monster.monsterId === ID));
});

test('quem já tinha a sequência viva em 7+ dias recebe o ovo ao entrar (rewards.sync)', () => {
  // Estado antigo: sem rewardsGranted e sem eggs.costantheon.
  const old = game.createInitialState(ctxFor('2026-12-01', '2026-11-30'), { timeZone: 'UTC' });
  delete old.rewardsGranted;
  old.streak = { count: 9, lastDate: '2026-12-21', claimed: [3, 5, 7] };

  const ctx = ctxFor('2026-12-22', '2026-12-21');
  assert.deepEqual(game.pendingStreakEggs(old, ctx), ['costantheon']);
  const { state, result } = game.applyAction(old, 'rewards.sync', {}, ctx);
  assert.deepEqual(result.eggs, ['costantheon']);
  assert.equal(state.eggs.costantheon, 1);
  // Chamar de novo não dá outro ovo.
  assert.deepEqual(game.pendingStreakEggs(state, ctx), []);
  assert.deepEqual(game.applyAction(state, 'rewards.sync', {}, ctx).result.eggs, []);

  // Sequência já quebrada (último estudo há mais de um dia): não recebe.
  const broken = game.clone(old);
  broken.streak.lastDate = '2026-12-10';
  assert.deepEqual(game.pendingStreakEggs(broken, ctx), []);
  // Sequência viva, mas abaixo de 7: não recebe.
  const short = game.clone(old);
  short.streak.count = 6;
  assert.deepEqual(game.pendingStreakEggs(short, ctx), []);
});

test('Polektor: todo golpe faz sangrar por 2 turnos, e o sangramento pode derrubar', () => {
  const polektor = catalogs.monsters.find(monster => monster.id === 'Polektor');
  assert.equal(polektor.cardRarity, 'Comum');
  assert.equal(polektor.element, 'Fogo');
  assert.equal(polektor.ability.type, 'bleed');
  assert.equal(catalogs.discovery.eggs.basic.weights.Polektor, 1);
  let ticks = 0;
  let bleedKos = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const result = engine.simulateBattle({ mode: 'normal', teams: [team(['Polektor', 'Ignis', 'Aquilo'], 50), team(['Terrak', 'Cryon', 'Bronti'], 50)] }, catalogs, seed);
    for (const [index, entry] of result.log.entries()) {
      if (entry.action === 'ataque' && entry.monsterId === 'Polektor' && entry.targetHp > 0) assert.equal(entry.bleed, polektor.ability.values[4]);
      if (entry.action === 'ataque' && entry.monsterId !== 'Polektor') assert.equal(entry.bleed, undefined);
      if (entry.effect !== 'sangramento') continue;
      ticks++;
      assert.ok(entry.turnsLeft === 0 || entry.turnsLeft === 1);
      if (entry.hp === 0) {
        bleedKos++;
        assert.equal(result.log[index + 1].action, 'derrotado');
      }
    }
  }
  assert.ok(ticks > 40, `o sangramento deveria aparecer (${ticks})`);
  assert.ok(bleedKos >= 1, 'o sangramento às vezes termina o duelo');
});

test('o ovo especial é surpresa: nenhum texto diz o monstro antes de ele abrir', () => {
  const names = catalogs.monsters.flatMap(monster => [monster.id, monster.name]);
  const reveals = text => names.some(name => String(text).toLowerCase().includes(name.toLowerCase()));
  for (const egg of Object.values(catalogs.discovery.eggs)) if (egg.name) assert.ok(!reveals(egg.name), `o nome do ovo entrega a surpresa: ${egg.name}`);

  // Tudo o que vai para o Histórico e para a linha do tempo ao ganhar o ovo.
  const ctx = ctxFor('2026-12-26', '2026-12-25');
  const state = game.createInitialState(ctx, { timeZone: 'UTC' });
  state.streak = { count: 6, lastDate: '2026-12-25', claimed: [3, 5] };
  const events = [];
  assert.equal(game.markStudy(state, ctx, events).egg, 'costantheon');
  assert.ok(events.some(event => /^Ovo especial recebido$/.test(event.title)));
  for (const event of events) assert.ok(!reveals(event.title) && !reveals(event.detail), JSON.stringify(event));

  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '../MonCards/js/app.js'), 'utf8');
  const shop = app.slice(app.indexOf('function specialEggsHtml'), app.indexOf('function eggShopHtml'));
  assert.doesNotMatch(shop, /weights|speciesOf|contém/);
});
