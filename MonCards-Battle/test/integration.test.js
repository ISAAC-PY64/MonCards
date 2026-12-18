'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const flow = require('../shared/match-flow.js');
const store = require('../shared/data-store.js');
const betting = require('../shared/betting.js');

test('fluxo completo usa uma troca e termina no confronto unico', () => {
  const state = flow.startMatch();
  flow.afterTeamSelection(state, 0);
  assert.equal(state.step, 'p2pick');
  assert.equal(state.handoff, null);
  flow.afterTeamSelection(state, 1);
  assert.equal(state.step, 'ready');
  assert.equal(state.handoff, null);
});

test('reserva, backup e comprovante podem coexistir no mesmo estado', () => {
  const state = flow.startMatch();
  const authA = {
    protocol: 'MONCARDS-BET-1',
    playerId: 'A',
    amount: 50,
    nonce: 'nonce-A',
    createdAt: '2026-12-16T01:00:00.000Z',
    status: 'reserved',
    checksum: 'a'.repeat(64)
  };
  const authB = { ...authA, playerId: 'B', nonce: 'nonce-B', checksum: 'b'.repeat(64) };
  state.betRegistry = betting.reserveTwoPlayers(state.betRegistry, authA, authB);
  assert.equal(Object.keys(state.betRegistry.reserved).length, 2);

  const backup = store.createBackup(state);
  assert.equal(store.validateBackup(backup).schemaVersion, 3);

  const proof = betting.createProof('PROOF-1', {
    id: 'MATCH-1',
    seed: 123,
    winner: 0,
    turns: 10,
    rulesVersion: '1.0.0',
    teams: [],
    remaining: [[], []],
    log: [],
    randomDraws: []
  }, [
    { playerId: 'A', name: 'A' },
    { playerId: 'B', name: 'B' }
  ], [authA, authB], 'c'.repeat(64), '2026-12-16T01:00:00.000Z');
  state.betRegistry = betting.registerProof(state.betRegistry, proof.proofId);
  assert.ok(state.betRegistry.usedProofIds['PROOF-1']);
});

test('PWA referencia o fluxo privado, dados e apostas no cache', () => {
  const root = path.join(__dirname, '..');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(index, /shared\/match-flow\.js/);
  assert.match(index, /shared\/data-store\.js/);
  assert.match(index, /shared\/betting\.js/);
  assert.match(index, /shared\/team-transfer\.js/);
  assert.match(index, /app-ui\.js/);
  assert.match(sw, /shared\/match-flow\.js/);
  assert.match(sw, /shared\/data-store\.js/);
  assert.match(sw, /shared\/betting\.js/);
  assert.match(sw, /shared\/team-transfer\.js/);
  assert.match(sw, /app-ui\.js/);
});

test('interface do confronto possui BATTLE e nao exige confirmacoes separadas', () => {
  const root = path.join(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, />BATTLE<|BATTLE/);
  assert.doesNotMatch(app, /finalMode/);
  assert.doesNotMatch(app, /confirm1|confirm2/);
});
