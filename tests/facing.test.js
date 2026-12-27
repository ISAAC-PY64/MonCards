'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('todo monstro diz para que lado a arte olha, para ficar de frente para o adversário', () => {
  for (const monster of require('../data/monsters.json').monsters) {
    assert.ok(['left', 'right'].includes(monster.facing), monster.id);
  }
});
