// Regras do MonCards2: funções puras, sem tela nem rede. Na versão de teste rodam no navegador; depois,
// as mesmas regras rodam no servidor, que é quem decide energia, prêmios e resultados.
//
// ctx = { now (ms), today ('AAAA-MM-DD'), yesterday, randomInt(n), uuid(), data }
// data = { monsters, abilities, cards, elements, rules, battleEffects, region }
(function (root) {
  'use strict';

  const N = root.MC2Numbers || require('./numbers.js');
  const engine = root.MC2Engine || require('./engine.js');
  const SCHEMA = 'moncards2-1';

  class GameError extends Error {}
  const fail = message => { throw new GameError(message); };
  const clone = value => JSON.parse(JSON.stringify(value));

  const dayBefore = date => new Date(Date.parse(`${date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

  // Segunda-feira da semana de uma data.
  function weekStart(date) {
    const day = new Date(`${date}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
    return day.toISOString().slice(0, 10);
  }

  function createState(ctx) {
    return {
      schema: SCHEMA, createdAt: ctx.now, starter: null, demoStartedAt: null, demoDone: false,
      monsters: [], team: [], cards: {}, items: {}, gold: 0, xp: 0, energyPoints: 0,
      day: { date: ctx.today, minutes: 0 }, streak: { count: 0, lastDate: null }, totalMinutes: 0,
      focus: null, stops: {}, week: { start: weekStart(ctx.today), minutes: 0 }, profile: null, timeZone: ctx.timeZone || 'UTC', timeZoneChangedAt: 0
    };
  }

  // Todo campo criado depois da publicação (28/12/2026) precisa de um valor padrão aqui, para as contas antigas abrirem.
  function upgradeState(state) {
    return { ...state, items: state.items || {}, profile: state.profile || null, timeZone: state.timeZone || 'UTC' };
  }

  // Hoje e ontem no calendário do jogador.
  function daysIn(now, timeZone) {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: timeZone || 'UTC' }).format(new Date(now));
    return { today, yesterday: dayBefore(today), timeZone };
  }

  // ---------- leitura ----------

  const energyOf = state => Math.floor(state.energyPoints / N.energy.pointsPerEnergy);
  const stopById = (region, id) => region.stops.find(stop => stop.id === Number(id));
  const progressOf = (state, id) => state.stops[id] || { wins: 0, seen: [], done: false, platinum: false, platinumSeen: false };

  function playerLevel(xp) {
    let level = 1;
    N.player.levels.forEach((needed, index) => { if (xp >= needed) level = index + 1; });
    return level;
  }
  const unlocked = (state, feature) => playerLevel(state.xp) >= N.player.unlocks[feature];
  const teamSlots = state => (unlocked(state, 'thirdSlot') ? 3 : unlocked(state, 'secondSlot') ? 2 : 1);
  const cardSlots = level => N.cardSlotLevels.filter(needed => level >= needed).length;
  const isOpen = (state, stop) => !stop.after.length || stop.after.some(id => progressOf(state, id).done);
  const activeMonsters = state => state.team.map(id => state.monsters.find(monster => monster.instanceId === id)).filter(Boolean);
  // Dia atual sem gravar nada: num dia novo, os minutos começam do zero.
  const minutesToday = (state, today) => (state.day.date === today ? state.day.minutes : 0);
  const streakNow = (state, ctx) => (state.streak.lastDate && state.streak.lastDate >= ctx.yesterday ? state.streak.count : 0);

  const minutesThisWeek = (state, today) => (state.week?.start === weekStart(today) ? state.week.minutes : 0);

  // Monstro do perfil: um que o jogador tem, em qualquer variação da carta. Sem escolha, é o inicial.
  function profileOf(state) {
    if (state.profile) return state.profile;
    const first = state.monsters.find(monster => monster.id === state.starter) || state.monsters[0];
    return { monster: first.id, variant: first.variant || '1' };
  }
  // Sequência em dupla: dias seguidos em que os dois focaram o mínimo. Cada sequência é um período sem
  // falhas, então a dupla é o trecho em comum dos dois períodos (nada precisa ser guardado).
  function duoStreak(mine, theirs, yesterday) {
    if (!mine?.count || !theirs?.count) return 0;
    const day = date => Date.parse(`${date}T12:00:00Z`) / 86400000;
    const end = Math.min(day(mine.lastDate), day(theirs.lastDate));
    const start = Math.max(day(mine.lastDate) - mine.count + 1, day(theirs.lastDate) - theirs.count + 1);
    return end >= day(yesterday) ? Math.max(0, end - start + 1) : 0;
  }

  // Lutas de uma parada: as três normais (ou o chefe) e, depois delas, a de platina.
  const fightsOf = stop => stop.fights || [];
  const fightCost = (stop, platinum) => (platinum ? stop.platinum.cost : stop.cost);

  function pointsFor(minutes, before) {
    let points = 0;
    for (let minute = before; minute < before + minutes; minute++) {
      points += N.energy.tiers.find(tier => tier.untilMinute === null || minute < tier.untilMinute).points;
    }
    return points;
  }

  // ---------- mudanças ----------


  function addMonster(state, ctx, monsterId, level) {
    const definition = ctx.data.monsters.find(monster => monster.id === monsterId);
    if (!definition) fail('Monstro desconhecido.');
    const variants = definition.variants || [];
    const monster = {
      instanceId: ctx.uuid(), id: monsterId, level: Math.max(1, Math.min(N.maxMonsterLevel, level)), xp: 0,
      variant: variants.length ? variants[ctx.randomInt(variants.length)].id : null, equipment: []
    };
    state.monsters.push(monster);
    if (state.team.length < teamSlots(state)) state.team.push(monster.instanceId);
    return monster;
  }

  function addMonsterXp(monster, xp) {
    const before = monster.level;
    if (monster.level < N.maxMonsterLevel) monster.xp += xp;
    while (monster.level < N.maxMonsterLevel && monster.xp >= engine.xpForNext(monster.level)) {
      monster.xp -= engine.xpForNext(monster.level);
      monster.level++;
    }
    if (monster.level >= N.maxMonsterLevel) monster.xp = 0;
    return monster.level > before ? { instanceId: monster.instanceId, id: monster.id, from: before, to: monster.level } : null;
  }

  function addPlayerXp(state, xp) {
    const before = playerLevel(state.xp);
    state.xp += xp;
    const after = playerLevel(state.xp);
    if (after === before) return null;
    // O lugar novo na equipe é ocupado na hora por quem já estava esperando.
    for (const monster of state.monsters) if (state.team.length < teamSlots(state) && !state.team.includes(monster.instanceId)) state.team.push(monster.instanceId);
    const names = Object.entries(N.player.unlocks).filter(([, level]) => level > before && level <= after).map(([name]) => name);
    return { from: before, to: after, unlocks: names };
  }

  function pay(state, energy) {
    if (energyOf(state) < energy) fail(`Você precisa de ${energy} de energia. Foque um pouco para conseguir mais.`);
    state.energyPoints -= energy * N.energy.pointsPerEnergy;
  }

  function pickWeighted(ctx, weights) {
    let ticket = ctx.randomInt(Object.values(weights).reduce((sum, weight) => sum + weight, 0));
    for (const [name, weight] of Object.entries(weights)) { ticket -= weight; if (ticket < 0) return name; }
    return Object.keys(weights)[0];
  }

  function giveCard(state, ctx, rarity) {
    const pool = ctx.data.cards.filter(card => card.rarity === rarity && card.compatibility === 'universal');
    const card = pool[ctx.randomInt(pool.length)];
    state.cards[card.id] = (state.cards[card.id] || 0) + 1;
    return card.id;
  }

  // `foeOnly`: aparece só como adversário; nunca sai de ovo nem de baú.
  const missingSpecies = (state, ctx) => ctx.data.monsters
    .filter(monster => monster.cardRarity === 'Comum' && !monster.foeOnly && !state.monsters.some(owned => owned.id === monster.id)).map(monster => monster.id);
  // O monstro novo nasce no nível da parada, 1 a mais ou 1 a menos.
  const bornLevel = (ctx, stop) => Math.max(1, stop.level + ctx.randomInt(3) - 1);

  function openStop(state, ctx, id, kinds) {
    const stop = stopById(ctx.data.region, id);
    if (!stop || !kinds.includes(stop.kind)) fail('Esta parada não existe.');
    if (!state.demoDone) fail('Termine a demonstração primeiro.');
    if (state.focus) fail('Encerre o foco antes de mexer no mapa.');
    if (!isOpen(state, stop)) fail('Esta parada ainda está fechada.');
    const progress = state.stops[stop.id] = clone(progressOf(state, stop.id));
    return { stop, progress };
  }

  const itemById = id => N.items.find(item => item.id === id);
  function giveItem(state, id) { state.items[id] = (state.items[id] || 0) + 1; }

  // `use` é o item escolhido para esta luta: { id, instanceId }. Ele é gasto ganhando ou perdendo.
  function battle(state, ctx, foes, use) {
    const mine = activeMonsters(state);
    if (!mine.length) fail('Escolha pelo menos um monstro para a equipe.');
    const item = use ? itemById(use.id) : null;
    if (use) {
      if (!item || !(state.items[item.id] > 0)) fail('Você não tem este item.');
      if (!mine.some(monster => monster.instanceId === use.instanceId)) fail('Escolha um monstro da equipe para usar o item.');
      if (!--state.items[item.id]) delete state.items[item.id];
    }
    return engine.simulateBattle({
      mode: 'normal',
      teams: [
        mine.map(monster => ({ monsterId: monster.id, instanceId: monster.instanceId, level: monster.level, cardIds: monster.equipment, variant: monster.variant, ...(item && use.instanceId === monster.instanceId ? { itemId: item.id, itemBonus: item.bonus } : {}) })),
        foes.map(foe => ({ cardIds: [], ...foe }))
      ]
    }, ctx.data, ctx.randomInt(2 ** 31));
  }

  // Duelo entre amigos: as duas equipes lutam com o mesmo número de monstros.
  function duel(state, other, ctx) {
    if (state.focus) fail('Encerre o foco antes de lutar.');
    const teams = [activeMonsters(state), activeMonsters(other)];
    const size = Math.min(...teams.map(team => team.length));
    if (!size) fail('As duas equipes precisam de pelo menos um monstro.');
    const result = engine.simulateBattle({ mode: 'normal', teams: teams.map(team => team.slice(0, size)
      .map(monster => ({ monsterId: monster.id, instanceId: monster.instanceId, level: monster.level, cardIds: monster.equipment, variant: monster.variant }))) }, ctx.data, ctx.randomInt(2 ** 31));
    return { battle: result, won: result.winner === 0, size };
  }

  const actions = {
    'starter.choose'(state, { id }, ctx) {
      if (state.starter) fail('Você já escolheu seu primeiro monstro.');
      if (!N.starters.includes(id)) fail('Escolha um dos monstros iniciais.');
      state.starter = id;
      return { monster: addMonster(state, ctx, id, 1) };
    },

    'demo.start'(state, _, ctx) {
      if (!state.starter) fail('Escolha seu primeiro monstro.');
      if (state.demoDone) fail('A demonstração já foi feita.');
      state.demoStartedAt = ctx.now;
      return {};
    },

    'demo.finish'(state, _, ctx) {
      if (state.demoDone || !state.demoStartedAt) fail('A demonstração não está em andamento.');
      if (ctx.now - state.demoStartedAt < N.demo.seconds * 1000) fail('Ainda faltam alguns segundos.');
      state.demoDone = true;
      state.demoStartedAt = null;
      state.energyPoints += N.demo.energy * N.energy.pointsPerEnergy;
      const levelUps = activeMonsters(state).map(monster => addMonsterXp(monster, N.demo.xp)).filter(Boolean);
      return { energy: N.demo.energy, xp: N.demo.xp, levelUps };
    },

    'focus.start'(state, { minutes }, ctx) {
      if (!state.demoDone) fail('Termine a demonstração primeiro.');
      if (state.focus) fail('Já existe um foco em andamento.');
      if (!Number.isInteger(minutes) || minutes < N.focus.minMinutes || minutes > N.focus.maxMinutes) fail(`Escolha de ${N.focus.minMinutes} a ${N.focus.maxMinutes} minutos.`);
      if (state.day.date < ctx.today) state.day = { date: ctx.today, minutes: 0 };
      state.focus = { startedAt: ctx.now, minutes };
      return {};
    },

    // Vale o tempo feito, mesmo encerrando antes; nunca mais que a duração escolhida.
    'focus.finish'(state, _, ctx) {
      if (!state.focus) fail('Nenhum foco em andamento.');
      const minutes = Math.max(0, Math.min(state.focus.minutes, Math.floor((ctx.now - state.focus.startedAt) / 60000)));
      const complete = minutes >= state.focus.minutes;
      state.focus = null;
      const energyBefore = energyOf(state);
      // Os minutos contam no dia em que o foco começou.
      state.energyPoints += pointsFor(minutes, state.day.minutes);
      state.day.minutes += minutes;
      state.totalMinutes += minutes;
      const week = weekStart(state.day.date);
      if (state.week?.start !== week) state.week = { start: week, minutes: 0 };
      state.week.minutes += minutes;
      const xp = minutes * N.focus.xpPerMinute;
      const levelUps = xp ? activeMonsters(state).map(monster => addMonsterXp(monster, xp)).filter(Boolean) : [];
      let streakGrew = false;
      if (state.day.minutes >= N.focus.streakMinutes && state.streak.lastDate !== state.day.date) {
        state.streak = { count: state.streak.lastDate === dayBefore(state.day.date) ? state.streak.count + 1 : 1, lastDate: state.day.date };
        streakGrew = true;
      }
      return { minutes, complete, energy: energyOf(state) - energyBefore, xp, levelUps, streakGrew, streak: state.streak.count };
    },

    'team.set'(state, { ids }) {
      if (state.focus) fail('Encerre o foco antes de mudar a equipe.');
      if (!Array.isArray(ids) || !ids.length || ids.length > teamSlots(state) || new Set(ids).size !== ids.length) fail('Equipe inválida.');
      const chosen = ids.map(id => state.monsters.find(monster => monster.instanceId === id));
      if (chosen.some(monster => !monster)) fail('Monstro não encontrado.');
      if (new Set(chosen.map(monster => monster.id)).size !== chosen.length) fail('A equipe não pode repetir a mesma espécie.');
      state.team = [...ids];
      return {};
    },

    'profile.set'(state, { monster, variant }, ctx) {
      if (!state.monsters.some(owned => owned.id === monster)) fail('Você ainda não tem este monstro.');
      if (!ctx.data.monsters.find(item => item.id === monster).variants?.some(item => item.id === variant)) fail('Escolha uma das cartas deste monstro.');
      state.profile = { monster, variant };
      return {};
    },

    'card.equip'(state, { instanceId, cardId }, ctx) {
      if (!unlocked(state, 'effectCards')) fail(`As cartas de efeito abrem no nível ${N.player.unlocks.effectCards}.`);
      const monster = state.monsters.find(item => item.instanceId === instanceId);
      if (!monster || !ctx.data.cards.some(card => card.id === cardId) || !state.cards[cardId]) fail('Carta não encontrada.');
      if (monster.equipment.length >= cardSlots(monster.level)) fail('Este monstro não tem espaço livre para cartas.');
      monster.equipment.push(cardId);
      if (!--state.cards[cardId]) delete state.cards[cardId];
      return {};
    },

    'card.remove'(state, { instanceId, index }) {
      const monster = state.monsters.find(item => item.instanceId === instanceId);
      const cardId = monster?.equipment[index];
      if (!cardId) fail('Carta não encontrada.');
      monster.equipment.splice(index, 1);
      state.cards[cardId] = (state.cards[cardId] || 0) + 1;
      return {};
    },

    'shop.buy'(state, { item: id }) {
      if (!unlocked(state, 'shop')) fail(`A loja abre no nível ${N.player.unlocks.shop}.`);
      const item = itemById(id);
      if (!item) fail('Item não encontrado.');
      if (state.gold < item.price) fail(`Faltam ${item.price - state.gold} de ouro para comprar este item.`);
      state.gold -= item.price;
      giveItem(state, item.id);
      return { item: item.id };
    },

    'stop.story'(state, { stop: id }, ctx) {
      const { progress } = openStop(state, ctx, id, ['story']);
      progress.done = true;
      return {};
    },

    // Marca que a conversa de abertura do torneio já foi vista.
    'stop.intro'(state, { stop: id }, ctx) {
      const { progress } = openStop(state, ctx, id, ['tournament']);
      progress.intro = true;
      return {};
    },

    'stop.training'(state, { stop: id }, ctx) {
      const { progress } = openStop(state, ctx, id, ['training']);
      if (progress.done) fail('Este treino já foi feito.');
      const levelUps = activeMonsters(state).map(monster => addMonsterXp(monster, N.training.xp)).filter(Boolean);
      progress.done = true;
      return { xp: N.training.xp, levelUps };
    },

    'stop.chest'(state, { stop: id }, ctx) {
      const { stop, progress } = openStop(state, ctx, id, ['chest']);
      if (progress.done) fail('Este baú já foi aberto.');
      pay(state, stop.cost);
      const [low, high] = N.chest.gold;
      const gold = low + ctx.randomInt(high - low + 1);
      state.gold += gold;
      const cards = [giveCard(state, ctx, pickWeighted(ctx, N.chest.rarity))];
      const species = missingSpecies(state, ctx);
      const monster = species.length && ctx.randomInt(100) < N.chest.monsterChance
        ? addMonster(state, ctx, species[ctx.randomInt(species.length)], bornLevel(ctx, stop)) : null;
      const item = ctx.randomInt(100) < N.chest.itemChance ? N.items[ctx.randomInt(N.items.length)].id : null;
      if (item) giveItem(state, item);
      progress.done = true;
      return { gold, cards, monster, item };
    },

    'stop.egg'(state, { stop: id }, ctx) {
      const { stop, progress } = openStop(state, ctx, id, ['egg']);
      if (progress.done) fail('Este ovo já foi aberto.');
      pay(state, stop.cost);
      const partner = stop.partner && N.partnerOf[state.starter];
      const species = missingSpecies(state, ctx);
      if (!species.length) fail('Você já tem todos os monstros deste ovo.');
      const chosen = species.includes(partner) ? partner : species[ctx.randomInt(species.length)];
      progress.done = true;
      return { monster: addMonster(state, ctx, chosen, bornLevel(ctx, stop)) };
    },

    'stop.fight'(state, { stop: id, item }, ctx) {
      const { stop, progress } = openStop(state, ctx, id, ['fight', 'boss', 'tournament']);
      if (progress.done) fail('Você já venceu esta parada.');
      const index = progress.wins;
      pay(state, stop.cost);
      const result = battle(state, ctx, fightsOf(stop)[index].foes, item);
      if (!progress.seen.includes(index)) progress.seen.push(index);
      const won = result.winner === 0;
      let rewards = null;
      let levelUp = null;
      if (won) {
        progress.wins++;
        progress.done = progress.wins >= fightsOf(stop).length;
        // Chefe e torneio têm prêmio próprio, entregue de uma vez ao terminar.
        rewards = !stop.reward ? N.rewards.fight : progress.done ? { ...stop.reward } : { xp: 0, gold: 0 };
        if (progress.done && stop.reward?.card) rewards.cards = [giveCard(state, ctx, stop.reward.card)];
        state.gold += rewards.gold;
        levelUp = addPlayerXp(state, rewards.xp);
      }
      return { battle: result, won, index, done: progress.done, rewards, levelUp };
    },

    'stop.platinum'(state, { stop: id, item }, ctx) {
      const { stop, progress } = openStop(state, ctx, id, ['fight']);
      if (!progress.done) fail('Vença as três lutas desta parada primeiro.');
      if (!unlocked(state, 'platinum')) fail(`As lutas de platina abrem no nível ${N.player.unlocks.platinum}.`);
      if (progress.platinum) fail('Você já conquistou a platina desta parada.');
      pay(state, stop.platinum.cost);
      const result = battle(state, ctx, stop.platinum.foes, item);
      progress.platinumSeen = true;
      const won = result.winner === 0;
      let rewards = null;
      let levelUp = null;
      if (won) {
        progress.platinum = true;
        rewards = { ...N.rewards.platinum, cards: [giveCard(state, ctx, pickWeighted(ctx, N.platinumRarity))] };
        state.gold += rewards.gold;
        levelUp = addPlayerXp(state, rewards.xp);
      }
      return { battle: result, won, platinum: true, rewards, levelUp };
    }
  };

  // Devolve um estado novo; o recebido nunca é alterado (se a ação falhar, nada muda).
  function applyAction(state, action, payload, ctx) {
    if (!Object.hasOwn(actions, action)) fail('Ação desconhecida.');
    const next = clone(state);
    next.items ||= {};
    const result = actions[action](next, payload || {}, ctx);
    return { state: next, result };
  }

  const api = {
    SCHEMA, GameError, createState, applyAction, energyOf, stopById, progressOf, playerLevel, unlocked, teamSlots, cardSlots,
    upgradeState, daysIn, profileOf, duoStreak, duel, minutesThisWeek, weekStart,
    isOpen, activeMonsters, minutesToday, streakNow, fightsOf, fightCost, pointsFor, itemById
  };
  root.MC2Game = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
