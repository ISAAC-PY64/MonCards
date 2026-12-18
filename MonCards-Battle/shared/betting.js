(function (root) {
  'use strict';

  function createRegistry() {
    return { reserved: {}, usedProofIds: {}, usedAuthNonces: {} };
  }

  function normalizeRegistry(registry) {
    if (!registry || typeof registry !== 'object') return createRegistry();
    return {
      reserved: registry.reserved && typeof registry.reserved === 'object' ? registry.reserved : {},
      usedProofIds: registry.usedProofIds && typeof registry.usedProofIds === 'object' ? registry.usedProofIds : {},
      usedAuthNonces: registry.usedAuthNonces && typeof registry.usedAuthNonces === 'object' ? registry.usedAuthNonces : {}
    };
  }

  function validateAuthorizationShape(auth) {
    if (!auth || typeof auth !== 'object') throw Error('Autorização de aposta ausente.');
    if (auth.protocol !== 'MONCARDS-BET-1') throw Error('Protocolo de autorização não reconhecido.');
    if (auth.status !== 'reserved') throw Error('A autorização não está reservada.');
    if (typeof auth.playerId !== 'string' || !auth.playerId.trim()) throw Error('Identificador do jogador ausente.');
    if (!Number.isSafeInteger(auth.amount) || auth.amount < 1) throw Error('Valor da aposta inválido.');
    if (typeof auth.nonce !== 'string' || !auth.nonce.trim()) throw Error('Nonce da reserva ausente.');
    if (typeof auth.createdAt !== 'string') throw Error('Data da reserva ausente.');
    if (typeof auth.checksum !== 'string' || !/^([a-fA-F0-9]{64})$/.test(auth.checksum)) throw Error('Checksum da autorização inválido.');
  }

  function registerReservation(registry, auth) {
    validateAuthorizationShape(auth);
    const safe = normalizeRegistry(registry);
    if (safe.usedAuthNonces[auth.nonce]) throw Error('Esta autorização já foi utilizada localmente.');
    if (safe.reserved[auth.nonce]) throw Error('Esta reserva já está registrada localmente.');

    safe.reserved[auth.nonce] = {
      nonce: auth.nonce,
      playerId: auth.playerId,
      amount: auth.amount,
      createdAt: auth.createdAt,
      status: 'reserved'
    };
    safe.usedAuthNonces[auth.nonce] = auth.createdAt;
    return safe;
  }

  function releaseReservation(registry, auth) {
    const safe = normalizeRegistry(registry);
    if (auth && auth.nonce) delete safe.reserved[auth.nonce];
    return safe;
  }

  function reserveTwoPlayers(registry, playerA, playerB) {
    let safe = normalizeRegistry(registry);
    if (!playerA || !playerB) return safe;
    if (playerA.playerId === playerB.playerId) throw Error('As autorizações devem pertencer a jogadores diferentes.');
    safe = registerReservation(safe, playerA);
    safe = registerReservation(safe, playerB);
    return safe;
  }

  function settlementFor(result, authorizations) {
    if (!authorizations || authorizations.length === 0) {
      return { mode: 'none', winner: result.winner, total: 0, transfers: [] };
    }
    if (authorizations.length !== 2) throw Error('A liquidação exige duas autorizações ou nenhuma.');

    if (result.winner === null) {
      return {
        mode: 'draw',
        winner: null,
        total: 0,
        transfers: authorizations.map(auth => ({ playerId: auth.playerId, amount: auth.amount, action: 'refund' }))
      };
    }

    const winnerPlayerId = authorizations[result.winner]?.playerId;
    const loser = authorizations[1 - result.winner];
    const winner = authorizations[result.winner];
    if (!winner || !loser) throw Error('Jogadores da aposta não correspondem ao resultado.');
    return {
      mode: 'payout',
      winner: result.winner,
      winnerPlayerId,
      total: winner.amount + loser.amount,
      transfers: [
        { playerId: winner.playerId, amount: winner.amount + loser.amount, action: 'credit' },
        { playerId: loser.playerId, amount: loser.amount, action: 'debit' }
      ]
    };
  }

  function createProof(proofId, result, players, authorizations, resultChecksum, createdAt) {
    const resultPayload = {
      matchId: result.id,
      seed: result.seed,
      winner: result.winner,
      turns: result.turns,
      rulesVersion: result.rulesVersion,
      teams: result.teams,
      remaining: result.remaining,
      log: result.log,
      randomDraws: result.randomDraws
    };
    const safeAuthorizations = authorizations || [];
    return {
      protocol: 'MONCARDS-RESULT-1',
      proofId,
      createdAt,
      players: players.map((player, index) => ({
        playerId: player.playerId,
        name: player.name,
        amount: safeAuthorizations[index]?.amount || 0
      })),
      authorizations: safeAuthorizations,
      settlement: settlementFor(result, safeAuthorizations),
      result: resultPayload,
      resultChecksum
    };
  }

  function registerProof(registry, proofId) {
    const safe = normalizeRegistry(registry);
    if (!proofId || typeof proofId !== 'string') throw Error('Identificador do comprovante ausente.');
    if (safe.usedProofIds[proofId]) throw Error('Este comprovante já foi exportado localmente.');
    safe.usedProofIds[proofId] = new Date().toISOString();
    return safe;
  }

  function validateProofShape(proof) {
    if (!proof || typeof proof !== 'object') throw Error('Comprovante ausente.');
    if (proof.protocol !== 'MONCARDS-RESULT-1') throw Error('Protocolo de comprovante não reconhecido.');
    if (typeof proof.proofId !== 'string' || proof.proofId.length < 3) throw Error('Identificador do comprovante inválido.');
    if (typeof proof.createdAt !== 'string') throw Error('Data do comprovante inválida.');
    if (!Array.isArray(proof.players) || proof.players.length !== 2) throw Error('Jogadores do comprovante inválidos.');
    if (!proof.result || typeof proof.result !== 'object') throw Error('Resultado do comprovante ausente.');
    if (!Number.isSafeInteger(proof.result.seed)) throw Error('Semente do comprovante inválida.');
    if (![0, 1, null].includes(proof.result.winner)) throw Error('Vencedor do comprovante inválido.');
    if (typeof proof.resultChecksum !== 'string' || !/^([a-fA-F0-9]{64})$/.test(proof.resultChecksum)) throw Error('Checksum do resultado inválido.');
  }

  function registerImportedProof(registry, proof) {
    validateProofShape(proof);
    const safe = normalizeRegistry(registry);
    if (safe.usedProofIds[proof.proofId]) throw Error('Este comprovante já foi importado ou exportado localmente.');
    safe.usedProofIds[proof.proofId] = proof.createdAt;
    return safe;
  }

  const api = {
    createRegistry,
    normalizeRegistry,
    validateAuthorizationShape,
    registerReservation,
    reserveTwoPlayers,
    releaseReservation,
    settlementFor,
    createProof,
    registerProof,
    validateProofShape,
    registerImportedProof
  };

  root.MonCardsBetting = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
