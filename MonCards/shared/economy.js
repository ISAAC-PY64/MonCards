(function (root) {
  'use strict';

  // Regras da economia do MonCards. O servidor é a única autoridade que as aplica;
  // o site usa estes valores apenas para exibir preços e limites.
  // Alterar qualquer valor muda o jogo para todos os jogadores.
  const economy = Object.freeze({
    startingCoins: 80,
    startingItems: Object.freeze({ 'ITEM-POTION-S': 2, 'ITEM-FUSION-DUST': 3 }),
    maxLevel: 50,
    maxActiveMonsters: 3,
    slotLevels: Object.freeze([5, 15, 30]),
    study: Object.freeze({
      dailyLimitMinutes: 120,
      blockMinutes: 10,
      xpPerBlock: 10,
      coinsPerBlock: 5,
      streakMinutes: 20
    }),
    language: Object.freeze({ xpPerWord: 1, coinsPerWord: 2, dailyWords: 30 }),
    chests: Object.freeze({
      prices: Object.freeze({ basico: 100, intermediario: 250, avancado: 500 }),
      cardCount: Object.freeze({ basico: 1, intermediario: 3, avancado: 5 }),
      silverChanceIntermediario: 0.25,
      goldChanceAvancado: 0.12,
      silverChanceAvancado: 0.35,
      pity: Object.freeze({
        intermediarioSilver: 3,
        avancadoSilver: 3,
        avancadoGold: 10,
        goldStep: 0.02,
        goldCap: 0.35
      })
    }),
    fusionCost: 25,
    // Usar uma carta repetida de um monstro para dar XP a outra da mesma espécie (opcional).
    // A carta usada some; o alvo recebe baseXp + refundShare do XP que a carta usada já tinha.
    feed: Object.freeze({ baseXp: 400, refundShare: 0.5 }),
    streakMilestones: Object.freeze({
      3: { coins: 50 },
      5: { chest: 'intermediario' },
      // O ovo do Costantheon sai uma única vez por conta (eggOnce), mesmo que a sequência recomece.
      7: { chest: 'basico', egg: 'costantheon', eggOnce: true },
      10: { chest: 'intermediario' },
      14: { chest: 'avancado', cosmetic: 'streak-frame-14' },
      21: { coins: 150, chest: 'intermediario' },
      30: { chest: 'avancado', cosmetic: 'streak-title-30' },
      45: { chest: 'avancado', cosmetic: 'streak-effect-45' },
      60: { chest: 'avancado', cosmetic: 'streak-frame-60' },
      90: { chest: 'avancado', cosmetic: 'streak-aura-90' },
      100: { chest: 'avancado', cosmetic: 'streak-exclusive-100' }
    }),
    // Depois de 100 dias, a cada 30 dias de sequência.
    streakRepeat: Object.freeze({ after: 100, every: 30, reward: Object.freeze({ coins: 200, chest: 'intermediario' }) }),
    battle: Object.freeze({
      medalsForWinner: 10,
      medalsForOthers: 3,
      challengeExpiresDays: 7,
      maxOutgoingPending: 5,
      maxBet: 100000
    })
  });

  function slotsForLevel(level) {
    return economy.slotLevels.filter(threshold => level >= threshold).length;
  }

  function streakReward(count) {
    const { after, every, reward } = economy.streakRepeat;
    if (count > after && (count - after) % every === 0) return reward;
    return economy.streakMilestones[count] || null;
  }

  const api = { economy, slotsForLevel, streakReward };
  root.MonCardsEconomy = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
