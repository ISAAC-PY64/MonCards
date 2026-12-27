// Todos os números do MonCards2 que serão revisados depois ficam aqui (o mapa fica em data/region-1.json).
(function (root) {
  'use strict';

  const numbers = Object.freeze({
    energy: Object.freeze({
      // A energia é contada em pontos inteiros: 24 pontos = 1 de energia. Assim nenhum minuto se perde.
      pointsPerEnergy: 24,
      // Pontos por minuto conforme o foco já feito no dia: 6, 12 e 24 minutos por energia.
      tiers: Object.freeze([
        Object.freeze({ untilMinute: 60, points: 4 }),
        Object.freeze({ untilMinute: 120, points: 2 }),
        Object.freeze({ untilMinute: null, points: 1 })
      ])
    }),
    focus: Object.freeze({ minMinutes: 10, maxMinutes: 120, stepMinutes: 5, streakMinutes: 20, xpPerMinute: 1,
      // Ouro: `coins` a cada `coinMinutes` minutos somados no dia, só até `coinLimit` minutos.
      coins: 5, coinMinutes: 10, coinLimit: 120 }),
    demo: Object.freeze({ seconds: 10, energy: 3, xp: 10 }),
    // Treino antes da primeira luta: leva o monstro do nível 1 ao 2 (precisa de 36 XP). Uma vez só, grátis.
    training: Object.freeze({ seconds: 6, xp: 36 }),
    player: Object.freeze({
      // XP total para chegar a cada nível (posição 0 = nível 1).
      levels: Object.freeze([0, 30, 90, 140, 250, 350]),
      unlocks: Object.freeze({ effectCards: 2, secondSlot: 3, shop: 2, platinum: 4, thirdSlot: 5, freeEgg: 6 })
    }),
    rewards: Object.freeze({ fight: Object.freeze({ xp: 10 }), platinum: Object.freeze({ xp: 20, gold: 30 }) }),
    // Prêmio surpresa de cada luta normal vencida: sai um só (pesos em 100).
    prize: Object.freeze({ weights: Object.freeze({ gold: 60, curativo: 25, reviver: 10, card: 5 }), gold: Object.freeze([5, 15]) }),
    // Baú: ouro e uma carta de efeito; com pouca chance, também um monstro.
    chest: Object.freeze({ gold: Object.freeze([30, 60]), rarity: Object.freeze({ Bronze: 75, Prata: 22, Ouro: 3 }), monsterChance: 5, itemChance: 10 }),
    // Itens de uso único: um por luta, em um monstro, gasto ganhando ou perdendo.
    items: Object.freeze([
      Object.freeze({ id: 'vida', name: 'Poção de Vida', text: '+20% de vida', price: 150, bonus: Object.freeze({ hp: .2 }) }),
      Object.freeze({ id: 'forca', name: 'Tônico de Força', text: '+15% de ataque', price: 150, bonus: Object.freeze({ attack: .15 }) }),
      Object.freeze({ id: 'escudo', name: 'Escudo de Pedra', text: 'Recebe 20% menos dano', price: 150, bonus: Object.freeze({ resistance: .2 }) })
    ]),
    // Itens de cura, usados fora da luta. `heal`: parte da vida que volta; `revive`: vida de quem estava desmaiado.
    care: Object.freeze([
      Object.freeze({ id: 'curativo', name: 'Curativo', text: 'Recupera metade da vida', price: 25, heal: .5 }),
      Object.freeze({ id: 'reviver', name: 'Reviver', text: 'Um monstro desmaiado volta com metade da vida', price: 50, revive: .5 })
    ]),
    startKit: Object.freeze({ curativo: 3, reviver: 1 }),
    // Descanso durante o foco: parte da vida recuperada por minuto (120% em 10 minutos), dividida entre quem ainda descansa.
    rest: Object.freeze({ max: 3, lifePerMinute: .12 }),
    // Parte da vida que a equipe inteira recupera ao vencer uma luta do mapa, inclusive quem desmaiou.
    winHeal: .5,
    // Quantos monstros da mesma espécie podem lutar juntos.
    sameSpecies: 2,
    shopEgg: Object.freeze({ price: 100 }),
    // Repetidos, como no MonCards: vender rende ouro; usar como XP dá `baseXp` e parte do XP que a carta usada já tinha.
    repeated: Object.freeze({ gold: 50, baseXp: 400, refundShare: .5 }),
    platinumRarity: Object.freeze({ Prata: 80, Ouro: 20 }),
    // Níveis do monstro que abrem cada espaço de carta de efeito.
    cardSlotLevels: Object.freeze([5, 15, 30]),
    // Conversa entre amigos: tamanho da mensagem, quantas aparecem e o limite por minuto.
    chat: Object.freeze({ maxLength: 300, shown: 100, perMinute: 20, reportsPerDay: 5 }),
    // Torcida: frases prontas, uma por amigo por dia.
    cheers: Object.freeze([
      Object.freeze({ id: 'foco', text: 'Bora focar!', en: 'Let’s focus!' }), Object.freeze({ id: 'forca', text: 'Força nos estudos!', en: 'Keep studying strong!' }),
      Object.freeze({ id: 'sequencia', text: 'Que sequência!', en: 'What a streak!' }), Object.freeze({ id: 'parabens', text: 'Parabéns!', en: 'Congratulations!' })
    ]),
    maxMonsterLevel: 50,
    starters: Object.freeze(['Ignis', 'Aquilo', 'Sylvi']),
    // O primeiro ovo traz quem cobre a fraqueza do inicial.
    partnerOf: Object.freeze({ Ignis: 'Voltik', Aquilo: 'Terrak', Sylvi: 'Nébulo' })
  });

  root.MC2Numbers = numbers;
  if (typeof module !== 'undefined' && module.exports) module.exports = numbers;
})(typeof globalThis !== 'undefined' ? globalThis : this);
