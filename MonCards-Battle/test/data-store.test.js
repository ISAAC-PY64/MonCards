'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../shared/data-store.js');

function validRecord(id = 'MATCH-1') {
  return {
    id,
    seed: 123,
    turns: 10,
    mode: 'normal',
    winner: null,
    teams: [
      [{ id: 'Ignis', name: 'Ignis', element: 'Fogo', level: 50, cardIds: [], maxHp: 150 }],
      [{ id: 'Magmor', name: 'Magmor', element: 'Fogo', level: 50, cardIds: [], maxHp: 200 }]
    ],
    log: [{ turn: 1, side: 0, action: 'ataque' }],
    randomDraws: [0.5],
    remaining: [[150], [200]],
    input: { teams: [[{ monsterId: 'Ignis', level: 50, cardIds: [] }], [{ monsterId: 'Magmor', level: 50, cardIds: [] }]] },
    playerInfo: [{ name: 'A', playerId: 'A' }, { name: 'B', playerId: 'B' }],
    rulesVersion: '1.0.0'
  };
}

test('migra estado legado sem perder progresso reconhecido', () => {
  const legacy = {
    step: 'result',
    players: [
      { name: 'A', playerId: 'A', ids: ['Ignis'], team: [], auth: null, confirmed: true },
      { name: 'B', playerId: 'B', ids: ['Magmor'], team: [], auth: null, confirmed: true }
    ],
    mode: 'normal',
    last: validRecord(),
    history: [validRecord()],
    assets: {}
  };
  const result = store.migrateState(legacy);
  assert.equal(result.migrated, true);
  assert.equal(result.state.schemaVersion, 3);
  assert.equal(result.state.players.length, 2);
  assert.equal(result.state.history.length, 1);
});

test('descarta registros corrompidos e preserva os validos', () => {
  const history = [validRecord('VALIDO'), { id: 'QUEBRADO' }, null];
  const result = store.migrateHistory(history);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'VALIDO');
});

test('historico mesclado remove duplicados e respeita limite', () => {
  const current = [validRecord('MATCH-A')];
  const imported = [validRecord('MATCH-A'), validRecord('MATCH-B'), validRecord('MATCH-C')];
  const result = store.mergeHistory(current, imported);
  assert.equal(result.length, 3);
  assert.equal(new Set(result.map(record => record.id)).size, 3);
});

test('cria e valida backup completo', () => {
  const state = store.migrateState({
    step: 'history',
    players: [
      { name: 'A', playerId: 'A', ids: [], team: [], auth: null, confirmed: false },
      { name: 'B', playerId: 'B', ids: [], team: [], auth: null, confirmed: false }
    ],
    mode: 'normal',
    history: [validRecord()]
  }).state;
  const backup = store.createBackup(state);
  assert.equal(backup.format, 'moncards-battle-backup');
  assert.equal(backup.schemaVersion, 3);
  assert.equal(store.validateBackup(backup).history.length, 1);
});

test('rejeita backup de formato ou versao invalida', () => {
  assert.throws(() => store.validateBackup({}), /não é um backup|Formato/i);
  assert.throws(() => store.validateBackup({
    format: 'moncards-battle-backup',
    schemaVersion: 99,
    state: {}
  }), /mais recente/);
});

test('JSON corrompido no armazenamento volta como estado descartavel', () => {
  const storage = {
    getItem() { return '{corrompido'; }
  };
  const result = store.readState(storage);
  assert.equal(result.state, null);
  assert.equal(result.discardedCorruptData, true);
});

test('migra codigos de especie antigos em equipes e historico preservado', () => {
  const legacy = validRecord();
  legacy.teams[0][0].id = 'MON-001';
  legacy.input.teams[0][0].monsterId = 'MON-001';
  const result = store.migrateState({
    schemaVersion: 2,
    players: [
      { name: 'A', playerId: 'A', ids: ['MON-001'], team: [], auth: null, confirmed: false },
      { name: 'B', playerId: 'B', ids: [], team: [], auth: null, confirmed: false }
    ],
    history: [legacy]
  });
  assert.equal(result.state.players[0].ids[0], 'Ignis');
  assert.equal(result.state.history[0].teams[0][0].id, 'Ignis');
  assert.equal(result.state.history[0].input.teams[0][0].monsterId, 'Ignis');
});
