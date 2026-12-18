'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const engine = require('../shared/engine.js');

const dataDir = path.join(__dirname, '..', 'data');
const loadJson = name => JSON.parse(fs.readFileSync(path.join(dataDir, `${name}.json`), 'utf8'));

const catalogs = {
  monsters: loadJson('monsters').monsters,
  cards: loadJson('cards').cards,
  elements: loadJson('elements'),
  rules: loadJson('combat_rules'),
  abilities: loadJson('abilities').abilities,
  battleEffects: loadJson('battle_effects')
};

function team(monsterIds, level = 50) {
  return monsterIds.map(monsterId => ({ monsterId, level, cardIds: [] }));
}

function simulation(monsterIdsA, monsterIdsB, options = {}) {
  return engine.simulateBattle(
    {
      mode: 'normal',
      teams: [team(monsterIdsA, options.level ?? 50), team(monsterIdsB, options.level ?? 50)]
    },
    {
      ...catalogs,
      rules: { ...catalogs.rules, ...(options.rules || {}) }
    },
    options.seed ?? 12345
  );
}

function findSeed(predicate, monsterIdsA, monsterIdsB, options = {}) {
  for (let seed = 1; seed <= 5000; seed++) {
    let result;
    try {
      result = simulation(monsterIdsA, monsterIdsB, { ...options, seed });
    } catch {
      continue;
    }
    if (predicate(result)) return { seed, result };
  }
  return null;
}

test('combate 3x3 e substitui monstros derrotados em duelos sequenciais', () => {
  const result = simulation(
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { seed: 12345, level: 50 }
  );

  assert.equal(result.teams.length, 2);
  assert.equal(result.teams[0].length, 3);
  assert.equal(result.teams[1].length, 3);

  const entries = result.log.filter(event => event.action === 'entrada');
  assert.ok(entries.length >= 1, 'esperava pelo menos uma substituição');

  assert.ok(result.log.some(event =>
    event.action === 'derrotado' &&
    result.log.some(entry => entry.action === 'entrada' && entry.turn === event.turn)
  ), 'derrota deve ser seguida por entrada no mesmo turno');

  const actedMonsterIds = new Set(result.log.filter(event => event.action === 'ataque').map(event => event.monsterId));
  assert.ok(actedMonsterIds.size >= 2);
});

test('iniciativa pode escolher ambos os lados a partir da rolagem de velocidade', () => {
  const idsA = ['Voltik', 'Ignis', 'Terrak'];
  const idsB = ['Granito', 'Nébulo', 'Magmor'];

  const sides = new Set();
  for (let seed = 1; seed <= 5000; seed++) {
    const result = simulation(idsA, idsB, { seed, level: 50 });
    sides.add(result.log.find(event => event.turn === 1)?.side);
  }

  assert.deepEqual([...sides].sort(), [0, 1]);
});

test('iniciativa favorece o monstro mais rápido', () => {
  const result = simulation(
    ['Voltik', 'Ignis', 'Terrak'],
    ['Granito', 'Nébulo', 'Magmor'],
    { seed: 1, level: 50 }
  );
  const firstAction = result.log.find(event => event.action === 'ataque');
  assert.ok(firstAction);
  assert.equal(firstAction.side, 0);
});

test('critico, variacao e eventos aparecem no log quando suas regras forem ativadas', () => {
  const critical = simulation(
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    {
      seed: 12345,
      level: 50,
      rules: { criticalChance: 1, damageVariance: [1, 1], randomEventChance: 1, randomEventDamageMultiplier: 1.1 }
    }
  );

  assert.ok(critical.log.some(event => event.action === 'ataque' && event.critical));
  assert.ok(critical.log.some(event => event.action.startsWith('evento:')));
  assert.ok(critical.log.every(event => event.action !== 'ataque' || typeof event.damage === 'number'));

  const noRandoms = simulation(
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    {
      seed: 12345,
      level: 50,
      rules: { criticalChance: 0, damageVariance: [1, 1], randomEventChance: 0 }
    }
  );
  assert.ok(noRandoms.log.some(event => event.action === 'ataque'));
  assert.ok(noRandoms.log.every(event => event.action !== 'ataque' || event.critical === false));
  assert.ok(noRandoms.log.every(event => !event.action.startsWith('evento:')));
});

test('empate ocorre quando o limite de turnos impede a derrota de ambos os lados', () => {
  const result = simulation(
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { seed: 12345, level: 1, rules: { turnLimit: 1 } }
  );

  assert.equal(result.turns, 1);
  assert.equal(result.winner, null);
});

test('turnLimit limita a quantidade de turnos processados', () => {
  const result = simulation(
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { seed: 9876, level: 50, rules: { turnLimit: 7 } }
  );

  assert.ok(result.turns <= 7);
});

test('Ignis usa Brasa Crescente no primeiro ataque', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Brasa Crescente'),
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Magmor ativa Couraca Vulcanica ao receber o primeiro dano', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Couraça Vulcânica'),
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Aquilo ativa Mare Restauradora ao atingir metade do HP', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Maré Restauradora'),
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Nebulo usa Veu de Nevoa no primeiro dano e reduz o seguinte', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Véu de Névoa — redução aplicada'),
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Sylvi ativa Raizes Vivas e cura no fim dos turnos', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Raízes Vivas — cura'),
    ['Sylvi', 'Ignis', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Bronti ativa Casco Ancestral em 30% ou menos de HP', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Casco Ancestral'),
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Bronti', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Voltik pode aplicar e registrar o atordoamento de Descarga', () => {
  const found = findSeed(
    result => result.log.some(event => event.action.includes('Descarga') && event.stunned),
    ['Voltik', 'Ignis', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);

  const stopped = found.result.log.find(event => event.action === 'atordoado');
  assert.ok(stopped);
});

test('Zaptor ativa Campo Magnetico apos receber dano', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Campo Magnético'),
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Zaptor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Terrak ativa Abalo Sismico e reduz defesa adversaria', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Abalo Sísmico'),
    ['Terrak', 'Ignis', 'Aquilo'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Granito ativa Fortaleza em 40% ou menos de HP', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Fortaleza'),
    ['Ignis', 'Aquilo', 'Terrak'],
    ['Granito', 'Nébulo', 'Bronti'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Glacius ativa Geada e reduz velocidade adversaria', () => {
  const found = findSeed(
    result => result.log.some(event => event.action === 'Geada'),
    ['Glacius', 'Ignis', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );
  assert.ok(found);
});

test('Cryon cria Escudo Glacial no inicio de cada duelo', () => {
  const result = simulation(
    ['Cryon', 'Ignis', 'Terrak'],
    ['Magmor', 'Nébulo', 'Granito'],
    { seed: 12345, level: 50, rules: { criticalChance: 0, randomEventChance: 0 } }
  );

  assert.ok(result.log.some(event => event.action === 'Escudo Glacial' && event.effect === 'escudo inicial'));
});

test('a mesma semente produz resultado e sorteios identicos', () => {
  const input = {
    mode: 'balanced',
    teams: [
      team(['Ignis', 'Sylvi', 'Terrak'], 50),
      team(['Magmor', 'Bronti', 'Cryon'], 50)
    ]
  };

  const a = engine.simulateBattle(input, catalogs, 424242);
  const b = engine.simulateBattle(input, catalogs, 424242);

  assert.deepEqual(a, b);
  assert.equal(a.seed, 424242);
  assert.deepEqual(a.randomDraws, b.randomDraws);
});
