'use strict';

// Variações de carta: só estética. O ovo dá primeiro as variações que o jogador ainda não tem.
const assert = require('node:assert/strict');
const test = require('node:test');
require('../shared/economy.js');
require('../shared/identity.js');
const discovery = require('../shared/discovery.js');
const engine = require('../shared/engine.js');
const game = require('../shared/game-actions.js');
const MonsterCard = require('../MonCards/monster-card.js');

const catalogs = {
  monsters: require('../data/monsters.json').monsters,
  cards: require('../data/cards.json').cards,
  abilities: require('../data/abilities.json').abilities,
  elements: require('../data/elements.json'),
  rules: require('../data/combat_rules.json'),
  battleEffects: require('../data/battle_effects.json')
};
// Ignis sem variações no catálogo (o catálogo real pode ganhar variações a qualquer momento).
const { variants: _ignored, ...ignis } = catalogs.monsters.find(monster => monster.id === 'Ignis');
const withVariants = {
  ...ignis,
  variants: [
    { id: '1', description: 'Primeira.', card: { jovem: 'Cards/Monsters/Ignis-1.webp' } },
    { id: '2', name: 'Brasa Rubra', description: 'Segunda.', card: { jovem: 'Cards/Monsters/Ignis-2.webp' }, fit: 'cover' },
    { id: '3', description: 'Terceira.', card: { jovem: 'Cards/Monsters/Ignis-3.webp', adulto: 'Cards/Monsters/Ignis-3-adulto.webp' } }
  ]
};
const monstersWithVariants = catalogs.monsters.map(monster => monster.id === 'Ignis' ? withVariants : monster);

function state(policy = 'keep', monsters = []) {
  return {
    profile: { coins: 0 },
    monsters,
    discoveredSpecies: [],
    eggs: { basic: 0 },
    discoveryHistory: [],
    pendingDiscovery: null,
    settings: { duplicatePolicy: policy }
  };
}

const ignisEgg = { eggs: { basic: { price: 100, duplicatePolicy: 'keep', duplicateCoins: 50, weights: { Ignis: 1 } } }, monsters: monstersWithVariants };

function open(data) {
  data.eggs.basic = 1;
  const result = discovery.openEgg(data, 'basic', ignisEgg);
  data.pendingDiscovery = null;
  return result;
}

test('espécie sem variações tem uma só, e a escolha não consome aleatoriedade', () => {
  assert.deepEqual(discovery.variantsOf(ignis).map(item => item.id), ['1']);
  const never = () => { throw Error('não devia sortear'); };
  assert.equal(discovery.chooseVariant([], ignis, never), '1');
  assert.equal(discovery.chooseVariant([{ monsterId: 'Ignis', variant: '1' }], ignis, never), '1');
  assert.equal(discovery.variantIdOf(withVariants, { monsterId: 'Ignis' }), '1', 'monstro antigo é da primeira');
  assert.equal(discovery.variantIdOf(withVariants, { monsterId: 'Ignis', variant: 'sumiu' }), '1');
});

test('os ovos dão as 3 variações sem repetir antes de completar, depois repetem', () => {
  for (let round = 0; round < 30; round++) {
    const data = state();
    const first = [open(data), open(data), open(data)].map(result => result.variant);
    assert.deepEqual([...first].sort(), ['1', '2', '3']);
    assert.deepEqual(data.monsters.map(monster => monster.variant), first, 'a variação fica gravada no exemplar');
    assert.ok(['1', '2', '3'].includes(open(data).variant));
  }
});

test('o monstro antigo, sem variação gravada, conta como a primeira', () => {
  for (let round = 0; round < 20; round++) {
    const data = state('keep', [{ id: 'Ignis', monsterId: 'Ignis', instanceId: 'inst-' + 'b'.repeat(32), level: 3, xp: 0, active: true }]);
    assert.notEqual(open(data).variant, '1');
  }
});

