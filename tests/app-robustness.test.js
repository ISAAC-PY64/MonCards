'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'MonCards', 'app.js'), 'utf8');

function slice(startMarker, endMarker) {
  const start = app.indexOf(startMarker);
  const end = app.indexOf(endMarker, start);
  assert.notEqual(start, -1, `trecho não encontrado: ${startMarker}`);
  assert.notEqual(end, -1, `fim do trecho não encontrado: ${endMarker}`);
  return app.slice(start, end);
}

function localDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadStreak(state) {
  const context = {
    S: state,
    today: () => localDate(0),
    coinsAwarded: [],
    chestsOpened: [],
    addCoins(amount) { context.coinsAwarded.push(amount); },
    openChest(type) { context.chestsOpened.push(type); },
    log() {}
  };
  const source = `${slice('const milestones=', '\nconst chestPrices')}\n${slice('function markStudy()', '\nfunction ensureDay()')}\nthis.markStudy = markStudy;`;
  vm.runInNewContext(source, context);
  return context;
}

test('quebrar a sequência libera os marcos para serem conquistados de novo', () => {
  const state = { streak: { count: 10, lastDate: '2020-01-01', claimed: [3, 5, 7, 10] }, profile: {} };
  const context = loadStreak(state);

  context.markStudy();
  assert.equal(state.streak.count, 1);
  assert.deepEqual([...state.streak.claimed], []);

  state.streak.count = 2;
  state.streak.lastDate = localDate(-1);
  context.markStudy();
  assert.equal(state.streak.count, 3);
  assert.deepEqual([...state.streak.claimed], [3]);
  assert.deepEqual(context.coinsAwarded, [50]);
});

test('continuar a sequência não concede o mesmo marco duas vezes', () => {
  const state = { streak: { count: 2, lastDate: localDate(-1), claimed: [3] }, profile: {} };
  const context = loadStreak(state);
  context.markStudy();
  assert.equal(state.streak.count, 3);
  assert.deepEqual([...state.streak.claimed], [3]);
  assert.deepEqual(context.coinsAwarded, []);
});

test('saves antigos mantêm apenas marcos que podem pertencer à sequência atual', () => {
  const context = { chestPrices: { basico: 100, intermediario: 250, avancado: 500 }, fresh: () => ({ settings: {} }) };
  vm.runInNewContext(`${slice('function normalizeState(', '\nfunction readBackupFile(')}\nthis.normalizeState = normalizeState;`, context);
  const state = context.normalizeState({
    profile: {},
    settings: { chestPrices: {}, pity: {} },
    monsters: [],
    streak: { count: 4, lastDate: '2026-12-20', claimed: [3, 5, 7, 10] }
  });
  assert.deepEqual([...state.streak.claimed], [3]);
});

function loadProofValidator() {
  const context = {};
  vm.runInNewContext(`${slice('function validateProofShape(', '\nasync function prepareSettlement(')}\nthis.validateProofShape = validateProofShape;`, context);
  return context.validateProofShape;
}

function proof(overrides = {}) {
  return {
    protocol: 'MONCARDS-RESULT-1',
    proofId: 'proof-1',
    result: { winner: 0 },
    players: [{ playerId: 'a', amount: 10 }, { playerId: 'b', amount: 10 }],
    authorizations: [{ playerId: 'a', amount: 10, nonce: 'n1' }, { playerId: 'b', amount: 10, nonce: 'n2' }],
    ...overrides
  };
}

test('resultados de batalha válidos, com e sem aposta, são aceitos', () => {
  const validate = loadProofValidator();
  assert.doesNotThrow(() => validate(proof()));
  assert.doesNotThrow(() => validate(proof({
    players: [{ playerId: 'a', amount: 0 }, { playerId: 'b', amount: 0 }],
    authorizations: []
  })));
});

test('resultados com valores adulterados ou não numéricos são rejeitados', () => {
  const validate = loadProofValidator();
  assert.throws(() => validate(proof({
    players: [{ playerId: 'a', amount: '<img src=x onerror=alert(1)>' }, { playerId: 'b', amount: 10 }]
  })));
  assert.throws(() => validate(proof({
    players: [{ playerId: 'a', amount: 999 }, { playerId: 'b', amount: 10 }]
  })));
  assert.throws(() => validate(proof({
    players: [{ playerId: 'a', amount: 5 }, { playerId: 'b', amount: 0 }],
    authorizations: []
  })));
  assert.throws(() => validate(proof({ authorizations: [proof().authorizations[0]] })));
  assert.throws(() => validate(proof({ proofId: undefined })));
});
