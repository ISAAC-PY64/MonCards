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
      coins: 5, coinMinutes: 10, coinLimit: 120,
      // Brilhos: do mesmo jeito, 1 a cada 20 minutos somados no dia.
      brilhos: 1, brilhoMinutes: 20 }),
    demo: Object.freeze({ seconds: 10, energy: 3, xp: 10 }),
    // Treino antes da primeira luta: leva o monstro do nível 1 ao 2 (precisa de 36 XP). Uma vez só, grátis.
    training: Object.freeze({ seconds: 6, xp: 36 }),
    player: Object.freeze({
      // XP total para chegar a cada nível (posição 0 = nível 1).
      levels: Object.freeze([0, 30, 90, 140, 250, 350]),
      unlocks: Object.freeze({ effectCards: 2, secondSlot: 3, shop: 2, platinum: 4, thirdSlot: 5, freeEgg: 6 })
    }),
    // `cupWin`: cada vitória do torneio antes da final, que tem o prêmio próprio.
    rewards: Object.freeze({ fight: Object.freeze({ xp: 10 }), cupWin: Object.freeze({ xp: 10 }), platinum: Object.freeze({ xp: 20, gold: 30, brilhos: 3 }),
      // 1 Brilho a cada 2 lutas normais vencidas. Torneio e chefes: `reward.brilhos` em data/region-1.json.
      winsPerBrilho: 2 }),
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
    rest: Object.freeze({ lifePerMinute: .12 }),
    // Parte da vida que a equipe inteira recupera ao vencer uma luta do mapa, inclusive quem desmaiou.
    winHeal: .5,
    // Quantos monstros da mesma espécie podem lutar juntos.
    sameSpecies: 2,
    shopEgg: Object.freeze({ price: 100 }),
    // Repetidos, como no MonCards: vender rende ouro; usar como XP dá `baseXp` e parte do XP que a carta usada já tinha.
    // Agradecimento do dono a quem já jogava na mudança de visual de 29/12/2026: uma vez por conta criada antes de `before`.
    // Presente de Ano Novo do dono, uma vez por conta, do primeiro ao último dia no calendário de cada pessoa.
    newYear: Object.freeze({ id: 'ano-novo-2027', gold: 100, brilhos: 10, from: '2027-01-01', until: '2027-01-31' }),
    // Ovo especial: uma vez por conta, no primeiro dia em que a sequência estiver em `streak` ou mais. A tela não diz quem vem nele.
    specialEgg: Object.freeze({ streak: 5, monster: 'Costantheon' }),
    thanks: Object.freeze({ id: 'obrigado-2026-12', gold: 50, before: Date.UTC(2026, 11, 31) }),
    themes: Object.freeze(['azul', 'claro2', 'cinza']),
    repeated: Object.freeze({ gold: 50, baseXp: 400, refundShare: .5 }),
    // Brilhos só compram aparência: nada aqui muda as lutas.
    // Capas do perfil (monstro:carta). A do primeiro monstro é grátis. Ganhar um monstro libera a compra da capa dele. Com
    // `winChance`% por vitória no mapa (sempre no chefe e na final do torneio), a pessoa ganha de graça uma das que não tem.
    covers: Object.freeze({ price: 20, winChance: 5, list: Object.freeze([
      'Ignis:1', 'Ignis:2', 'Ignis:3', 'Aquilo:1', 'Aquilo:2', 'Aquilo:3', 'Sylvi:1', 'Sylvi:2', 'Sylvi:3',
      'Magmor:2', 'Nébulo:3', 'Bronti:3', 'Voltik:3', 'Zaptor:2', 'Terrak:1', 'Granito:2', 'Glacius:2', 'Cryon:3', 'Polektor:2'
    ]) }),
    // Protetor de Sequência: gasto sozinho num dia sem foco. O dia não conta, mas a sequência continua.
    freeze: Object.freeze({ price: 50, max: 2, start: 1 }),
    // Prêmios da sequência; depois do último marco, `after.prize` a cada `after.every` dias. Molduras: uma vez por conta.
    streak: Object.freeze({
      milestones: Object.freeze({
        3: Object.freeze({ brilhos: 3, item: 'curativo' }), 7: Object.freeze({ brilhos: 20, gold: 50 }), 14: Object.freeze({ egg: true }),
        21: Object.freeze({ brilhos: 10, chest: true }), 30: Object.freeze({ brilhos: 30, egg: true, frame: 'prata' }),
        60: Object.freeze({ brilhos: 40, egg: true, chest: true }), 100: Object.freeze({ brilhos: 100, frame: 'ouro' })
      }),
      after: Object.freeze({ every: 30, prize: Object.freeze({ brilhos: 40, egg: true }) })
    }),
    // Prêmios das missões (rules/goals.js).
    missions: Object.freeze({ day: Object.freeze({ gold: 10, brilhos: 1 }), week: Object.freeze({ brilhos: 5 }), month: Object.freeze({ brilhos: 15, chest: true }) }),
    platinumRarity: Object.freeze({ Prata: 80, Ouro: 20 }),
    // Níveis do monstro que abrem cada espaço de carta de efeito.
    cardSlotLevels: Object.freeze([5, 15, 30]),
    // Conversa entre amigos: tamanho da mensagem, quantas aparecem e o limite por minuto.
    chat: Object.freeze({ maxLength: 300, shown: 100, perMinute: 20, reportsPerDay: 5 }),
    // Online para os amigos: sinal a cada `beatSeconds`; sem sinal por `onlineSeconds`, saiu; sem toque por `idleMinutes`, também.
    presence: Object.freeze({ beatSeconds: 45, onlineSeconds: 110, idleMinutes: 5 }),
    // Sequência em dupla: quantos amigos cada pessoa pode ter com a sequência ativa ao mesmo tempo (pedido do dono).
    duo: Object.freeze({ max: 3 }),
    // Torcida: frases prontas, uma por amigo por dia.
    // Duelos ao vivo entre amigos: modos, quanto o convite espera e por quanto tempo o resultado ainda entra no placar.
    live: Object.freeze({ modes: Object.freeze(['equipe', 'cristais', 'cadeia']), waitSeconds: 180, resultMinutes: 180 }),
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