test('duplicata convertida em moedas não recebe variação', () => {
  const data = state('coins', [{ id: 'Ignis', monsterId: 'Ignis', variant: '1', instanceId: 'inst-' + 'c'.repeat(32), level: 1, xp: 0, active: true }]);
  const result = open(data);
  assert.equal(result.duplicateConverted, true);
  assert.equal(result.variant, undefined);
  assert.equal(data.profile.coins, 50);
});

test('a variação vai para a batalha só como aparência', () => {
  const team = (ids, variant) => ids.map(monsterId => ({ monsterId, level: 20, cardIds: [], ...(variant ? { variant } : {}) }));
  const teams = variant => [team(['Ignis', 'Aquilo', 'Sylvi'], variant), team(['Terrak', 'Cryon', 'Bronti'])];
  const plain = engine.simulateBattle({ mode: 'normal', teams: teams() }, catalogs, 777);
  const styled = engine.simulateBattle({ mode: 'normal', teams: teams('2') }, catalogs, 777);
  assert.equal(styled.winner, plain.winner);
  assert.deepEqual(styled.log, plain.log);
  assert.equal(styled.teams[0][0].variant, '2');
  assert.equal(plain.teams[0][0].variant, undefined, 'resultado sem variação continua igual ao de antes');
  const bad = engine.simulateBattle({ mode: 'normal', teams: teams('<script>') }, catalogs, 777);
  assert.equal(bad.teams[0][0].variant, undefined);

  const ctxState = { monsters: ['Ignis', 'Aquilo', 'Sylvi'].map((id, index) => ({ id, monsterId: id, instanceId: `inst-${String(index).repeat(32)}`, variant: index === 0 ? '3' : undefined, level: 5, active: true, equipment: [] })) };
  const fromState = game.teamFromState(ctxState);
  assert.equal(fromState[0].variant, '3');
  assert.equal('variant' in fromState[1], false);
});

test('a carta usa a arte e a descrição da variação; a batalha usa a arte base', () => {
  assert.equal(MonsterCard.cardImageFor(withVariants, 'jovem', '2'), './Assets/Cards/Monsters/Ignis-2.webp');
  assert.equal(MonsterCard.cardImageFor(withVariants, 'adulto', '3'), './Assets/Cards/Monsters/Ignis-3-adulto.webp');
  assert.equal(MonsterCard.cardImageFor(withVariants, 'adulto', '1'), './Assets/Cards/Monsters/Ignis-1.webp', 'estágio mais próximo');
  assert.equal(MonsterCard.cardImageFor(ignis, 'jovem', null), './Assets/Monsters/Ignis.webp', 'sem variações, a carta usa a arte base');
  assert.equal(MonsterCard.battleImageFor(withVariants, 'jovem', '2'), './Assets/Monsters/Ignis.webp');
  assert.equal(MonsterCard.battleImageFor({ ...withVariants, variants: [{ id: '1', battle: { jovem: 'Monsters/Ignis-v1.webp' } }] }, 'adulto', '1'), './Assets/Monsters/Ignis-v1.webp');

  const model = variant => ({
    monster: { level: 10, variant },
    stage: engine.stageForLevel(10),
    definition: withVariants,
    ability: withVariants.ability,
    stats: { hp: 1, attack: 1, defense: 1, speed: 1 },
    description: 'Texto padrão.'
  });
  const second = MonsterCard.render(model('2'), 'large');
  assert.match(second, /Ignis-2\.webp/);
  assert.match(second, /Segunda\./);
  assert.doesNotMatch(second, /Brasa Rubra|Variação/, 'a carta não mostra o nome da variação');
  assert.match(second, /monster-card-illustration--cover/);
  assert.match(MonsterCard.render(model('3'), 'large'), /Ignis-3\.webp/);
  const single = MonsterCard.render({ ...model(undefined), definition: ignis }, 'large');
  assert.match(single, /Texto padrão\./);
  assert.match(single, /Monsters\/Ignis\.webp/);
});
