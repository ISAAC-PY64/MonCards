'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

globalThis.MonCardsEconomy = require('../shared/economy.js');
const engine = require('../shared/engine.js');
globalThis.MonCardsEngine = engine;
globalThis.MonCardsProgression = require('../shared/progression.js');
globalThis.MonCardsStudyRewards = require('../shared/study-rewards.js');
globalThis.MonCardsIdentity = require('../shared/identity.js');
globalThis.MonCardsDiscovery = require('../shared/discovery.js');
const game = require('../shared/game-actions.js');
const MonsterCard = require(path.join('..', 'MonCards', 'monster-card.js'));

const data = name => require(`../data/${name}.json`);
const monsters = data('monsters').monsters;
const catalogs = {
  monsters,
  cards: data('cards').cards,
  abilities: data('abilities').abilities,
  elements: data('elements'),
  rules: data('combat_rules'),
  battleEffects: data('battle_effects')
};

// Os estágios estão desligados: cada monstro tem uma aparência só, em todos os níveis.
test('há um estágio só, do nível 1 ao 50, e nenhuma evolução', () => {
  assert.equal(engine.evolutionStages.length, 1);
  for (let level = 1; level <= 50; level++) {
    assert.equal(engine.stageForLevel(level).id, 'jovem');
    assert.equal(engine.nextStage(level), null);
  }
  for (const monster of monsters) {
    assert.deepEqual(Object.keys(monster.images), ['jovem'], monster.id);
    for (const variant of monster.variants || []) assert.deepEqual(Object.keys(variant.card), ['jovem'], monster.id);
  }
});

test('os atributos crescem aos poucos, sem salto em nenhum nível', () => {
  for (const monster of monsters) {
    const step = key => engine.levelStats(monster, 2)[key] - engine.levelStats(monster, 1)[key];
    for (const key of ['hp', 'attack', 'defense', 'speed']) {
      for (let level = 2; level <= 50; level++) {
        const gain = engine.levelStats(monster, level)[key] - engine.levelStats(monster, level - 1)[key];
        assert.ok(gain > 0 && Math.abs(gain - step(key)) < 0.021, `${monster.id} ${key} no nível ${level}`);
      }
    }
  }
});

test('as cartas somam aos atributos do nível', () => {
  const ignis = monsters.find(monster => monster.id === 'Ignis');
  const card = catalogs.cards.find(item => item.bonus?.attack);
  const withCard = engine.statsWithCards(ignis, 30, [card]);
  const plain = engine.levelStats(ignis, 30);
  assert.ok(Math.abs(withCard.attack - (plain.attack + card.bonus.attack)) < 0.011);
});

test('na Arena Equilibrada, os atributos seguem o nível da arena', () => {
  const team = (ids, level) => ids.map(monsterId => ({ monsterId, level, cardIds: [] }));
  const result = engine.simulateBattle({
    mode: 'balanced',
    teams: [team(['Ignis', 'Aquilo', 'Sylvi'], 40), team(['Voltik', 'Terrak', 'Glacius'], 3)]
  }, catalogs, 1234);
  assert.deepEqual(result.teams[0].map(monster => monster.stage), ['jovem', 'jovem', 'jovem']);
  assert.deepEqual(result.teams[1].map(monster => monster.stage), ['jovem', 'jovem', 'jovem']);
  // Os atributos seguem o nível da arena (25) para os dois lados.
  const ignis = monsters.find(monster => monster.id === 'Ignis');
  // (DEF e VEL podem terminar reduzidas por habilidades; HP máximo e ATQ não mudam na luta.)
  const expected = engine.levelStats(ignis, catalogs.rules.arenaBalancedLevel);
  assert.equal(result.teams[0][0].maxHp, Math.round(expected.hp));
  assert.equal(result.teams[0][0].stats.attack, expected.attack);
});

test('subir para o nível 15 não registra evolução no histórico', () => {
  const ctx = { catalogs: { ...catalogs, discovery: data('discovery') }, now: Date.parse('2026-12-22T12:00:00Z'), today: '2026-12-22', yesterday: '2026-12-21', random: () => 0.5, randomInt: () => 0, uuid: () => 'x' };
  const state = game.createInitialState(ctx, { timeZone: 'UTC' });
  const monster = state.monsters[0];
  monster.active = true;
  monster.level = 14;
  monster.xp = engine.xpForNext(14) - 1;
  const events = [];
  const result = game.rewardLanguageWord(state, 'casa', ctx, events);
  assert.equal(result.status, 'rewarded');
  assert.equal(monster.level, 15);
  assert.ok(!events.some(event => /evoluiu/.test(event.title)), JSON.stringify(events));
});

test('a imagem do estágio usa a arte do catálogo e cai para a mais próxima que existir', () => {
  const ignis = monsters.find(monster => monster.id === 'Ignis');
  assert.equal(MonsterCard.imageFor(ignis, 'jovem'), './Assets/Monsters/Ignis.webp');
  assert.equal(MonsterCard.imageFor(ignis, 'inicial'), './Assets/Monsters/Ignis.webp');
  assert.equal(MonsterCard.imageFor(ignis, 'adulto'), './Assets/Monsters/Ignis.webp', 'replay antigo com monstro adulto usa a arte única');
  const aquilo = monsters.find(monster => monster.id === 'Aquilo');
  assert.equal(MonsterCard.imageFor(aquilo, 'adulto'), './Assets/Monsters/Aquilo.webp', 'sem arte adulta, usa a jovem');
  const custom = { id: 'X', images: { inicial: 'Monsters/X-inicial.png', jovem: 'Monsters/X.webp', adulto: 'Monsters/X-adulto.png' } };
  assert.equal(MonsterCard.imageFor(custom, 'adulto'), './Assets/Monsters/X-adulto.png');
  assert.equal(MonsterCard.imageFor({ id: 'Y', images: { adulto: 'Monsters/Y-adulto.png' } }, 'inicial'), './Assets/Monsters/Y-adulto.png');
  assert.equal(MonsterCard.imageFor({ id: 'Z' }, 'jovem'), './Assets/Monsters/Z.webp');
});

test('toda espécie do catálogo tem a arte do estágio jovem cadastrada', () => {
  for (const monster of monsters) assert.equal(typeof monster.images?.jovem, 'string', monster.id);
});

test('a carta mostra o estágio quando ele é informado', () => {
  const definition = monsters[0];
  const html = MonsterCard.render({
    monster: { id: definition.id, level: 31 },
    stage: { id: 'adulto', name: 'Adulto' },
    definition,
    ability: catalogs.abilities.find(item => item.monsterId === definition.id),
    stats: { hp: 1, attack: 1, defense: 1, speed: 1 },
    description: 'x'
  }, 'small');
  assert.match(html, /monster-stage--adulto">Adulto</);
  assert.match(html, /data-stage="adulto"/);
});
