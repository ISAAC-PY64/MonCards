'use strict';

// Um monstro com 0 de vida na tela nunca pode continuar vivo, e um monstro vivo nunca mostra 0.
const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../shared/engine.js');

const data = name => require(`../data/${name}.json`);
const catalogs = {
  monsters: data('monsters').monsters, cards: data('cards').cards, abilities: data('abilities').abilities,
  elements: data('elements'), rules: data('combat_rules'), battleEffects: data('battle_effects')
};
const ids = catalogs.monsters.map(monster => monster.id);

// Sorteio fixo: a mesma sequência em toda execução, para uma falha poder ser repetida.
function makeRandom(seed) {
  let value = seed;
  return max => { value = (value * 1664525 + 1013904223) >>> 0; return Math.floor(value / 4294967296 * max); };
}

function randomTeam(random, size, level) {
  const pool = [...ids];
  return Array.from({ length: size }, () => {
    const monsterId = pool.splice(random(pool.length), 1)[0];
    const element = catalogs.monsters.find(monster => monster.id === monsterId).element;
    const own = Math.max(1, Math.min(50, level + random(7) - 3));
    const slots = own >= 30 ? 3 : own >= 15 ? 2 : own >= 5 ? 1 : 0;
    const cards = catalogs.cards.filter(card => card.compatibility === 'universal' || card.compatibility === element);
    const modifier = () => (random(11) - 5) / 100;
    return {
      monsterId, level: own,
      cardIds: Array.from({ length: random(slots + 1) }, () => cards[random(cards.length)].id),
      individualModifiers: { hp: modifier(), attack: modifier(), defense: modifier(), speed: modifier() }
    };
  });
}

// Refaz a luta só pelo registro (o que o jogador vê) e aponta qualquer contradição.
function problems(result) {
  const found = [];
  const units = result.teams.map(team => new Map(team.map(monster => [monster.id, { hp: monster.maxHp, max: monster.maxHp, dead: false }])));
  const show = (turn, unit, hp, name) => {
    if (!Number.isInteger(hp) || hp < 0 || hp > Math.round(unit.max)) found.push(`ação ${turn}: ${name} com vida ${hp} de ${unit.max}`);
    if (unit.dead) found.push(`ação ${turn}: ${name} já tinha sido derrotado`);
    unit.hp = hp;
  };
  result.log.forEach((entry, index) => {
    const unit = units[entry.side].get(entry.monsterId);
    if (entry.action === 'derrotado') {
      if (unit.hp !== 0) found.push(`ação ${entry.turn}: ${entry.actor} derrotado com ${unit.hp} de vida`);
      unit.dead = true;
      return;
    }
    // Quem age, entra ou usa habilidade precisa estar vivo e com vida visível.
    if (unit.dead || unit.hp <= 0) found.push(`ação ${entry.turn}: ${entry.actor} fez "${entry.action}" com 0 de vida`);
    if (entry.hp !== undefined) show(entry.turn, unit, entry.hp, entry.actor);
    if (entry.action === 'ataque') show(entry.turn, units[1 - entry.side].get(entry.targetId), entry.targetHp, entry.target);
    // Chegou a 0: a derrota tem de aparecer na mesma ação.
    const last = result.log[index + 1]?.turn !== entry.turn;
    if (last) for (const side of units) for (const [name, other] of side) if (other.hp === 0 && !other.dead) found.push(`ação ${entry.turn}: ${name} com 0 de vida e vivo`);
  });
  result.teams.forEach((team, side) => team.forEach((monster, index) => {
    const unit = units[side].get(monster.id);
    if (monster.remainingHp !== result.remaining[side][index]) found.push(`fim: vidas diferentes para ${monster.name}`);
    if (unit.dead !== (monster.remainingHp === 0)) found.push(`fim: ${monster.name} ${unit.dead ? 'derrotado' : 'vivo'} com ${monster.remainingHp}`);
  }));
  if (result.winner !== null && [...units[1 - result.winner].values()].some(unit => !unit.dead)) found.push('fim: a equipe perdedora ainda tem monstro vivo');
  return found;
}

test('ninguém luta com 0 de vida, em milhares de batalhas de todos os níveis, cartas e tamanhos', () => {
  const random = makeRandom(20261226);
  for (let seed = 1; seed <= 12000; seed++) {
    const level = 1 + random(50);
    const size = 2 + random(2);
    const input = { mode: random(4) ? 'normal' : 'balanced', teams: [randomTeam(random, size, level), randomTeam(random, size, level)] };
    const result = engine.simulateBattle(input, catalogs, seed);
    assert.deepEqual(problems(result), [], `semente ${seed}: ${JSON.stringify(input)}`);
  }
});

