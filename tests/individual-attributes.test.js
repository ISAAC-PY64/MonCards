'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../shared/engine.js');
const identity = require('../shared/identity.js');
const monsters = require('../data/monsters.json').monsters;

test('atributos individuais alteram os status e persistem na migração', () => {
  const mods = { hp: 0.03, attack: -0.02, defense: 0.04, speed: -0.01 };
  const monster = monsters[0];
  const base = engine.levelStats(monster, 10);
  const varied = engine.levelStats({ ...monster, individualModifiers: mods }, 10);
  assert.notEqual(varied.hp, base.hp);

  const migratedOnce = identity.migrateMonCardsSave({
    monsters: [{ id: 'Ignis', instanceId: 'inst-' + '4'.repeat(32), level: 10, xp: 0 }]
  });
  const savedMods = migratedOnce.monsters[0].individualModifiers;
  const migratedAgain = identity.migrateMonCardsSave(migratedOnce);
  assert.deepEqual(migratedAgain.monsters[0].individualModifiers, savedMods);
});

test('modificadores individuais fora de ±5% são rejeitados', () => {
  assert.equal(identity.validateIndividualModifiers({ hp: 0.05, attack: -0.05, defense: 0, speed: 0.01 }), true);
  assert.equal(identity.validateIndividualModifiers({ hp: 0.051, attack: 0, defense: 0, speed: 0 }), false);
});
