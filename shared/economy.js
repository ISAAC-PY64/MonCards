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
      prices: Object.freeze({ basico: 30, intermediario: 75, avancado: 160 }),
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
    fusionCost: 10,
    // Presente temporário no Início, uma vez por conta. Desligado: null. Para ligar, use
    // Object.freeze({ id, coins }) com um `id` novo: é ele que registra quem já recebeu
    // ('moedas-2026-12', de 70 moedas, já foi usado).
    gift: null,
    // Usar uma carta repetida de um monstro para dar XP a outra da mesma espécie (opcional).
    // A carta usada some; o alvo recebe baseXp + refundShare do XP que a carta usada já tinha.
    feed: Object.freeze({ baseXp: 400, refundShare: 0.5 }),
    // Moedas por carta de monstro repetida trocada na Loja (monster.sellRepeated).
    repeatedMonsterCoins: 50,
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
    // Amizades: limite de amigos e de convites enviados aguardando resposta.
    friends: Object.freeze({ max: 100, maxPending: 30 }),
    battle: Object.freeze({
      // Mínimo de monstros ativos para batalhar. Temporário: 2; o normal é 3. Com equipes de
      // tamanhos diferentes, a maior luta sem o último monstro (MonCardsGame.evenTeams).
      minTeam: 2,
      medalsForWinner: 10,
      medalsForOthers: 3,
      challengeExpiresDays: 7,
      maxOutgoingPending: 5,
      maxBet: 50
    }),
    // O que cada missão concluída dá além dos Brilhos (brilhos.missions). O baú abre na hora.
    missionRewards: Object.freeze({
      daily: Object.freeze({ coins: 20 }),
      weekly: Object.freeze({ coins: 50 }),
      monthly: Object.freeze({ coins: 80, chest: 'intermediario' })
    }),
    // Brilhos: segunda moeda, para enfeites. Nunca vira moeda comum. Cada enfeite comprado (mesmo
    // guardado) dá um pouco mais de XP de estudo aos monstros ativos, até o limite.
    brilhos: Object.freeze({
      perStudyBlock: 1,
      missions: Object.freeze({ daily: 3, weekly: 10, monthly: 25 }),
      missionClaimDays: 7, // dias para receber depois que a missão termina
      shineCost: 60, // brilho holográfico numa carta de monstro
      ornamentXpPercent: 2,
      ornamentXpMaxPercent: 15,
      ornaments: Object.freeze([
        Object.freeze({ id: 'santuario-flores', name: 'Canteiro de flores', price: 20 }),
        Object.freeze({ id: 'santuario-cogumelos', name: 'Cogumelos', price: 30 }),
        Object.freeze({ id: 'santuario-cristais', name: 'Cristais', price: 60 }),
        Object.freeze({ id: 'santuario-fogueira', name: 'Fogueira', price: 80 }),
        Object.freeze({ id: 'santuario-cerejeira', name: 'Cerejeira', price: 100 }),
        Object.freeze({ id: 'santuario-fonte', name: 'Fonte', price: 150 })
      ])
    }),
    // Batalha ranqueada (shared/ranking.js): sem aposta, moedas nem medalhas; só troféus.
    ranked: Object.freeze({
      freeBattlesPerDay: 5,
      studyMinutesPerExtra: 20, // +1 batalha a cada 20 min de estudo geral no dia
      winTrophies: 30,
      lossTrophies: 20,
      winRange: Object.freeze([15, 45]),
      lossRange: Object.freeze([10, 30]),
      // Personagens do jogo (data/characters.json) só são sorteados a até esta distância em troféus.
      characterRange: 150,
      softResetAbove: 1000,
      leagues: Object.freeze([
        Object.freeze({ id: 'madeira', name: 'Madeira', min: 0 }),
        Object.freeze({ id: 'bronze', name: 'Bronze', min: 300 }),
        Object.freeze({ id: 'prata', name: 'Prata', min: 600 }),
        Object.freeze({ id: 'ouro', name: 'Ouro', min: 1000 }),
        Object.freeze({ id: 'diamante', name: 'Diamante', min: 1400 }),
        Object.freeze({ id: 'mestre', name: 'Mestre', min: 1800 })
      ])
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

  // Bônus do santuário, em % do XP de estudo dos monstros.
  function sanctuaryXpPercent(profile) {
    const owned = Array.isArray(profile?.cosmetics) ? profile.cosmetics : [];
    const { ornaments, ornamentXpPercent, ornamentXpMaxPercent } = economy.brilhos;
    return Math.min(ornamentXpMaxPercent, ornaments.filter(item => owned.includes(item.id)).length * ornamentXpPercent);
  }

  const api = { economy, slotsForLevel, streakReward, sanctuaryXpPercent };
  root.MonCardsEconomy = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