test('todos os monstros, um contra o outro, em cada nível', () => {
  for (let level = 1; level <= 50; level++) {
    ids.forEach((id, index) => {
      const team = offset => [ids[(index + offset) % ids.length], ids[(index + offset + 1) % ids.length]].map(monsterId => ({ monsterId, level, cardIds: [] }));
      const offset = 1 + level % (ids.length - 1);
      const result = engine.simulateBattle({ mode: 'normal', teams: [team(0), team(offset)] }, catalogs, level * 100 + index);
      assert.deepEqual(problems(result), [], `${id}, nível ${level}`);
    });
  }
});

test('vida, escudo, cura e dano gravados são números inteiros', () => {
  const random = makeRandom(7);
  for (let seed = 1; seed <= 500; seed++) {
    const result = engine.simulateBattle({ mode: 'normal', teams: [randomTeam(random, 3, 1 + random(50)), randomTeam(random, 3, 1 + random(50))] }, catalogs, seed);
    for (const monster of result.teams.flat()) assert.ok(Number.isInteger(monster.maxHp) && monster.maxHp > 0);
    for (const entry of result.log) {
      for (const key of ['hp', 'targetHp', 'targetShield', 'shield', 'healing', 'damage', 'hpDamage']) {
        if (entry[key] !== undefined) assert.ok(Number.isInteger(entry[key]) && entry[key] >= 0, `${key}: ${entry[key]}`);
      }
    }
  }
});

test('batalha antiga com monstro vivo em 0: o replay mostra 1, e o resultado não muda', () => {
  const old = {
    winner: 0, turns: 3,
    teams: [[{ id: 'Ignis', name: 'Ignis', maxHp: 90.4, remainingHp: 0 }], [{ id: 'Aquilo', name: 'Draquilo', maxHp: 100.2, remainingHp: 0 }]],
    remaining: [[0], [0]],
    log: [
      { turn: 1, side: 1, actor: 'Draquilo', monsterId: 'Aquilo', action: 'ataque', target: 'Ignis', targetId: 'Ignis', damage: 90, targetHp: 0 },
      { turn: 2, side: 0, actor: 'Ignis', monsterId: 'Ignis', action: 'sangramento', hp: 0 },
      { turn: 3, side: 0, actor: 'Ignis', monsterId: 'Ignis', action: 'ataque', target: 'Draquilo', targetId: 'Aquilo', damage: 101, targetHp: 0 },
      { turn: 3, side: 1, actor: 'Draquilo', monsterId: 'Aquilo', action: 'derrotado' }
    ]
  };
  const copy = JSON.parse(JSON.stringify(old));
  const seen = engine.visibleBattle(old);
  assert.deepEqual(old, copy, 'o registro gravado não é alterado');
  assert.ok(problems(copy).length, 'o teste reconhece o problema antigo');
  assert.deepEqual(problems(seen), []);
  assert.deepEqual([seen.log[0].targetHp, seen.log[1].hp, seen.log[2].targetHp], [1, 1, 0]);
  assert.deepEqual(seen.remaining, [[1], [0]]);
  assert.equal(seen.winner, 0);
  const fresh = engine.simulateBattle({ mode: 'normal', teams: [randomTeam(makeRandom(3), 3, 20), randomTeam(makeRandom(9), 3, 20)] }, catalogs, 5);
  assert.deepEqual(engine.visibleBattle(fresh), fresh, 'as batalhas novas ficam iguais');
});

test('quem derruba o último adversário vence, mesmo sangrando', () => {
  const catalogs = Object.fromEntries([['monsters', 'monsters'], ['abilities', 'abilities'], ['cards', 'cards']].map(([key, file]) => [key, require(`../data/${file}.json`)[key]]));
  Object.assign(catalogs, { elements: require('../data/elements.json'), rules: require('../data/combat_rules.json'), battleEffects: require('../data/battle_effects.json') });
  const { simulateBattle } = require('../shared/engine.js');
  const ids = catalogs.monsters.map(monster => monster.id).filter(id => id !== 'Polektor');
  let seed = 5;
  const pick = max => { seed = seed * 48271 % 2147483647; return seed % max; };
  const member = monsterId => ({ monsterId, level: 1 + pick(50), cardIds: [] });
  for (let i = 0; i < 6000; i++) {
    const rest = [...ids];
    const take = () => member(rest.splice(pick(rest.length), 1)[0]);
    const result = simulateBattle({ mode: 'normal', teams: [[take(), take()], [take(), member('Polektor')]] }, catalogs, i * 7919 + 1);
    const alive = result.remaining.map(team => team.some(hp => hp > 0));
    if (result.winner !== null) assert.deepEqual(alive, [result.winner === 0, result.winner === 1], `semente ${result.seed}`);
    else assert.deepEqual(alive, [true, true]);
  }
});
