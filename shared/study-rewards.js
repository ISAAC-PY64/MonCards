(function (root) {
  'use strict';

  function calculateStudyReward(elapsedMilliseconds, dailyMinutes, dailyLimit = 120) {
    if (!Number.isFinite(elapsedMilliseconds) || elapsedMilliseconds < 0 ||
      !Number.isFinite(dailyMinutes) || dailyMinutes < 0 ||
      !Number.isSafeInteger(dailyLimit) || dailyLimit < 0) {
      throw new Error('Dados inválidos para calcular as recompensas do estudo.');
    }

    const elapsedMinutes = Math.floor(elapsedMilliseconds / 60000);
    const creditedMinutes = Math.min(elapsedMinutes, Math.max(0, dailyLimit - dailyMinutes));
    const blocks = Math.floor((dailyMinutes + creditedMinutes) / 10) -
      Math.floor(dailyMinutes / 10);

    return {
      elapsedMinutes,
      creditedMinutes,
      blocks,
      xp: blocks * 10,
      coins: blocks * 5
    };
  }

  function settleStudySession(state, elapsedMilliseconds, distributeMonsterXp) {
    if (!state?.daily || !state.profile || !Array.isArray(state.monsters)) {
      throw new Error('Dados inválidos para registrar a sessão de estudo.');
    }

    const reward = calculateStudyReward(elapsedMilliseconds, state.daily.generalMinutes);
    const distributedXp = reward.xp && typeof distributeMonsterXp === 'function'
      ? distributeMonsterXp(reward.xp)
      : 0;
    if (!Number.isSafeInteger(distributedXp) || distributedXp < 0 || distributedXp > reward.xp) {
      throw new Error('A distribuição de XP da sessão retornou um valor inválido.');
    }

    state.daily.generalMinutes += reward.creditedMinutes;
    state.daily.generalXp += reward.xp;
    state.daily.coins = (state.daily.coins || 0) + reward.coins;
    state.totalMinutes = (state.totalMinutes || 0) + reward.elapsedMinutes;
    state.totalXp = (state.totalXp || 0) + reward.xp;
    state.profile.coins += reward.coins;

    return { ...reward, distributedXp };
  }

  const api = { calculateStudyReward, settleStudySession };
  root.MonCardsStudyRewards = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
