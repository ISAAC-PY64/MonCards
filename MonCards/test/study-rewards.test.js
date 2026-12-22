'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const studyRewards = require('../shared/study-rewards.js');
const progression = require('../../shared/progression.js');
const engine = require('../../shared/engine.js');

function stateWithNoEligibleMonsters() {
  return {
    profile: { coins: 80 },
    monsters: [{ monsterId: 'Ignis', level: 50, xp: 0, active: true }],
    totalMinutes: 0,
    totalXp: 0,
    daily: { generalMinutes: 0, generalXp: 0, coins: 0 }
  };
}

test('uma sessão de 11 minutos sempre concede XP e moedas, mesmo sem monstros elegíveis', () => {
  const state = stateWithNoEligibleMonsters();
  const reward = studyRewards.settleStudySession(state, 11 * 60000, amount =>
    progression.distributeXP(state.monsters, amount, engine.xpForNext).awarded
  );

  assert.equal(reward.elapsedMinutes, 11);
  assert.equal(reward.creditedMinutes, 11);
  assert.equal(reward.blocks, 1);
  assert.equal(reward.xp, 10);
  assert.equal(reward.coins, 5);
  assert.equal(reward.distributedXp, 0);
  assert.equal(state.totalXp, 10);
  assert.equal(state.daily.generalXp, 10);
  assert.equal(state.profile.coins, 85);
  assert.equal(state.daily.coins, 5);
  assert.equal(state.totalMinutes, 11);
});

test('recompensas incluem o bloco completado ao cruzar 10 minutos e respeitam o limite diário', () => {
  const state = stateWithNoEligibleMonsters();
  state.daily.generalMinutes = 115;

  const partialBlock = studyRewards.settleStudySession(state, 11 * 60000, () => 0);
  assert.equal(partialBlock.creditedMinutes, 5);
  assert.equal(partialBlock.blocks, 1);
  assert.equal(state.daily.generalMinutes, 120);

  const capped = studyRewards.settleStudySession(state, 11 * 60000, () => 0);
  assert.equal(capped.creditedMinutes, 0);
  assert.equal(capped.xp, 0);
  assert.equal(capped.coins, 0);
});

test('uma sessão abaixo de 10 minutos não concede bloco parcial', () => {
  const reward = studyRewards.calculateStudyReward(9 * 60000, 0);
  assert.equal(reward.blocks, 0);
  assert.equal(reward.xp, 0);
  assert.equal(reward.coins, 0);
});

test('rejeita sessões ou distribuição de XP inválidas', () => {
  assert.throws(() => studyRewards.calculateStudyReward(-1, 0), /Dados inválidos/);
  assert.throws(() => studyRewards.settleStudySession(stateWithNoEligibleMonsters(), 600000, () => 11),
    /distribuição de XP.*inválido/);
});
