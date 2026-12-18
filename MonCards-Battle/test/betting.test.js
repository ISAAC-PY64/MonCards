'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const betting = require('../shared/betting.js');

function auth(playerId, nonce, amount = 100) {
  return {
    protocol: 'MONCARDS-BET-1',
    playerId,
    amount,
    nonce,
    createdAt: '2026-12-16T01:00:00.000Z',
    status: 'reserved',
    checksum: 'a'.repeat(64)
  };
}

test('autoriza reserva individual valida e impede nonce reutilizado', () => {
  let registry = betting.createRegistry();
  registry = betting.registerReservation(registry, auth('A', 'nonce-a'));
  assert.equal(registry.reserved['nonce-a'].playerId, 'A');
  assert.throws(() => betting.registerReservation(registry, auth('B', 'nonce-a')), /já foi utilizada/);
});

test('duas reservas exigem jogadores diferentes', () => {
  const registry = betting.createRegistry();
  assert.throws(() => betting.reserveTwoPlayers(registry, auth('A', '1'), auth('A', '2')), /diferentes/);
  const reserved = betting.reserveTwoPlayers(registry, auth('A', '1'), auth('B', '2'));
  assert.equal(Object.keys(reserved.reserved).length, 2);
});

test('liquidacao de vencedor credita vencedor e debita perdedor', () => {
  const settlement = betting.settlementFor(
    { winner: 0 },
    [auth('A', '1', 100), auth('B', '2', 75)]
  );
  assert.equal(settlement.mode, 'payout');
  assert.equal(settlement.total, 175);
  assert.equal(settlement.transfers[0].amount, 175);
  assert.equal(settlement.transfers[1].action, 'debit');
});

test('empate devolve a reserva de cada jogador', () => {
  const settlement = betting.settlementFor(
    { winner: null },
    [auth('A', '1', 100), auth('B', '2', 75)]
  );
  assert.equal(settlement.mode, 'draw');
  assert.equal(settlement.transfers.length, 2);
  assert.ok(settlement.transfers.every(item => item.action === 'refund'));
});

test('comprovante unico impede reutilizacao local', () => {
  const result = {
    id: 'MATCH-ABC',
    seed: 123,
    winner: 0,
    turns: 20,
    rulesVersion: '1.0.0',
    teams: [],
    remaining: [[], []],
    log: [],
    randomDraws: []
  };
  const proof = betting.createProof('PROOF-1', result, [
    { playerId: 'A', name: 'A' },
    { playerId: 'B', name: 'B' }
  ], [auth('A', '1'), auth('B', '2')], 'b'.repeat(64), '2026-12-16T01:00:00.000Z');
  assert.equal(proof.protocol, 'MONCARDS-RESULT-1');

  let registry = betting.registerProof(betting.createRegistry(), proof.proofId);
  assert.throws(() => betting.registerProof(registry, proof.proofId), /já foi exportado/);
  assert.throws(() => betting.registerImportedProof(registry, proof), /já foi importado/);
});

test('comprovante rejeitado por formato ou checksum invalido', () => {
  assert.throws(() => betting.validateProofShape({}), /ausente|Protocolo/);
  assert.throws(() => betting.validateProofShape({
    protocol: 'MONCARDS-RESULT-1',
    proofId: 'PROOF-1',
    createdAt: '2026-12-16',
    players: [{}, {}],
    result: { seed: 1, winner: null },
    resultChecksum: 'invalid'
  }), /Checksum/);
});
