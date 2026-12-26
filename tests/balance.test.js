'use strict';
// Equilíbrio das batalhas, medido por simulação com sementes fixas (o resultado é sempre o mesmo).
// Se este teste falhar depois de uma mudança em atributos, habilidades ou cartas, algum monstro ou
// carta ficou forte ou fraco demais: ajuste os números em vez de alargar os limites.
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../shared/engine.js');
const read = name => require(`../data/${name}.json`);

const catalogs = {
  monsters: read('monsters').monsters, cards: read('cards').cards, abilities: read('abilities').abilities,
  elements: read('elements'), rules: read('combat_rules'), battleEffects: read('battle_effects')
};
const ids = catalogs.monsters.map(monster => monster.id);

function random(seed) {
  let value = seed;
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function pick(next, size) {
  const pool = [...ids];
  return Array.from({ length: size }, () => pool.splice(Math.floor(next() * pool.length), 1)[0]);
}
const team = (members, level, cardIds = []) => members.map(monsterId => ({ monsterId, level, cardIds }));
const fight = (next, teams) => engine.simulateBattle({ mode: 'normal', teams }, catalogs, Math.floor(next() * 4e9)).winner;

function speciesWinRates(level, size, battles) {
  const next = random(level * 100 + size);
  const wins = {};
  const total = {};
  for (let i = 0; i < battles; i++) {
    const teams = [pick(next, size), pick(next, size)];
    const winner = fight(next, teams.map(members => team(members, level)));
    if (winner === null) continue;
    teams.forEach((members, side) => members.forEach(id => {
      total[id] = (total[id] || 0) + 1;
      if (winner === side) wins[id] = (wins[id] || 0) + 1;
    }));
  }
  return Object.fromEntries(ids.map(id => [id, 100 * (wins[id] || 0) / total[id]]));
}

// Vitórias de uma equipe com a carta contra a mesma equipe sem cartas.
function cardWinRate(card, level, battles) {
  const next = random(level);
  let wins = 0;
  for (let i = 0; i < battles; i++) {
    const members = pick(next, 3);
    const teams = [team(members, level, [card.id]), team(members, level)];
    if (i % 2) teams.reverse();
    if (fight(next, teams) === i % 2) wins++;
  }
  return 100 * wins / battles;
}

for (const level of [5, 20, 45]) {
  test(`nenhuma espécie é forte ou fraca demais no nível ${level}`, () => {
    const rates = speciesWinRates(level, 3, 3000);
    for (const monster of catalogs.monsters) {
      const [low, high] = monster.cardRarity === 'Comum' ? [43, 57] : [53, 66];
      assert.ok(rates[monster.id] >= low && rates[monster.id] <= high, `${monster.name}: ${rates[monster.id].toFixed(1)}% de vitórias`);
    }
  });
}

test('cartas da mesma raridade têm força parecida, e a raridade maior ajuda mais', () => {
  const limits = { Bronze: [60, 82], Prata: [72, 93], Ouro: [82, 98] };
  const strength = {};
  for (const card of catalogs.cards.filter(item => item.compatibility === 'universal')) {
    const rate = cardWinRate(card, 20, 600);
    const [low, high] = limits[card.rarity];
    assert.ok(rate >= low && rate <= high, `${card.name}: ${rate.toFixed(1)}% de vitórias`);
    (strength[card.category] ??= {})[card.rarity] = rate;
  }
  for (const [category, value] of Object.entries(strength)) {
    assert.ok(value.Bronze < value.Prata && value.Prata < value.Ouro, `a raridade não aumenta a força em ${category}`);
  }
});

test('quem é mais rápido que o alvo acerta mais golpes críticos, até o limite', () => {
  const rules = catalogs.rules;
  const rate = speed => {
    let critical = 0;
    let hits = 0;
    const cards = [...catalogs.cards, { id: 'TESTE', compatibility: 'universal', bonus: { speed } }];
    for (let seed = 1; seed <= 400; seed++) {
      const result = engine.simulateBattle({
        mode: 'normal', teams: [team(['Terrak', 'Granito'], 20, ['TESTE']), team(['Terrak', 'Granito'], 20)]
      }, { ...catalogs, cards }, seed * 7919);
      for (const entry of result.log) if (entry.action === 'ataque' && entry.side === 0) { hits++; if (entry.critical) critical++; }
    }
    return critical / hits;
  };
  const top = rules.criticalChance + rules.speedInitiative.criticalMaxBonus;
  assert.ok(rate(0) < 0.15);
  assert.ok(rate(20) > rate(0) + 0.15);
  assert.ok(Math.abs(rate(500) - top) < 0.05);
});
