'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const progression = require('../shared/progression.js');
const engine = require('../shared/engine.js');

test('distribui XP igualmente entre monstros ativos elegíveis', () => {
  const team = [1, 2, 3].map((index) => ({
    instanceId: `inst-${String(index).repeat(32)}`,
    monsterId: 'Ignis',
    level: 1,
    xp: 0,
    active: true
  }));
  const result = progression.distributeXP(team, 12, engine.xpForNext);
  assert.equal(result.awarded, 12);
  assert.deepEqual(team.map(monster => monster.xp), [4, 4, 4]);
});

test('não concede XP adicional a nível máximo e não contabiliza XP não distribuído', () => {
  const team = [
    { monsterId: 'Ignis', level: 50, xp: 0, active: true },
    { monsterId: 'Magmor', level: 1, xp: 0, active: true },
    { monsterId: 'Aquilo', level: 50, xp: 0, active: true }
  ];
  const result = progression.distributeXP(team, 5, engine.xpForNext);
  assert.equal(result.awarded, 5);
  assert.deepEqual(team.map(monster => monster.xp), [0, 5, 0]);

  const capped = progression.distributeXP(team.filter(monster => monster.level === 50), 10, engine.xpForNext);
  assert.equal(capped.awarded, 0);
});
