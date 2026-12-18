'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const identity = require('../shared/identity.js');

test('migra códigos antigos sem perder progresso nem histórico e gera IDs de exemplar seguros', () => {
  const legacy = {
    schema: 'moncards-save-1',
    profile: { id: 'profile-1', coins: 25 },
    monsters: [{ id: 'MON-001', level: 12, xp: 17, active: true, equipment: ['CARD-ATTACK-BRONZE'] }],
    battleHistory: [{
      result: {
        teams: [[{ id: 'MON-001', monsterId: 'MON-001' }]],
        log: [{ monsterId: 'MON-001', targetId: 'MON-002' }]
      }
    }]
  };

  const migrated = identity.migrateMonCardsSave(legacy);
  const monster = migrated.monsters[0];
  assert.equal(migrated.schema, 'moncards-save-3');
  assert.equal(monster.monsterId, 'Ignis');
  assert.equal(monster.id, 'Ignis');
  assert.equal(monster.level, 12);
  assert.equal(monster.xp, 17);
  assert.ok(identity.validateIndividualModifiers(monster.individualModifiers));
  assert.deepEqual(monster.equipment, ['CARD-ATTACK-BRONZE']);
  assert.match(monster.instanceId, /^inst-[a-f0-9]{32}$/);
  assert.equal(migrated.battleHistory[0].result.teams[0][0].id, 'Ignis');
  assert.equal(migrated.battleHistory[0].result.log[0].targetId, 'Magmor');
  assert.notEqual(identity.createInstanceId(), identity.createInstanceId());
});

test('gera modificadores individuais independentes, persistentes e dentro de ±5%', () => {
  const first = identity.generateIndividualModifiers();
  const second = identity.generateIndividualModifiers();
  assert.ok(identity.validateIndividualModifiers(first));
  assert.ok(identity.validateIndividualModifiers(second));
  assert.notDeepEqual(first, second);
  for (const value of Object.values(first)) assert.ok(value >= -0.05 && value <= 0.05);
  const migrated = identity.migrateMonCardsSave({
    schema: 'moncards-save-2',
    monsters: [{ id: 'Ignis', instanceId: 'inst-' + 'a'.repeat(32), level: 10, xp: 0 }]
  });
  const once = migrated.monsters[0].individualModifiers;
  const again = identity.migrateMonCardsSave(migrated).monsters[0].individualModifiers;
  assert.deepEqual(once, again);
});
