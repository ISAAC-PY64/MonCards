'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const progression = require('../shared/progression.js');
const engine = require('../shared/engine.js');

test('cada monstro ativo elegível recebe o XP inteiro', () => {
  const team = [1, 2, 3].map((index) => ({
    instanceId: `inst-${String(index).repeat(32)}`,
    monsterId: 'Ignis',
    level: 1,
    xp: 0,
    active: true
  }));
  const result = progression.distributeXP(team, 12, engine.xpForNext);
  assert.equal(result.awarded, 12);
  assert.deepEqual(team.map(monster => monster.xp), [12, 12, 12]);
  team[2].active = false;
  progression.distributeXP(team, 5, engine.xpForNext);
  assert.deepEqual(team.map(monster => monster.xp), [17, 17, 12], 'reserva não recebe');
});

test('curva de XP: igual até o nível 15 e mais suave depois', () => {
  assert.equal(engine.xpForNext(1), 36);
  assert.equal(engine.xpForNext(14), 300);
  assert.equal(engine.xpForNext(15), 310);
  assert.equal(engine.xpForNext(29), 680);
  assert.equal(engine.xpForNext(49), 1616);
  let total = 0;
  for (let level = 1; level < 30; level++) total += engine.xpForNext(level);
  assert.equal(total, 9008);
  for (let level = 30; level < 50; level++) total += engine.xpForNext(level);
  assert.equal(total, 31630);
  const team = [{ monsterId: 'Ignis', level: 14, xp: 0, active: true }];
  const result = progression.distributeXP(team, 300 + 310 + 5, engine.xpForNext);
  assert.deepEqual([team[0].level, team[0].xp], [16, 5]);
  assert.equal(result.levelUps.length, 2);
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
