'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../shared/engine.js');
const identity = require('../shared/identity.js');
const transfer = require('../shared/team-transfer.js');
const monsters = require('../data/monsters.json').monsters;
const cards = require('../data/cards.json').cards;
const catalogVersion = require('../data/version.json').catalogVersion;

test('atributos individuais são persistentes e reproduzem exatamente no pacote', async () => {
  const mods = { hp: 0.03, attack: -0.02, defense: 0.04, speed: -0.01 };
  const monster = monsters[0];
  const base = engine.levelStats(monster, 10);
  const varied = engine.levelStats({ ...monster, individualModifiers: mods }, 10);
  assert.notEqual(varied.hp, base.hp);

  const team = [
    { instanceId: 'inst-' + '1'.repeat(32), monsterId: monster.id, level: 10, xp: 0, individualModifiers: mods, cardIds: [] },
    { instanceId: 'inst-' + '2'.repeat(32), monsterId: monsters[1].id, level: 10, xp: 0, individualModifiers: { hp: 0, attack: 0, defense: 0, speed: 0 }, cardIds: [] },
    { instanceId: 'inst-' + '3'.repeat(32), monsterId: monsters[2].id, level: 10, xp: 0, individualModifiers: { hp: 0, attack: 0, defense: 0, speed: 0 }, cardIds: [] }
  ];
  const catalogs = { monsters, cards, xpForNext: engine.xpForNext };
  const code = await transfer.createTeamCode(team, 'profile-test', catalogVersion, catalogs);
  assert.match(code, /^MCT1-/);
  assert.doesNotMatch(code, /Ignis|profile-test|individualModifiers/);
  const imported = await transfer.validateTeamCode(code, catalogs, catalogVersion);
  assert.deepEqual(imported.team[0].individualModifiers, mods);
  const migratedOnce = identity.migrateMonCardsSave({
    monsters: [{ id: 'Ignis', instanceId: 'inst-' + '4'.repeat(32), level: 10, xp: 0 }]
  });
  const savedMods = migratedOnce.monsters[0].individualModifiers;
  const migratedAgain = identity.migrateMonCardsSave(migratedOnce);
  assert.deepEqual(migratedAgain.monsters[0].individualModifiers, savedMods);
  const changed = code.slice(0, 6) + (code[6] === 'A' ? 'B' : 'A') + code.slice(7);
  await assert.rejects(
    () => transfer.validateTeamCode(changed, catalogs, catalogVersion),
    /Checksum|código|ler/i
  );
});

test('pacote rejeita modificadores fora do limite', () => {
  const member = {
    instanceId: 'inst-' + '5'.repeat(32),
    monsterId: 'Ignis',
    level: 10,
    xp: 0,
    individualModifiers: { hp: 0.051, attack: 0, defense: 0, speed: 0 },
    cardIds: []
  };
  assert.throws(() => transfer.validateMembers([member,
    { instanceId: 'inst-' + '6'.repeat(32), monsterId: 'Magmor', level: 10, xp: 0, individualModifiers: { hp: 0, attack: 0, defense: 0, speed: 0 }, cardIds: [] },
    { instanceId: 'inst-' + '7'.repeat(32), monsterId: 'Aquilo', level: 10, xp: 0, individualModifiers: { hp: 0, attack: 0, defense: 0, speed: 0 }, cardIds: [] }
  ], { monsters, cards, xpForNext: engine.xpForNext }), /inválido|precisão/);
});
