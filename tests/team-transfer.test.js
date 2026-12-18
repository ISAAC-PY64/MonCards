'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../shared/engine.js');
const transfer = require('../shared/team-transfer.js');
const monsters = require('../data/monsters.json').monsters;
const cards = require('../data/cards.json').cards;
const catalogVersion = require('../data/version.json').catalogVersion;
const catalogs = { monsters, cards, xpForNext: engine.xpForNext };

function team() {
  return [
    { instanceId: 'inst-' + '1'.repeat(32), monsterId: 'Ignis', level: 5, xp: 0, individualModifiers: { hp: 0.03, attack: -0.02, defense: 0.01, speed: -0.04 }, cardIds: ['CARD-ATTACK-BRONZE'] },
    { instanceId: 'inst-' + '2'.repeat(32), monsterId: 'Magmor', level: 15, xp: 10, individualModifiers: { hp: -0.03, attack: 0.04, defense: -0.01, speed: 0.02 }, cardIds: ['CARD-DEFENSE-BRONZE'] },
    { instanceId: 'inst-' + '3'.repeat(32), monsterId: 'Aquilo', level: 30, xp: 5, individualModifiers: { hp: 0.05, attack: 0.05, defense: -0.05, speed: 0 }, cardIds: ['CARD-HP-BRONZE'] }
  ];
}

test('exporta e valida pacote versionado com três exemplares e checksum', async () => {
  const exported = await transfer.createTeamPackage(
    team(), 'profile-source', catalogVersion, catalogs, '2026-12-16T00:00:00.000Z'
  );
  const imported = await transfer.validateTeamPackage(exported, catalogs, catalogVersion);
  assert.equal(imported.protocol, 'MONCARDS-TEAM-1');
  assert.equal(imported.profileId, 'profile-source');
  assert.equal(imported.team[0].monsterId, 'Ignis');
  assert.equal(imported.team[2].cardIds[0], 'CARD-HP-BRONZE');
});

test('rejeita corrupção do pacote e versões incompatíveis', async () => {
  const exported = await transfer.createTeamPackage(team(), 'profile-source', catalogVersion, catalogs);
  await assert.rejects(() => transfer.validateTeamPackage(
    { ...exported, team: exported.team.map((member, index) => index ? member : { ...member, level: 6 }) },
    catalogs, catalogVersion
  ), /Checksum/);
  await assert.rejects(() => transfer.validateTeamPackage(exported, catalogs, '9.9.9'), /incompatível/);
});

test('rejeita exemplar duplicado, espécies desconhecidas, cartas incompatíveis e níveis inválidos', async () => {
  const duplicate = team();
  duplicate[1].instanceId = duplicate[0].instanceId;
  assert.throws(() => transfer.validateMembers(duplicate, catalogs), /exemplares duplicados/);

  const unknown = team();
  unknown[0].monsterId = 'MON-001';
  assert.throws(() => transfer.validateMembers(unknown, catalogs), /Espécie não encontrada/);

  const incompatible = team();
  incompatible[2].cardIds = ['CARD-FOGO-BRONZE'];
  assert.throws(() => transfer.validateMembers(incompatible, catalogs), /incompatível/);

  const invalidLevel = team();
  invalidLevel[0].level = 51;
  assert.throws(() => transfer.validateMembers(invalidLevel, catalogs), /Nível inválido/);
});
