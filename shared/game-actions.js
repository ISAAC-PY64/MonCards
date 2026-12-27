(function (root) {
  'use strict';

  // Regras do jogo como funções puras sobre o estado de UM jogador.
  // Usadas pelo servidor (Edge Function) e pelo modo local de desenvolvimento.
  // Dependências (carregadas antes deste arquivo): MonCardsEconomy, MonCardsEngine,
  // MonCardsProgression, MonCardsStudyRewards, MonCardsIdentity, MonCardsDiscovery,
  // MonCardsNotifications (só para settings.notifications).

  const SCHEMA = 'moncards-online-1';
  const dep = name => {
    const value = root[name];
    if (!value) throw Error(`Módulo ${name} não carregado.`);
    return value;
  };
  const rules = () => dep('MonCardsEconomy').economy;

  class GameError extends Error {
    constructor(message, code = 'invalid') {
      super(message);
      this.name = 'GameError';
      this.code = code;
    }
  }
  const fail = message => { throw new GameError(message); };

  const TIME_ZONE_COOLDOWN = 3 * 86400000;
  // Duração máxima que o jogador pode escolher para uma sessão de estudo (study.start).
  const STUDY_TARGET_MAX_MINUTES = 240;

  function emptyDaily(date) {
    return { date, generalMinutes: 0, generalXp: 0, languageWords: [], languageXp: 0, coins: 0, rankedUsed: 0 };
  }

  function createInitialState(ctx, { timeZone }) {
    const pool = ctx.catalogs.discovery.starterPool;
    if (!Array.isArray(pool) || !pool.length) fail('Grupo inicial de espécies ausente.');
    const identity = dep('MonCardsIdentity');
    const starter = pool[ctx.randomInt(pool.length)];
    const starterDefinition = ctx.catalogs.monsters.find(monster => monster.id === starter);
    return {
      schema: SCHEMA,
      timeZone,
      // Última troca de fuso (settings.timeZone). Estados antigos sem o campo: nunca trocaram.
      timeZoneChangedAt: null,
      profile: { coins: rules().startingCoins, brilhos: 0, medals: 0, cosmetics: [], equippedCosmetic: null },
      monsters: [{
        id: starter,
        monsterId: starter,
        instanceId: identity.createInstanceId(),
        variant: dep('MonCardsDiscovery').chooseVariant([], starterDefinition, ctx.randomInt),
        individualModifiers: identity.generateIndividualModifiers(),
        level: 1,
        xp: 0,
        active: true,
        images: null,
        equipment: []
      }],
      discoveredSpecies: [starter],
      eggs: { basic: 0 },
      // Recompensas que só podem ser recebidas uma vez por conta (ex.: 'egg:costantheon').
      rewardsGranted: [],
      discoveryHistory: [],
      pendingDiscovery: null,
      collection: [],
      items: { ...rules().startingItems },
      totalXp: 0,
      totalMinutes: 0,
      activeStudySession: null,
      completedStudySessions: [],
      daily: emptyDaily(ctx.today),
      // O que foi feito em cada dia (missões semanais e mensais): { 'AAAA-MM-DD': { minutes, reviews, words } }.
      // Estados antigos sem o campo começam vazios. Guarda só os últimos DAY_LOG_DAYS dias.
      dayLog: {},
      // Troféus e temporada (shared/ranking.js). null = nunca disputou o ranking.
      ranked: null,
      // Missões cujos Brilhos já foram recebidos e enfeites à mostra no santuário (os comprados
      // ficam em profile.cosmetics). Estados antigos sem os campos: nenhum.
      missionsClaimed: [],
      sanctuary: { shown: [] },
      sanctuaryXpRest: 0,
      streak: { count: 0, lastDate: null, claimed: [] },
      pity: { intermediario: 0, avancadoSilver: 0, avancadoGold: 0 },
      settings: {}
    };
  }

  // ---------- auxiliares ----------

  const speciesOf = monster => monster.monsterId || monster.id;
  const definitionOf = (ctx, monster) => ctx.catalogs.monsters.find(item => item.id === speciesOf(monster));
  const cardOf = (ctx, id) => ctx.catalogs.cards.find(card => card.id === id);
  const monsterName = (ctx, monster) => definitionOf(ctx, monster)?.name || speciesOf(monster);

  function findMonster(state, instanceId) {
    const monster = state.monsters.find(item => item.instanceId === instanceId);
    if (!monster) fail('Monstro não encontrado.');
    return monster;
  }

  const DAY_LOG_DAYS = 62;

  // Soma uma quantidade no registro do dia de hoje.
  function logDay(state, ctx, field, amount) {
    if (!amount) return;
    const log = state.dayLog && typeof state.dayLog === 'object' && !Array.isArray(state.dayLog) ? state.dayLog : {};
    const day = log[ctx.today] && typeof log[ctx.today] === 'object' ? log[ctx.today] : {};
    day[field] = (Number(day[field]) || 0) + amount;
    log[ctx.today] = day;
    const dates = Object.keys(log).sort();
    for (const date of dates.slice(0, Math.max(0, dates.length - DAY_LOG_DAYS))) delete log[date];
    state.dayLog = log;
  }

  // Só começa um dia novo quando a data avança. Depois de trocar para um fuso a oeste, a data
  // local pode "voltar" um dia: o dia já registrado continua valendo, sem zerar os limites.
  function resetDaily(state, ctx) {
    if (!state.daily || typeof state.daily.date !== 'string' || state.daily.date < ctx.today) state.daily = emptyDaily(ctx.today);
  }

  // A sequência continua viva se o último estudo foi ontem, hoje ou (depois de mudar para um fuso
  // a oeste) numa data local que ainda está "à frente".
  const streakAlive = (streak, ctx) => typeof streak?.lastDate === 'string' && streak.lastDate >= ctx.yesterday;

  function spendCoins(state, amount, message = 'Moedas insuficientes.') {
    if (!Number.isSafeInteger(amount) || amount < 0) fail('Valor inválido.');
    if (state.profile.coins < amount) fail(message);
    state.profile.coins -= amount;
  }

  function addCoins(state, amount, why, events) {
    state.profile.coins += amount;
    state.daily.coins += amount;
    events.push({ title: 'Moedas', detail: `+${amount} — ${why}` });
  }

  const brilhosOf = state => Math.max(0, Number(state.profile.brilhos) || 0);

  function addBrilhos(state, amount, why, events) {
    if (!amount) return;
    state.profile.brilhos = brilhosOf(state) + amount;
    events.push({ title: 'Brilhos', detail: `+${amount} — ${why}` });
  }

  function spendBrilhos(state, amount) {
    if (brilhosOf(state) < amount) fail('Brilhos insuficientes.');
    state.profile.brilhos = brilhosOf(state) - amount;
  }

  function ornamentOf(id) {
    const ornament = rules().brilhos.ornaments.find(item => item.id === id);
    if (!ornament) fail('Enfeite desconhecido.');
    return ornament;
  }

  // Recebe os Brilhos das missões concluídas (ctx.challenges conta as batalhas entre jogadores).
  function claimMissions(state, ctx, events) {
    const missions = dep('MonCardsMissions').claimable(ctx.catalogs.missions, state, ctx, rules());
    const total = { brilhos: 0, coins: 0, cards: [] };
    for (const { mission, brilhos, coins, chest } of missions) {
      const why = `Missão: ${mission.title}`;
      addBrilhos(state, brilhos, why, events);
      if (coins) addCoins(state, coins, why, events);
      if (chest) total.cards.push(...openChest(state, chest, ctx, events, { free: true }));
      total.brilhos += brilhos;
      total.coins += coins;
    }
    state.missionsClaimed = [...(state.missionsClaimed || []), ...missions.map(item => item.mission.id)].slice(-300);
    return { ...total, missions: missions.length };
  }

  // XP de estudo para os monstros ativos, com o bônus do santuário. O bônus é só deles: `awarded`
  // continua sendo o XP do jogador. As frações ficam em state.sanctuaryXpRest (centésimos de XP),
  // para 2% de 10 XP não se perderem no arredondamento.
  function distributeXp(state, amount, ctx, events) {
    const xpForNext = dep('MonCardsEngine').xpForNext;
    if (!amount || !state.monsters.some(monster => monster.active && monster.level < rules().maxLevel)) return { awarded: 0, bonus: 0 };
    const rest = Number.isSafeInteger(state.sanctuaryXpRest) && state.sanctuaryXpRest > 0 ? state.sanctuaryXpRest : 0;
    const hundredths = amount * dep('MonCardsEconomy').sanctuaryXpPercent(state.profile) + rest;
    const bonus = Math.floor(hundredths / 100);
    state.sanctuaryXpRest = hundredths % 100;
    const result = dep('MonCardsProgression').distributeXP(state.monsters, amount + bonus, xpForNext);
    levelUpEvents(state, ctx, result.levelUps, events, 'Progressão por estudo');
    return { awarded: amount, bonus };
  }

  // XP que uma carta repetida rende ao ser usada em outra da mesma espécie.
  function feedXpOf(monster) {
    const feed = rules().feed;
    const invested = dep('MonCardsProgression').totalXP(monster, dep('MonCardsEngine').xpForNext);
    return feed.baseXp + Math.floor(invested * feed.refundShare);
  }

  function levelUpEvents(state, ctx, levelUps, events, why) {
    const engine = dep('MonCardsEngine');
    for (const levelUp of levelUps) {
      const monster = state.monsters.find(item => item.instanceId === levelUp.instanceId);
      events.push({ title: `${monsterName(ctx, monster)} alcançou nível ${levelUp.level}`, detail: why });
      const stage = engine.stageForLevel(levelUp.level);
      if (stage.minLevel === levelUp.level && levelUp.level > 1) {
        events.push({ title: `${monsterName(ctx, monster)} evoluiu para o estágio ${stage.name}`, detail: `Atributos ${Math.round((stage.statMultiplier - 1) * 100)}% maiores que no estágio inicial` });
      }
    }
  }

  // ---------- baús ----------

  function openChest(state, type, ctx, events, { free = false } = {}) {
    const chests = rules().chests;
    if (!(type in chests.prices)) fail('Tipo de baú desconhecido.');
    if (!free) spendCoins(state, chests.prices[type]);
    const pity = chests.pity;
    state.pity = state.pity || { intermediario: 0, avancadoSilver: 0, avancadoGold: 0 };
    const forceGold = type === 'avancado' && state.pity.avancadoGold + 1 >= pity.avancadoGold;
    const goldChance = Math.min(pity.goldCap, chests.goldChanceAvancado + state.pity.avancadoGold * pity.goldStep);
    const forceSilver = (type === 'intermediario' && state.pity.intermediario + 1 >= pity.intermediarioSilver) ||
      (type === 'avancado' && state.pity.avancadoSilver + 1 >= pity.avancadoSilver);
    let gotSilver = false;
    let gotGold = false;
    const won = [];
    for (let i = 0; i < chests.cardCount[type]; i++) {
      let rarity = 'Bronze';
      const r = ctx.random();
      if (i === 0 && forceGold) rarity = 'Ouro';
      else if (i === 0 && forceSilver) rarity = 'Prata';
      else if (type === 'intermediario' && r < chests.silverChanceIntermediario) rarity = 'Prata';
      if (type === 'avancado' && rarity === 'Bronze') {
        if (r < goldChance) rarity = 'Ouro';
        else if (r < goldChance + chests.silverChanceAvancado) rarity = 'Prata';
      }
      if (rarity === 'Prata') gotSilver = true;
      if (rarity === 'Ouro') gotGold = true;
      const pool = ctx.catalogs.cards.filter(card => card.rarity === rarity);
      if (!pool.length) fail(`Não há cartas ${rarity} no catálogo.`);
      const card = pool[ctx.randomInt(pool.length)];
      state.collection.push(card.id);
      won.push(card.id);
    }
    if (type === 'intermediario') state.pity.intermediario = gotSilver ? 0 : state.pity.intermediario + 1;
    if (type === 'avancado') {
      state.pity.avancadoSilver = gotSilver || gotGold ? 0 : state.pity.avancadoSilver + 1;
      state.pity.avancadoGold = gotGold ? 0 : state.pity.avancadoGold + 1;
    }
    const protection = forceGold ? ' · proteção Ouro aplicada' : forceSilver ? ' · proteção Prata aplicada' : '';
    events.push({
      title: free ? 'Baú de recompensa aberto' : 'Baú aberto',
      detail: `${type}: ${won.map(id => cardOf(ctx, id).name).join(', ')}${protection}`
    });
    return won;
  }

  // O presente ligado agora que a conta ainda não recebeu, ou null (o site usa para mostrar o botão).
  function pendingGift(state) {
    const gift = rules().gift;
    return gift && !(state?.rewardsGranted || []).includes(`gift:${gift.id}`) ? gift : null;
  }

  // ---------- sequência ----------

  // Dá um ovo de recompensa. Com `once`, a conta recebe esse ovo uma única vez
  // (estados antigos não têm `rewardsGranted`: vale como lista vazia).
  function grantEgg(state, ctx, type, { once = false, why = '' } = {}, events) {
    const egg = ctx.catalogs.discovery.eggs[type];
    if (!egg) fail('Ovo de recompensa desconhecido.');
    const key = `egg:${type}`;
    state.rewardsGranted = state.rewardsGranted || [];
    if (once && state.rewardsGranted.includes(key)) return null;
    state.eggs = state.eggs || {};
    state.eggs[type] = (state.eggs[type] || 0) + 1;
    if (once) state.rewardsGranted.push(key);
    events.push({ title: `${egg.name || 'Ovo'} recebido`, detail: why });
    return type;
  }

  // Ovos "uma vez por conta" dos marcos que a sequência atual já alcançou. Serve para quem
  // passou do marco antes de o ovo existir. A sequência precisa estar viva (estudou hoje ou ontem).
  function catchUpStreakEggs(state, ctx, events) {
    const streak = state.streak || {};
    if (!streakAlive(streak, ctx)) return [];
    const granted = [];
    for (const [days, reward] of Object.entries(rules().streakMilestones)) {
      if (!reward.egg || !reward.eggOnce || streak.count < Number(days)) continue;
      const type = grantEgg(state, ctx, reward.egg, { once: true, why: `Marco de sequência: ${days} dias` }, events);
      if (type) granted.push(type);
    }
    return granted;
  }

  function grantMilestone(state, ctx, events) {
    const n = state.streak.count;
    const reward = dep('MonCardsEconomy').streakReward(n);
    if (!reward || state.streak.claimed.includes(n)) return null;
    state.streak.claimed.push(n);
    const granted = { days: n, coins: 0, cards: [], cosmetic: null, egg: null };
    if (reward.coins) {
      addCoins(state, reward.coins, `Marco de sequência: ${n} dias`, events);
      granted.coins = reward.coins;
    }
    if (reward.cosmetic) {
      state.profile.cosmetics = state.profile.cosmetics || [];
      if (!state.profile.cosmetics.includes(reward.cosmetic)) state.profile.cosmetics.push(reward.cosmetic);
      granted.cosmetic = reward.cosmetic;
    }
    if (reward.chest) granted.cards = openChest(state, reward.chest, ctx, events, { free: true });
    if (reward.egg) granted.egg = grantEgg(state, ctx, reward.egg, { once: reward.eggOnce, why: `Marco de sequência: ${n} dias` }, events);
    events.push({ title: `Recompensa de sequência — ${n} dias`, detail: `Marco de sequência: ${n} dias` });
    return granted;
  }

  function markStudy(state, ctx, events) {
    const last = state.streak.lastDate;
    if (typeof last === 'string' && last >= ctx.today) return null;
    const continued = last === ctx.yesterday;
    state.streak.count = continued ? state.streak.count + 1 : 1;
    // Uma sequência nova pode conquistar de novo os marcos já recebidos.
    if (!continued) state.streak.claimed = [];
    state.streak.lastDate = ctx.today;
    return grantMilestone(state, ctx, events);
  }

  // ---------- ações ----------

  const actions = {
    'study.start'(state, payload, ctx) {
      if (!state.activeStudySession) {
        // Duração escolhida (opcional): o site mostra a contagem regressiva e o tempo pontuado
        // nunca passa dela, mesmo que o jogador feche o site e só volte horas depois.
        let targetMinutes = null;
        if (payload.minutes !== undefined && payload.minutes !== null) {
          targetMinutes = Number(payload.minutes);
          if (!Number.isSafeInteger(targetMinutes) || targetMinutes < 1 || targetMinutes > STUDY_TARGET_MAX_MINUTES) {
            fail('Duração da sessão de estudo inválida.');
          }
        }
        state.activeStudySession = { id: ctx.uuid(), startedAt: new Date(ctx.now).toISOString(), ...(targetMinutes ? { targetMinutes } : {}) };
      }
      return { session: state.activeStudySession };
    },

    'study.finish'(state, payload, ctx, events) {
      const session = state.activeStudySession;
      // `sessionId` (opcional) diz qual sessão está sendo encerrada: um aviso atrasado não encerra outra.
      if (!session || (payload.sessionId !== undefined && payload.sessionId !== session.id)) fail('Nenhuma sessão de estudo em andamento.');
      resetDaily(state, ctx);
      const startedAt = Date.parse(session.startedAt);
      let elapsed = Math.max(0, ctx.now - (Number.isFinite(startedAt) ? startedAt : ctx.now));
      const target = Number(session.targetMinutes);
      if (Number.isSafeInteger(target) && target > 0) elapsed = Math.min(elapsed, target * 60000);
      // Cronômetro esquecido ligado: o jogador pode informar o tempo real. Só diminui, nunca aumenta.
      if (payload.minutes !== undefined && payload.minutes !== null) {
        const minutes = Number(payload.minutes);
        if (!Number.isSafeInteger(minutes) || minutes < 0) fail('Tempo de estudo inválido.');
        elapsed = Math.min(elapsed, minutes * 60000);
      }
      let sanctuaryXp = 0;
      const reward = dep('MonCardsStudyRewards').settleStudySession(state, elapsed, amount => {
        const { awarded, bonus } = distributeXp(state, amount, ctx, events);
        sanctuaryXp = bonus;
        return awarded;
      });
      reward.sanctuaryXp = sanctuaryXp;
      logDay(state, ctx, 'minutes', reward.creditedMinutes);
      if (reward.xp) events.push({ title: 'XP recebido', detail: `${reward.xp} XP — estudo geral` });
      if (reward.coins) events.push({ title: 'Moedas', detail: `+${reward.coins} — bloco(s) de estudo geral` });
      reward.brilhos = reward.blocks * rules().brilhos.perStudyBlock;
      addBrilhos(state, reward.brilhos, 'estudo geral', events);
      const milestone = state.daily.generalMinutes >= rules().study.streakMinutes ? markStudy(state, ctx, events) : null;
      state.completedStudySessions = [...(state.completedStudySessions || []), session.id].slice(-100);
      state.activeStudySession = null;
      events.push({
        title: 'Sessão de estudo geral',
        detail: `${reward.elapsedMinutes} min; ${reward.creditedMinutes} min pontuáveis; ${reward.blocks} bloco(s) premiado(s)`
      });
      return { reward, milestone };
    },

    'chest.open'(state, { type }, ctx, events) {
      resetDaily(state, ctx);
      return { cards: openChest(state, type, ctx, events) };
    },

    'card.fuse'(state, { cardId }, ctx, events) {
      const card = cardOf(ctx, cardId);
      if (!card) fail('Carta desconhecida.');
      if (card.rarity === 'Ouro') fail('Esta carta já está na raridade máxima.');
      const next = card.rarity === 'Bronze' ? 'Prata' : 'Ouro';
      const target = ctx.catalogs.cards.find(item =>
        item.category === card.category && item.compatibility === card.compatibility && item.rarity === next);
      if (!target) fail('Não há carta de evolução correspondente.');
      if (state.collection.filter(id => id === cardId).length < 3) fail('Você precisa de três cartas idênticas.');
      spendCoins(state, rules().fusionCost, 'Moedas insuficientes para fundir.');
      for (let removed = 0; removed < 3; removed++) state.collection.splice(state.collection.indexOf(cardId), 1);
      state.collection.push(target.id);
      events.push({ title: 'Fusão realizada', detail: `${card.name} → ${target.name}` });
      return { cardId: target.id };
    },

    'card.equip'(state, { instanceId, cardId }, ctx, events) {
      const monster = findMonster(state, instanceId);
      const card = cardOf(ctx, cardId);
      const index = state.collection.indexOf(cardId);
      if (!card || index < 0) fail('Esta carta não está mais disponível.');
      monster.equipment = monster.equipment || [];
      if (monster.equipment.length >= dep('MonCardsEconomy').slotsForLevel(monster.level)) fail('Não há espaço livre neste monstro.');
      if (card.compatibility !== 'universal' && card.compatibility !== definitionOf(ctx, monster).element) {
        fail('Esta carta não combina com o elemento do monstro.');
      }
      state.collection.splice(index, 1);
      monster.equipment.push(cardId);
      events.push({ title: 'Carta equipada', detail: `${card.name} em ${monsterName(ctx, monster)}` });
      return {};
    },

    'card.unequip'(state, { instanceId, slot }, ctx, events) {
      const monster = findMonster(state, instanceId);
      const cardId = (monster.equipment || [])[slot];
      if (!Number.isInteger(slot) || !cardId) fail('Carta equipada não encontrada.');
      monster.equipment.splice(slot, 1);
      state.collection.push(cardId);
      events.push({ title: 'Carta removida', detail: `${cardOf(ctx, cardId)?.name || cardId} de ${monsterName(ctx, monster)}` });
      return {};
    },

    // Usa uma carta repetida (outro exemplar da mesma espécie) para dar XP a esta. É opcional.
    // A carta usada some; as cartas de efeito equipadas nela voltam para a coleção.
    'monster.feed'(state, { targetId, sourceId }, ctx, events) {
      const target = findMonster(state, targetId);
      const source = findMonster(state, sourceId);
      if (target === source) fail('Escolha outra carta deste monstro.');
      if (speciesOf(target) !== speciesOf(source)) fail('Só dá para usar uma carta do mesmo monstro.');
      if (target.level >= rules().maxLevel) fail('Este monstro já está no nível máximo.');
      if (state.pendingDiscovery?.instanceId === sourceId) fail('Veja a descoberta do ovo antes de usar esta carta.');
      const xp = feedXpOf(source);
      state.collection.push(...(source.equipment || []));
      if (source.shine) target.shine = true; // o brilho comprado não se perde
      state.monsters.splice(state.monsters.indexOf(source), 1);
      const levelUps = dep('MonCardsProgression').addXP(target, xp, dep('MonCardsEngine').xpForNext);
      events.push({ title: 'Carta usada como XP', detail: `${monsterName(ctx, target)} recebeu ${xp} XP de uma carta repetida` });
      levelUpEvents(state, ctx, levelUps, events, 'XP de uma carta repetida');
      return { xp, level: target.level };
    },

    // Troca cartas repetidas por moedas (Loja). Fica sempre pelo menos uma de cada espécie, e as da
    // equipe ativa não entram. As cartas de efeito equipadas voltam para a coleção.
    'monster.sellRepeated'(state, { instanceIds }, ctx, events) {
      if (!Array.isArray(instanceIds) || !instanceIds.length || new Set(instanceIds).size !== instanceIds.length) fail('Escolha as cartas repetidas que quer trocar.');
      const sold = instanceIds.map(id => findMonster(state, id));
      if (sold.some(monster => monster.active)) fail('Tire a carta da equipe antes de trocá-la.');
      if (sold.some(monster => monster.instanceId === state.pendingDiscovery?.instanceId)) fail('Veja a descoberta do ovo antes de usar esta carta.');
      const rest = state.monsters.filter(monster => !sold.includes(monster));
      if (sold.some(monster => !rest.some(item => speciesOf(item) === speciesOf(monster)))) fail('Você precisa ficar com pelo menos uma carta de cada monstro.');
      state.monsters = rest;
      for (const monster of sold) state.collection.push(...(monster.equipment || []));
      const coins = sold.length * rules().repeatedMonsterCoins;
      addCoins(state, coins, 'Cartas repetidas', events);
      return { count: sold.length, coins };
    },

    // Brilho holográfico: só aparência, para sempre nesta carta.
    'monster.shine'(state, { instanceId }, ctx, events) {
      const monster = findMonster(state, instanceId);
      if (monster.shine) fail('Esta carta já é brilhante.');
      spendBrilhos(state, rules().brilhos.shineCost);
      monster.shine = true;
      events.push({ title: 'Carta brilhante', detail: monsterName(ctx, monster) });
      return {};
    },

    'ornament.buy'(state, { id }, ctx, events) {
      const ornament = ornamentOf(id);
      state.profile.cosmetics = state.profile.cosmetics || [];
      if (state.profile.cosmetics.includes(id)) fail('Você já tem este enfeite.');
      spendBrilhos(state, ornament.price);
      state.profile.cosmetics.push(id);
      state.sanctuary = { shown: [...(state.sanctuary?.shown || []), id] };
      events.push({ title: 'Enfeite comprado', detail: `${ornament.name} · ${ornament.price} Brilhos` });
      return {};
    },

    'ornament.show'(state, { id, shown }) {
      ornamentOf(id);
      if (typeof shown !== 'boolean') fail('Valor inválido.');
      if (!(state.profile.cosmetics || []).includes(id)) fail('Você ainda não tem este enfeite.');
      const others = (state.sanctuary?.shown || []).filter(item => item !== id);
      state.sanctuary = { shown: shown ? [...others, id] : others };
      return {};
    },

    'monster.setActive'(state, { instanceId, active }, ctx) {
      const monster = findMonster(state, instanceId);
      if (typeof active !== 'boolean') fail('Valor inválido.');
      if (active && !monster.active && state.monsters.filter(item => item.active).length >= rules().maxActiveMonsters) {
        fail('Máximo de três monstros ativos.');
      }
      if (active && !monster.active && state.monsters.some(item => item.active && speciesOf(item) === speciesOf(monster))) {
        fail(`Já há um ${monsterName(ctx, monster)} na equipe ativa. A equipe não pode repetir a mesma espécie.`);
      }
      monster.active = active;
      return {};
    },

    'egg.buy'(state, { type }, ctx, events) {
      const price = dep('MonCardsDiscovery').buyEgg(state, type, ctx.catalogs.discovery);
      events.push({ title: 'Ovo comprado', detail: `${type} · ${price} moedas` });
      return {};
    },

    'egg.open'(state, { type }, ctx, events) {
      const result = dep('MonCardsDiscovery').openEgg(
        state, type, { ...ctx.catalogs.discovery, monsters: ctx.catalogs.monsters }, new Date(ctx.now).toISOString()
      );
      const discovered = ctx.catalogs.monsters.find(monster => monster.id === result.speciesId);
      events.push({ title: 'Espécie descoberta', detail: discovered?.name || result.speciesId });
      return { discovery: result };
    },

    // Chamada pelo site ao entrar, só quando há algo a receber (ver `pendingStreakEggs`).
    'rewards.sync'(state, payload, ctx, events) {
      return { eggs: catchUpStreakEggs(state, ctx, events) };
    },

    // Presente temporário (economy.gift): uma vez por conta, enquanto estiver ligado.
    'gift.claim'(state, payload, ctx, events) {
      const gift = rules().gift;
      if (!gift) fail('Este presente já foi encerrado.');
      if (!pendingGift(state)) fail('Você já recebeu este presente.');
      state.rewardsGranted = [...(state.rewardsGranted || []), `gift:${gift.id}`];
      addCoins(state, gift.coins, 'Presente', events);
      return { coins: gift.coins };
    },

    'discovery.dismiss'(state) {
      state.pendingDiscovery = null;
      return {};
    },

    // O site manda o fuso do aparelho ao entrar. Muda no máximo uma vez a cada 3 dias, para a troca
    // de fuso não virar um jeito de abrir um "dia novo" com limites zerados.
    'settings.timeZone'(state, { timeZone }, ctx, events) {
      if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 64) fail('Fuso horário inválido.');
      try { new Intl.DateTimeFormat('en-CA', { timeZone }).format(0); } catch { fail('Fuso horário inválido.'); }
      if (timeZone === state.timeZone) return { changed: false, timeZone };
      const last = Date.parse(state.timeZoneChangedAt || '');
      if (Number.isFinite(last) && ctx.now - last < TIME_ZONE_COOLDOWN) return { changed: false, timeZone: state.timeZone, waiting: true };
      events.push({ title: 'Fuso horário atualizado', detail: `${state.timeZone || 'UTC'} → ${timeZone}` });
      state.timeZone = timeZone;
      state.timeZoneChangedAt = new Date(ctx.now).toISOString();
      return { changed: true, timeZone };
    },

    // Quais notificações o jogador quer e em que hora prefere ser lembrado (shared/notifications.js).
    'settings.notifications'(state, payload) {
      const notifications = dep('MonCardsNotifications');
      const next = notifications.settingsOf(state.settings);
      for (const key of ['study', 'streak', 'battle']) {
        if (payload[key] === undefined) continue;
        if (typeof payload[key] !== 'boolean') fail('Preferência inválida.');
        next[key] = payload[key];
      }
      if (payload.hour !== undefined) {
        if (!notifications.STUDY_HOURS.includes(payload.hour)) fail('Horário inválido.');
        next.hour = payload.hour;
      }
      state.settings = { ...(state.settings || {}), notifications: next };
      return { notifications: next };
    },

    // Idioma das notificações. Contas sem o campo: português.
    'settings.language'(state, { language }) {
      if (!['pt', 'en'].includes(language)) fail('Idioma inválido.');
      state.settings = { ...(state.settings || {}), language };
      return { language };
    }
  };

  // Palavra de idioma revisada: 1 XP e 2 moedas por palavra distinta, até 30 por dia.
  // Como no estudo geral, o XP conta para o jogador mesmo sem monstro ativo que possa evoluir
  // (todos no nível máximo ou nenhum ativo); só os monstros elegíveis recebem o XP.
  function rewardLanguageWord(state, front, ctx, events) {
    resetDaily(state, ctx);
    const language = rules().language;
    const key = String(front).trim().toLocaleLowerCase('pt-BR');
    if (!key) return { status: 'invalid' };
    if (state.daily.languageWords.includes(key)) return { status: 'already' };
    if (state.daily.languageWords.length >= language.dailyWords) return { status: 'limit' };
    const xp = language.xpPerWord;
    const toMonsters = distributeXp(state, xp, ctx, events).awarded;
    events.push({ title: 'XP recebido', detail: `${xp} XP - Palavra de idioma revisada${toMonsters ? '' : ' (nenhum monstro ativo pode evoluir)'}` });
    logDay(state, ctx, 'words', 1);
    state.daily.languageWords.push(key);
    state.daily.languageXp += xp;
    state.totalXp = (state.totalXp || 0) + xp;
    addCoins(state, language.coinsPerWord, 'Palavra de idioma', events);
    return { status: 'rewarded', xp, coins: language.coinsPerWord, monstersGotXp: toMonsters > 0 };
  }

  // Agendamento SM-2 simplificado (o mesmo da versão local).
  function scheduleReview(card, rating, now) {
    const quality = { again: 1, hard: 3, good: 4, easy: 5 }[rating];
    if (!quality) fail('Avaliação inválida.');
    const easeFactor = Number(card.ease_factor ?? card.easeFactor) || 2.5;
    const repetitions = Number(card.repetitions) || 0;
    let interval;
    let nextRepetitions;
    if (quality < 3) {
      nextRepetitions = 0;
      interval = 1;
    } else {
      nextRepetitions = repetitions + 1;
      if (repetitions === 0) interval = 1;
      else if (repetitions === 1) interval = 6;
      else interval = Math.round((Number(card.interval) || 6) * easeFactor);
    }
    return {
      repetitions: nextRepetitions,
      interval,
      ease_factor: Math.max(1.3, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))),
      due: new Date(now + interval * 86400000).toISOString(),
      reviews: (Number(card.reviews) || 0) + 1
    };
  }

  function teamFromState(state) {
    const team = state.monsters.filter(monster => monster.active).map(monster => ({
      monsterId: speciesOf(monster),
      instanceId: monster.instanceId,
      // Só estética: o replay usa para escolher a arte da variação.
      ...(typeof monster.variant === 'string' ? { variant: monster.variant } : {}),
      level: monster.level,
      individualModifiers: monster.individualModifiers,
      cardIds: [...(monster.equipment || [])]
    }));
    const { battle, maxActiveMonsters } = rules();
    if (team.length < battle.minTeam || team.length > maxActiveMonsters) {
      fail(battle.minTeam < maxActiveMonsters ? 'Ative pelo menos dois monstros para batalhar.' : 'Ative exatamente três monstros para batalhar.');
    }
    // Contas antigas podem ter dois exemplares da mesma espécie ativos (o ovo repetido entrava na equipe).
    if (new Set(team.map(member => member.monsterId)).size !== team.length) {
      fail('A equipe ativa tem dois monstros da mesma espécie. Troque um deles na aba Monstros para batalhar.');
    }
    return team;
  }

  // As duas equipes lutam com o mesmo número de monstros: a maior fica sem o último.
  function evenTeams(first, second) {
    const size = Math.min(first.length, second.length);
    return [first.slice(0, size), second.slice(0, size)];
  }

  const clone = value => JSON.parse(JSON.stringify(value));

  // ---------- ids antigos ----------
  // Quando uma espécie, um ovo ou uma carta muda de id, o catálogo guarda o id anterior em
  // `formerIds`. Estados salvos com o id antigo são convertidos aqui, na leitura (servidor e site),
  // para nenhuma conta ficar com algo que o catálogo não conhece.
  function renameMap(entries) {
    const map = new Map();
    for (const [id, entry] of entries) for (const former of entry?.formerIds || []) map.set(former, id);
    return map;
  }

  function renameMaps(catalogs) {
    return {
      species: renameMap((catalogs?.monsters || []).map(monster => [monster.id, monster])),
      eggs: renameMap(Object.entries(catalogs?.discovery?.eggs || {})),
      cards: renameMap((catalogs?.cards || []).map(card => [card.id, card]))
    };
  }

  // Devolve o próprio estado quando não há nada a converter; senão, uma cópia convertida.
  // Nunca lança erro: um estado estranho é devolvido como veio.
  function upgradeState(state, catalogs) {
    if (!state || typeof state !== 'object') return state;
    const maps = renameMaps(catalogs);
    const has = (map, id) => typeof id === 'string' && map.has(id);
    const list = value => (Array.isArray(value) ? value : []);
    const needs =
      list(state.monsters).some(monster => has(maps.species, monster?.monsterId) || has(maps.species, monster?.id) ||
        list(monster?.equipment).some(id => has(maps.cards, id))) ||
      list(state.discoveredSpecies).some(id => has(maps.species, id)) ||
      list(state.discoveryHistory).some(item => has(maps.species, item?.speciesId)) ||
      has(maps.species, state.pendingDiscovery?.speciesId) ||
      Object.keys(state.eggs || {}).some(id => maps.eggs.has(id)) ||
      list(state.rewardsGranted).some(key => typeof key === 'string' && key.startsWith('egg:') && maps.eggs.has(key.slice(4))) ||
      list(state.collection).some(id => has(maps.cards, id));
    if (!needs) return state;
    const next = clone(state);
    const rename = (map, id) => (has(map, id) ? map.get(id) : id);
    for (const monster of list(next.monsters)) {
      if (!monster) continue;
      if ('monsterId' in monster) monster.monsterId = rename(maps.species, monster.monsterId);
      if ('id' in monster) monster.id = rename(maps.species, monster.id);
      if (Array.isArray(monster.equipment)) monster.equipment = monster.equipment.map(id => rename(maps.cards, id));
    }
    if (Array.isArray(next.discoveredSpecies)) next.discoveredSpecies = [...new Set(next.discoveredSpecies.map(id => rename(maps.species, id)))];
    for (const item of list(next.discoveryHistory)) if (item) item.speciesId = rename(maps.species, item.speciesId);
    if (next.pendingDiscovery) next.pendingDiscovery.speciesId = rename(maps.species, next.pendingDiscovery.speciesId);
    if (next.eggs && typeof next.eggs === 'object') {
      const eggs = {};
      for (const [id, count] of Object.entries(next.eggs)) {
        const key = rename(maps.eggs, id);
        eggs[key] = (eggs[key] || 0) + (Number(count) || 0);
      }
      next.eggs = eggs;
    }
    if (Array.isArray(next.rewardsGranted)) {
      next.rewardsGranted = [...new Set(next.rewardsGranted.map(key =>
        typeof key === 'string' && key.startsWith('egg:') ? `egg:${rename(maps.eggs, key.slice(4))}` : key))];
    }
    if (Array.isArray(next.collection)) next.collection = next.collection.map(id => rename(maps.cards, id));
    return next;
  }

  // Ovos de marco ainda não recebidos pela sequência atual (o site usa para decidir se chama rewards.sync).
  function pendingStreakEggs(state, ctx) {
    const probe = clone(state);
    return catchUpStreakEggs(probe, ctx, []);
  }

  // Aplica uma ação a uma cópia do estado. Nunca altera o estado recebido.
  function applyAction(state, action, payload, ctx) {
    const handler = actions[action];
    if (!handler) fail('Ação desconhecida.');
    const next = clone(state);
    resetDaily(next, ctx);
    const events = [];
    const result = handler(next, payload || {}, ctx, events);
    return { state: next, events, result };
  }

  const api = {
    SCHEMA,
    GameError,
    actionNames: Object.keys(actions),
    createInitialState,
    applyAction,
    resetDaily,
    logDay,
    claimMissions,
    rewardLanguageWord,
    scheduleReview,
    teamFromState,
    evenTeams,
    feedXpOf,
    openChest,
    markStudy,
    pendingStreakEggs,
    pendingGift,
    streakAlive,
    upgradeState,
    clone
  };
  root.MonCardsGame = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
