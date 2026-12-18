'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../shared/engine.js');
const transfer = require('../shared/team-transfer.js');
const monsters = require('../data/monsters.json').monsters;
const cards = require('../data/cards.json').cards;
const elements = require('../data/elements.json');
const rules = require('../data/combat_rules.json');
const abilities = require('../data/abilities.json').abilities;
const battleEffects = require('../data/battle_effects.json');
const catalogVersion = require('../data/version.json').catalogVersion;
const transferCatalogs = { monsters, cards, xpForNext: engine.xpForNext };

function team(ids, prefix) {
  return ids.map((monsterId, index) => ({
    instanceId: 'inst-' + (prefix + index).repeat(16).slice(0, 32),
    monsterId,
    level: 10,
    xp: 0,
    individualModifiers: { hp: index === 0 ? 0.03 : 0, attack: index === 1 ? -0.02 : 0, defense: 0.01, speed: -0.01 },
    cardIds: []
  }));
}

test('importa pacote MonCards validado, recalcula batalha e mantem instanceIds no resultado', async () => {
  const playerA = team(['Ignis', 'Magmor', 'Aquilo'], '1');
  const playerB = team(['Nébulo', 'Sylvi', 'Bronti'], '2');
  const packageA = await transfer.createTeamPackage(playerA, 'profile-a', catalogVersion, transferCatalogs);
  const packageB = await transfer.createTeamPackage(playerB, 'profile-b', catalogVersion, transferCatalogs);
  const importedA = await transfer.validateTeamPackage(packageA, transferCatalogs, catalogVersion);
  const importedB = await transfer.validateTeamPackage(packageB, transferCatalogs, catalogVersion);
  const codeA = await transfer.createTeamCode(playerA, 'profile-a', catalogVersion, transferCatalogs);
  const pastedA = await transfer.validateTeamCode(codeA, transferCatalogs, catalogVersion);
  assert.deepEqual(pastedA.team, importedA.team);
  const result = engine.simulateBattle(
    { mode: 'normal', teams: [importedA.team, importedB.team] },
    { monsters, cards, elements, rules, abilities, battleEffects },
    1234
  );
  assert.equal(result.teams[0][0].instanceId, playerA[0].instanceId);
  assert.equal(result.teams[1][2].instanceId, playerB[2].instanceId);
  assert.deepEqual(result.teams[0][0].stats, engine.statsWithCards(
    { ...monsters.find(monster => monster.id === playerA[0].monsterId), individualModifiers: playerA[0].individualModifiers },
    playerA[0].level,
    []
  ));
  assert.equal(result.log.some(entry => entry.instanceId && entry.targetInstanceId), true);
});

test('código colado rejeita corrupção e texto que não seja da equipe', async () => {
  const source = team(['Ignis', 'Magmor', 'Aquilo'], '8');
  const code = await transfer.createTeamCode(source, 'profile-a', catalogVersion, transferCatalogs);
  await assert.rejects(() => transfer.validateTeamCode('qualquer texto', transferCatalogs, catalogVersion), /código de equipe/i);
  await assert.rejects(() => transfer.validateTeamCode('MCT1-invalid', transferCatalogs, catalogVersion), /inválido ou corrompido/i);
  const changed = code.slice(0, 6) + (code[6] === 'A' ? 'B' : 'A') + code.slice(7);
  await assert.rejects(() => transfer.validateTeamCode(changed, transferCatalogs, catalogVersion));
});

test('rejeita identificador adulterado e repetido na importacao', async () => {
  const source = team(['Ignis', 'Magmor', 'Aquilo'], '3');
  const pkg = await transfer.createTeamPackage(source, 'profile-a', catalogVersion, transferCatalogs);
  const tampered = { ...pkg, team: pkg.team.map((member, index) => index ? member : { ...member, monsterId: 'Cryon' }) };
  await assert.rejects(() => transfer.validateTeamPackage(tampered, transferCatalogs, catalogVersion), /Checksum/);
  source[1].instanceId = source[0].instanceId;
  assert.throws(() => transfer.validateMembers(source, transferCatalogs), /exemplares duplicados/);
});
