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

test('o estágio vem do nível: inicial até 14, jovem de 15 a 29, adulto a partir de 30', () => {
  const stage = level => engine.stageForLevel(level).id;
  assert.equal(stage(1), 'inicial');
  assert.equal(stage(14), 'inicial');
  assert.equal(stage(15), 'jovem');
  assert.equal(stage(29), 'jovem');
  assert.equal(stage(30), 'adulto');
  assert.equal(stage(50), 'adulto');
  assert.equal(engine.nextStage(10).id, 'jovem');
  assert.equal(engine.nextStage(20).id, 'adulto');
  assert.equal(engine.nextStage(30), null);
});

test('evoluir multiplica os atributos do nível em 8% (jovem) e 15% (adulto), sem acumular', () => {
  const ignis = monsters.find(monster => monster.id === 'Ignis');
  // Sem evolução, o nível 15 seria o 14 + um passo de crescimento.
  const growth = { hp: 0.85 * 1.7, attack: 0.65 * 0.9, defense: 0.45 * 0.8, speed: 0.65 * 0.55 };
  const raw = level => ({
    hp: ignis.base.hp + (level - 1) * growth.hp,
    attack: ignis.base.attack + (level - 1) * growth.attack,
    defense: ignis.base.defense + (level - 1) * growth.defense,
    speed: ignis.base.speed + (level - 1) * growth.speed
  });
  for (const [level, multiplier] of [[14, 1], [15, 1.08], [29, 1.08], [30, 1.15], [50, 1.15]]) {
    const stats = engine.levelStats(ignis, level);
    for (const key of ['hp', 'attack', 'defense', 'speed']) {
      assert.ok(Math.abs(stats[key] - raw(level)[key] * multiplier) < 0.011, `${key} no nível ${level}`);
    }
  }
});

test('as cartas somam depois do bônus de evolução', () => {
  const ignis = monsters.find(monster => monster.id === 'Ignis');
  const card = catalogs.cards.find(item => item.bonus?.attack);
  const withCard = engine.statsWithCards(ignis, 30, [card]);
  const plain = engine.levelStats(ignis, 30);
  assert.ok(Math.abs(withCard.attack - (plain.attack + card.bonus.attack)) < 0.011);
});

test('a batalha grava o estágio real, mesmo na Arena Equilibrada', () => {
  const team = (ids, level) => ids.map(monsterId => ({ monsterId, level, cardIds: [] }));
  const result = engine.simulateBattle({
    mode: 'balanced',
    teams: [team(['Ignis', 'Aquilo', 'Sylvi'], 40), team(['Voltik', 'Terrak', 'Glacius'], 3)]
  }, catalogs, 1234);
  assert.deepEqual(result.teams[0].map(monster => monster.stage), ['adulto', 'adulto', 'adulto']);
  assert.deepEqual(result.teams[1].map(monster => monster.stage), ['inicial', 'inicial', 'inicial']);
  // Os atributos seguem o nível da arena (25, estágio jovem) para os dois lados.
  const ignis = monsters.find(monster => monster.id === 'Ignis');
  // (DEF e VEL podem terminar reduzidas por habilidades; HP máximo e ATQ não mudam na luta.)
  const expected = engine.levelStats(ignis, catalogs.rules.arenaBalancedLevel);
  assert.equal(result.teams[0][0].maxHp, expected.hp);
  assert.equal(result.teams[0][0].stats.attack, expected.attack);
});

test('o histórico registra a evolução quando o XP de estudo cruza o nível 15', () => {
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
  assert.ok(events.some(event => /evoluiu para o estágio Jovem/.test(event.title)), JSON.stringify(events));
  const more = [];
  game.rewardLanguageWord(state, 'mesa', ctx, more);
  assert.ok(!more.some(event => /evoluiu/.test(event.title)), 'só avisa uma vez, ao cruzar o nível');
});

test('a imagem do estágio usa a arte do catálogo e cai para a mais próxima que existir', () => {
  const ignis = monsters.find(monster => monster.id === 'Ignis');
  assert.equal(MonsterCard.imageFor(ignis, 'jovem'), './Assets/Monsters/Ignis.webp');
  assert.equal(MonsterCard.imageFor(ignis, 'inicial'), './Assets/Monsters/Ignis.webp');
  assert.equal(MonsterCard.imageFor(ignis, 'adulto'), './Assets/Monsters/Ignis-adulto.webp');
  const aquilo = monsters.find(monster => monster.id === 'Aquilo');
  assert.equal(MonsterCard.imageFor(aquilo, 'adulto'), './Assets/Monsters/Aquilo.webp', 'sem arte adulta, usa a jovem');
  const custom = { id: 'X', images: { inicial: 'Monsters/X-inicial.png', jovem: 'Monsters/X.webp', adulto: 'Monsters/X-adulto.png' } };
  assert.equal(MonsterCard.imageFor(custom, 'adulto'), './Assets/Monsters/X-adulto.png');
  assert.equal(MonsterCard.imageFor({ id: 'Y', images: { adulto: 'Monsters/Y-adulto.png' } }, 'inicial'), './Assets/Monsters/Y-adulto.png');
  assert.equal(MonsterCard.imageFor({ id: 'Z' }, 'jovem'), './Assets/Monsters/Z.webp');
});

test('toda espécie do catálogo tem a arte do estágio jovem cadastrada', () => {
  // Templário em espera: nome e arte ainda não definidos (só sai após 7 dias de sequência).
  for (const monster of monsters.filter(item => item.id !== 'Templário')) assert.equal(typeof monster.images?.jovem, 'string', monster.id);
});

test('a carta mostra o estágio quando ele é informado', () => {
  const definition = monsters[0];
  const html = MonsterCard.render({
    monster: { id: definition.id, level: 31 },
    stage: engine.stageForLevel(31),
    definition,
    ability: catalogs.abilities.find(item => item.monsterId === definition.id),
    stats: { hp: 1, attack: 1, defense: 1, speed: 1 },
    description: 'x'
  }, 'small');
  assert.match(html, /monster-stage--adulto">Adulto</);
  assert.match(html, /data-stage="adulto"/);
});
