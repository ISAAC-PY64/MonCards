// Regras do MonCards2: funções puras, sem tela nem rede. Na versão de teste rodam no navegador; depois,
// as mesmas regras rodam no servidor, que é quem decide energia, prêmios e resultados.
//
// ctx = { now (ms), today ('AAAA-MM-DD'), yesterday, randomInt(n), uuid(), data }
// data = { monsters, abilities, cards, elements, rules, battleEffects, region }
(function (root) {
  'use strict';

  const N = root.MC2Numbers || require('./numbers.js');
  const engine = root.MC2Engine || require('./engine.js');
  const Live = root.MC2Live || require('./live.js');
  const Goals = root.MC2Goals || require('./goals.js');
  const Rooms = root.MC2Rooms || require('./rooms.js');
  const Sanctuary = root.MC2Sanctuary || require('./sanctuary.js');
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
      schema: SCHEMA, createdAt: ctx.now, hero: null, starter: null, demoStartedAt: null, demoDone: false,
      monsters: [], team: [], cards: {}, items: { ...N.startKit }, kit: true, freeEggs: 0, specialEgg: null, levelGift: false, gold: 0, xp: 0, energyPoints: 0,
      day: { date: ctx.today, minutes: 0 }, streak: { count: 0, lastDate: null }, totalMinutes: 0,
      focus: null, lifeDay: ctx.today, stops: {}, week: { start: weekStart(ctx.today), minutes: 0 }, profile: null, timeZone: ctx.timeZone || 'UTC', timeZoneChangedAt: 0, settings: {}, talks: [],
      brilhos: 0, winRest: 0, covers: { owned: [], open: [] }, coverGift: [], cupXp: true, cupGift: null, gifts: [], freezes: N.freeze.start, frames: [], stats: {}, badges: {}, missions: {}, inbox: [], fight: null, sanctuary: Sanctuary.create()
    };
  }

  // Todo campo criado depois da publicação (27/12/2026) precisa de um valor padrão aqui, para as contas antigas abrirem.
  // `data` (catálogo e mapa) entrega também as conquistas que a pessoa já tinha alcançado.
  function upgradeState(state, data) {
    // Quem já jogava antes de a vida continuar entre as lutas recebe o mesmo kit de cura do começo, uma vez.
    const items = { ...state.items };
    if (!state.kit) for (const [id, count] of Object.entries(N.startKit)) items[id] = (items[id] || 0) + count;
    const next = giveLevelGift({ ...state, hero: HEROES.includes(state.hero) ? state.hero : null, items, kit: true, freeEggs: state.freeEggs || 0, specialEgg: state.specialEgg || null, levelGift: Boolean(state.levelGift), profile: state.profile || null, timeZone: state.timeZone || 'UTC', settings: state.settings || {}, talks: state.talks || [],
      brilhos: state.brilhos || 0, winRest: state.winRest || 0, freezes: state.freezes ?? N.freeze.start, frames: state.frames || [],
      covers: state.covers ? { owned: [...state.covers.owned], open: [...state.covers.open] } : oldCovers(state),
      stats: state.stats ? { ...state.stats } : oldStats(state, data), badges: { ...state.badges }, missions: clone(state.missions || {}), inbox: (state.inbox || []).slice(-80), fight: state.fight || null, sanctuary: state.sanctuary ? Sanctuary.settle(clone(state.sanctuary)) : Sanctuary.create() });
    // Os temas claro e escuro eram do visual "Suave"; hoje, quem os escolheu abre no azul.
    if (['claro', 'escuro'].includes(next.settings.theme)) next.settings = { ...next.settings, theme: 'azul' };
    next.gifts = state.gifts ? [...state.gifts] : [];
    if (!next.profile && next.monsters.length) next.profile = profileOf(next);
    next.coverGift = state.coverGift ? [...state.coverGift] : giveOldSurprises(next);
    next.cupGift = state.cupGift || null;
    if (!state.cupXp && data) giveOldCupXp(next, data);
    return Goals.award(next, data);
  }
  // Até 31/12/2026, as vitórias do torneio antes da final não davam XP. Quem já as tinha recebe a diferença, uma vez por conta
  // (`cupXp`). `cupGift` fica até a pessoa ver a mensagem.
  function giveOldCupXp(state, data) {
    state.cupXp = true;
    const stop = data.region.stops.find(item => item.kind === 'tournament');
    const wins = stop ? Math.min(progressOf(state, stop.id).wins || 0, stop.fights.length - 1) : 0;
    if (!wins) return;
    const xp = wins * N.rewards.cupWin.xp;
    // Subir de nível pode mudar a equipe: a lista recebida não é alterada.
    state.team = [...state.team];
    state.cupGift = { xp, levelUp: addPlayerXp(state, xp) };
  }
  // A pessoa ainda tem o presente de agradecimento para receber?
  const hasThanks = state => Boolean(state.demoDone && (state.createdAt || 0) < N.thanks.before && !(state.gifts || []).includes(N.thanks.id));
  // O presente de Ano Novo (`N.newYear`): `today` é o dia da pessoa.
  const hasNewYear = (state, today) => Boolean(state.demoDone && today >= N.newYear.from && today <= N.newYear.until && !(state.gifts || []).includes(N.newYear.id));
  // Até 28/12/2026, a capa surpresa só era liberada para compra, mas a tela dizia "Você ganhou". Quem não a comprou recebe de
  // graça, uma vez por conta: são as abertas que não vêm de nenhum monstro da pessoa. `coverGift` fica até ela ver a mensagem.
  function giveOldSurprises({ covers, monsters }) {
    const own = { owned: [], open: [] };
    for (const monster of monsters) openCoverOf(own, monster);
    const gift = covers.open.filter(cover => !own.open.includes(cover));
    covers.owned.push(...gift.filter(cover => !covers.owned.includes(cover)));
    covers.open = covers.open.filter(cover => !gift.includes(cover));
    return gift;
  }
  // Quem já jogava: fica com a capa que está usando (mesmo fora da lista) e a do primeiro monstro; as dos outros monstros que tem abrem na loja.
  function oldCovers(state) {
    const covers = { owned: [], open: [] };
    const first = state.monsters.find(monster => monster.id === state.starter) || state.monsters[0];
    if (!first) return covers;
    const used = state.profile || { monster: first.id, variant: first.variant || '1' };
    covers.owned = [...new Set([`${first.id}:${first.variant || '1'}`, `${used.monster}:${used.variant}`])];
    for (const monster of state.monsters) openCoverOf(covers, monster);
    return covers;
  }
  // O que dá para saber do passado: a sequência atual, os minutos de hoje, os baús e ovos do mapa.
  function oldStats(state, data) {
    const opened = kind => (data ? data.region.stops.filter(stop => stop.kind === kind && state.stops[stop.id]?.done).length : 0);
    return { bestStreak: state.streak?.count || 0, maxDay: state.day?.minutes || 0, chests: opened('chest'), eggs: opened('egg') };
  }

  // ---------- capas do perfil ----------

  const coverOf = (monster, variant) => `${monster}:${variant || '1'}`;
  // Ganhar um monstro libera a capa dele na loja: nos três iniciais, a da carta que saiu; nos outros, a única que existe.
  function openCoverOf(covers, monster) {
    const own = coverOf(monster.id, monster.variant);
    const cover = N.covers.list.includes(own) ? own : N.starters.includes(monster.id) ? null : N.covers.list.find(item => item.startsWith(`${monster.id}:`));
    if (cover && !covers.owned.includes(cover) && !covers.open.includes(cover)) covers.open.push(cover);
  }
  // Presente surpresa depois de uma vitória no mapa: a capa já é da pessoa, sem pagar nada.
  function winCover(state, ctx, sure) {
    const { covers } = state;
    const missing = N.covers.list.filter(cover => !covers.owned.includes(cover));
    if (!missing.length || !(sure || ctx.randomInt(100) < N.covers.winChance)) return {};
    const cover = missing[ctx.randomInt(missing.length)];
    covers.owned.push(cover);
    covers.open = covers.open.filter(item => item !== cover);
    return { cover };
  }

  // Conversas da história que a pessoa já viu (textos em data/historia.json): cada uma aparece uma vez por conta.
  // Quem aparece no mundo como a pessoa (null: ainda não escolheu). Só aparência.
  const HEROES = Object.freeze(['Ele', 'Ela']);
  const TALKS = Object.freeze(['boas-vindas', 'primeiro-monstro', 'parada-1', 'parada-4', 'parada-5', 'parada-6', 'parada-7', 'parada-9', 'parada-21', 'parada-33', 'tutorial']);

  // Prêmio do nível 6: um ovo grátis na Loja, uma vez por conta (também para quem já tinha chegado lá).
  function giveLevelGift(state) {
    if (!state.levelGift && unlocked(state, 'freeEgg')) { state.levelGift = true; state.freeEggs++; }
    return state;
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
  // Vida do monstro: parte de 0 (desmaiado) a 1 (cheia), guardada só quando não está cheia. Vale para as lutas do mapa.
  const lifeOf = monster => monster.life ?? 1;
  function setLife(monster, life) {
    const value = Math.round(Math.max(0, Math.min(1, life)) * 10000) / 10000;
    if (value >= 1) delete monster.life; else monster.life = value;
  }
  // A cada dia novo, todos acordam com a vida cheia. Vale antes de qualquer ação (e, no site, antes de desenhar a tela).
  // Também vira o dia da sequência (Protetor) e sorteia as missões novas, nunca no meio de um foco: ele ainda conta no dia em que começou.
  function newDay(state, today, data) {
    if (!state.focus) {
      useFreeze(state, today);
      Goals.refreshMissions(state, today, data, unlocked(state, 'platinum'));
    }
    if (state.lifeDay >= today) return state;
    state.lifeDay = today;
    for (const monster of state.monsters) delete monster.life;
    return state;
  }
  const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
  const dayAfter = (date, count) => new Date(Date.parse(`${date}T12:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
  // Sequência já com os Protetores: se eles cobrem todos os dias parados, ela continua até ontem. Senão, nenhum é gasto.
  // `streak.frozen`: dias protegidos dentro da sequência atual.
  function coveredStreak(state, yesterday) {
    const { streak } = state;
    const missed = streak?.count && streak.lastDate ? daysBetween(streak.lastDate, yesterday) : 0;
    if (missed < 1 || missed > (state.freezes || 0)) return { streak, used: 0 };
    return { used: missed, streak: { ...streak, lastDate: yesterday, frozen: [...(streak.frozen || []), ...Array.from({ length: missed }, (_, index) => dayAfter(streak.lastDate, index + 1))] } };
  }
  function useFreeze(state, today) {
    const { streak, used } = coveredStreak(state, dayBefore(today));
    if (!used) return;
    state.streak = streak;
    state.freezes -= used;
    state.inbox = [...state.inbox.filter(news => !news.freeze), { id: `freeze:${today}`, freeze: used, streak: streak.count, day: today }];
  }
  // Descanso de vários monstros por `minutes` minutos: a cura se divide entre quem ainda descansa. Quem chega à vida cheia
  // para de descansar e começa a treinar, e a parte dele vai para os outros. `rested`: minutos que cada um descansou.
  function restPlan(monsters, minutes) {
    const plan = monsters.map(monster => ({ instanceId: monster.instanceId, life: lifeOf(monster), rested: 0 }));
    for (let left = minutes; left > 1e-9;) {
      const tired = plan.filter(entry => entry.life < 1);
      if (!tired.length) break;
      const rate = N.rest.lifePerMinute / tired.length;
      const step = Math.min(left, ...tired.map(entry => (1 - entry.life) / rate));
      for (const entry of tired) {
        entry.life += step * rate;
        if (entry.life > 1 - 1e-9) entry.life = 1;
        entry.rested += step;
      }
      left -= step;
    }
    return plan;
  }
  // Quem da equipe começa o próximo foco se recuperando.
  const tiredTeam = state => activeMonsters(state).filter(monster => lifeOf(monster) < 1).map(monster => monster.instanceId);
  // Dia atual sem gravar nada: num dia novo, os minutos começam do zero.
  const minutesToday = (state, today) => (state.day.date === today ? state.day.minutes : 0);
  const streakNow = (state, ctx) => { const { streak } = coveredStreak(state, ctx.yesterday); return streak.lastDate && streak.lastDate >= ctx.yesterday ? streak.count : 0; };

  const minutesThisWeek = (state, today) => (state.week?.start === weekStart(today) ? state.week.minutes : 0);

  // Capa do perfil: uma das que o jogador tem. Sem escolha, é a do primeiro monstro.
  function profileOf(state) {
    if (state.profile) return state.profile;
    const first = state.monsters.find(monster => monster.id === state.starter) || state.monsters[0];
    return { monster: first.id, variant: first.variant || '1' };
  }
  // Sequência em dupla: dias seguidos em que os dois focaram o mínimo. Cada sequência é um período sem
  // falhas, então a dupla é o trecho em comum dos dois períodos, a partir do dia em que foi ativada (`since`).
  const dayNumber = date => Date.parse(`${date}T12:00:00Z`) / 86400000;
  // Primeiro dia da sequência. Um dia protegido não conta, mas também não separa o período.
  const firstDay = streak => dayNumber(streak.lastDate) - streak.count - (streak.frozen?.length || 0) + 1;
  function duoStreak(mine, theirs, yesterday, since) {
    if (!mine?.count || !theirs?.count) return 0;
    const day = dayNumber;
    const end = Math.min(day(mine.lastDate), day(theirs.lastDate));
    const start = Math.max(firstDay(mine), firstDay(theirs), day(since));
    const frozen = new Set([...(mine.frozen || []), ...(theirs.frozen || [])].map(day).filter(date => date >= start && date <= end));
    return end >= day(yesterday) ? Math.max(0, end - start + 1 - frozen.size) : 0;
  }
  // Dupla que já existia antes de precisar ser ativada: o primeiro dia em comum, ou null se não há sequência em comum.
  function duoStart(mine, theirs, yesterday) {
    if (!duoStreak(mine, theirs, yesterday, '2000-01-01')) return null;
    return new Date(Math.max(firstDay(mine), firstDay(theirs)) * 86400000).toISOString().slice(0, 10);
  }
  // A pessoa deixou de focar um dia desde a ativação? O dia da ativação é livre: quem não focar nele começa no dia seguinte.
  function duoBroken(streak, since, { today, yesterday }) {
    const start = dayNumber(since) + 1;
    if (dayNumber(today) <= start) return false;
    return !streak?.count || !streak.lastDate || dayNumber(streak.lastDate) < dayNumber(yesterday) || firstDay(streak) > start;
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

  // Ouro do foco: conta os minutos somados no dia, para dois focos curtos valerem o mesmo que um longo.
  function focusCoins(minutes, before) {
    const blocks = total => Math.floor(Math.min(total, N.focus.coinLimit) / N.focus.coinMinutes);
    return (blocks(before + minutes) - blocks(before)) * N.focus.coins;
  }

  // Brilhos do foco: a mesma conta, em blocos maiores.
  function focusBrilhos(minutes, before) {
    const blocks = total => Math.floor(Math.min(total, N.focus.coinLimit) / N.focus.brilhoMinutes);
    return (blocks(before + minutes) - blocks(before)) * N.focus.brilhos;
  }

  // ---------- mudanças ----------

  const count = (state, name, amount = 1) => { state.stats[name] = (state.stats[name] || 0) + amount; };
  const best = (state, name, value) => { state.stats[name] = Math.max(state.stats[name] || 0, value); };

  // Entrega um prêmio ({ brilhos, gold, item, egg, chest, frame }) e devolve o que saiu, para a tela mostrar.
  function givePrize(state, ctx, prize) {
    const given = { gold: prize.gold || 0, brilhos: prize.brilhos || 0 };
    state.gold += given.gold;
    state.brilhos += given.brilhos;
    if (prize.item) { giveItem(state, prize.item); given.item = prize.item; }
    if (prize.egg) { state.freeEggs++; given.egg = true; }
    if (prize.special) { state.specialEgg = 'fechado'; given.special = true; }
    if (prize.chest) given.chest = openChest(state, ctx, bestLevel(state, ctx));
    if (prize.frame && !state.frames.includes(prize.frame)) { state.frames.push(prize.frame); given.frame = prize.frame; }
    return given;
  }
  // Soma nas missões; as cumpridas são pagas na hora e aparecem no aviso (`inbox`).
  function advance(state, ctx, metric, amount, date) {
    for (const { period, id, key } of Goals.advance(state, metric, amount, date)) {
      count(state, 'missions');
      state.inbox.push({ id: `mission:${period}:${key}`, mission: id, period, prize: givePrize(state, ctx, N.missions[period]) });
    }
  }
  const bestLevel = (state, ctx) => Math.max(1, ...ctx.data.region.stops.filter(stop => progressOf(state, stop.id).done).map(stop => stop.level || 1));
  // Baú do mapa, da sequência ou de missão.
  function openChest(state, ctx, level) {
    const [low, high] = N.chest.gold;
    const gold = low + ctx.randomInt(high - low + 1);
    state.gold += gold;
    const cards = [giveCard(state, ctx, pickWeighted(ctx, N.chest.rarity))];
    const species = missingSpecies(state, ctx);
    const monster = species.length && ctx.randomInt(100) < N.chest.monsterChance
      ? addMonster(state, ctx, species[ctx.randomInt(species.length)], bornLevel(ctx, { level })) : null;
    const item = ctx.randomInt(100) < N.chest.itemChance ? N.items[ctx.randomInt(N.items.length)].id : null;
    if (item) giveItem(state, item);
    count(state, 'chests');
    return { gold, cards, monster, item };
  }
  // Conta uma luta do mapa para as conquistas e as missões.
  function countFight(state, ctx, result) {
    if (result.winner !== 0) { state.stats.run = 0; return; }
    count(state, 'run');
    best(state, 'bestRun', state.stats.run);
    const [mine, foes] = result.teams;
    const average = team => team.reduce((sum, monster) => sum + monster.level, 0) / team.length;
    if (mine.length > 1 && mine.filter(monster => monster.remainingHp > 0).length === 1) count(state, 'narrow');
    if (average(foes) > average(mine)) count(state, 'giants');
    advance(state, ctx, 'wins', 1, ctx.today);
  }


  function addMonster(state, ctx, monsterId, level) {
    const definition = ctx.data.monsters.find(monster => monster.id === monsterId);
    if (!definition) fail('Monstro desconhecido.');
    const variants = definition.variants || [];
    const monster = {
      instanceId: ctx.uuid(), id: monsterId, level: Math.max(1, Math.min(N.maxMonsterLevel, level)), xp: 0,
      variant: variants.length ? variants[ctx.randomInt(variants.length)].id : null, equipment: []
    };
    state.monsters.push(monster);
    openCoverOf(state.covers, monster);
    fillTeam(state);
    return monster;
  }

  // XP que uma carta repetida dá ao ser usada em outra igual.
  function feedXpOf(monster) {
    let earned = monster.xp;
    for (let level = 1; level < monster.level; level++) earned += engine.xpForNext(level);
    return N.repeated.baseXp + Math.floor(earned * N.repeated.refundShare);
  }
  // Tira um monstro da coleção; as cartas de efeito equipadas nele voltam a ficar livres.
  function removeMonster(state, monster) {
    for (const cardId of monster.equipment) state.cards[cardId] = (state.cards[cardId] || 0) + 1;
    state.monsters.splice(state.monsters.indexOf(monster), 1);
    state.team = state.team.filter(id => id !== monster.instanceId);
    delete state.sanctuary.mood[monster.instanceId];
  }
  const sameSpecies = (monsters, id) => monsters.filter(monster => monster.id === id).length;
  // Lugar livre na equipe é ocupado por quem está esperando: primeiro as espécies que faltam, depois as repetidas.
  function fillTeam(state) {
    for (let limit = 1; limit <= N.sameSpecies; limit++) for (const monster of state.monsters) {
      if (state.team.length >= teamSlots(state)) return;
      if (!state.team.includes(monster.instanceId) && sameSpecies(activeMonsters(state), monster.id) < limit) state.team.push(monster.instanceId);
    }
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
    fillTeam(state);
    giveLevelGift(state);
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
  const eggSpecies = ctx => ctx.data.monsters.filter(monster => monster.cardRarity === 'Comum' && !monster.foeOnly).map(monster => monster.id);
  const missingSpecies = (state, ctx) => eggSpecies(ctx).filter(id => !state.monsters.some(owned => owned.id === id));
  // O monstro novo nasce no nível da parada, 1 a mais ou 1 a menos.
  const bornLevel = (ctx, stop) => Math.max(1, stop.level + ctx.randomInt(3) - 1);

  function openStop(state, ctx, id, kinds) {
    const stop = stopById(ctx.data.region, id);
    if (!stop || !kinds.includes(stop.kind)) fail('Esta parada não existe.');
    if (!state.demoDone) fail('Termine a demonstração primeiro.');
    if (state.focus) fail('Encerre o foco antes de continuar a Jornada.');
    if (!isOpen(state, stop)) fail('Esta parada ainda está fechada.');
    const progress = state.stops[stop.id] = clone(progressOf(state, stop.id));
    return { stop, progress };
  }

  const itemById = id => N.items.find(item => item.id === id) || N.care.find(item => item.id === id);
  function giveItem(state, id) { state.items[id] = (state.items[id] || 0) + 1; }

  // Um prêmio só, sorteado a cada luta normal vencida.
  function fightPrize(state, ctx) {
    const kind = pickWeighted(ctx, N.prize.weights);
    if (kind === 'card') return { gold: 0, cards: [giveCard(state, ctx, pickWeighted(ctx, N.chest.rarity))] };
    if (kind !== 'gold') { giveItem(state, kind); return { gold: 0, item: kind }; }
    const [low, high] = N.prize.gold;
    return { gold: low + ctx.randomInt(high - low + 1) };
  }

  // `use` é o item escolhido para esta luta: { id, instanceId }. Ele é gasto ganhando ou perdendo.
  // A entrada da luta (equipes) vai junto, fora do JSON: com ela e a semente, o servidor refaz a mesma luta (rules/server.js).
  function simulate(input, ctx) {
    const result = engine.simulateBattle(input, ctx.data, ctx.randomInt(2 ** 31));
    return Object.defineProperty(result, 'input', { value: input, enumerable: false });
  }

  // Quem entra na luta. O item escolhido é gasto aqui.
  function lineup(state, use) {
    const team = activeMonsters(state);
    if (!team.length) fail('Escolha pelo menos um monstro para a equipe.');
    // Desmaiado não luta: a equipe entra sem ele.
    const mine = team.filter(monster => lifeOf(monster) > 0);
    if (!mine.length) fail('Sua equipe está desmaiada. Use Reviver, troque a equipe ou comece um foco: ela se recupera nele.');
    const item = use ? itemById(use.id) : null;
    if (use) {
      if (!item?.bonus || !(state.items[item.id] > 0)) fail('Você não tem este item.');
      if (!mine.some(monster => monster.instanceId === use.instanceId)) fail('Escolha um monstro da equipe para usar o item.');
      if (!--state.items[item.id]) delete state.items[item.id];
    }
    return mine.map(monster => ({ monsterId: monster.id, instanceId: monster.instanceId, level: monster.level, cardIds: monster.equipment, variant: monster.variant, ...(lifeOf(monster) < 1 ? { life: lifeOf(monster) } : {}), ...(item && use.instanceId === monster.instanceId ? { itemId: item.id, itemBonus: item.bonus } : {}) }));
  }
  const lineupOf = foes => foes.map(foe => ({ cardIds: [], ...foe }));
  // Cada um sai da luta com a vida que sobrou.
  function applyLife(state, result) {
    for (const after of result.teams[0]) setLife(state.monsters.find(monster => monster.instanceId === after.instanceId), after.remainingHp / after.maxHp);
    if (result.winner === 0) for (const monster of activeMonsters(state)) setLife(monster, lifeOf(monster) + N.winHeal);
    return result;
  }
  // Luta de uma vez só, como até a versão 33 do site: ainda atende a página que ficou aberta antes da mudança.
  const battle = (state, ctx, foes, use) => applyLife(state, simulate({ mode: 'normal', teams: [lineup(state, use), lineupOf(foes)] }, ctx));

  // ---------- luta ao vivo (rules/live.js) ----------
  // `live: true` em stop.fight ou stop.platinum: a energia e o item são gastos aqui, e a luta fica guardada em `state.fight` até a tela
  // mandar os toques (fight.finish). O servidor refaz a luta com eles e só então entrega o resultado. Quem abandona não escapa da luta:
  // na próxima ação do jogo, ela termina sozinha, no automático.
  const foesOf = (stop, key) => (key === 'platinum' ? stop?.platinum : stop?.fights?.[key])?.foes;
  function beginLive(state, ctx, stop, key, use) {
    state.fight = { stop: stop.id, key, seed: ctx.randomInt(2 ** 31), mine: lineup(state, use) };
    return { fight: clone(state.fight) };
  }
  // As equipes de uma luta em andamento, para a tela jogar.
  const fightTeams = (fight, data) => [fight.mine, lineupOf(foesOf(stopById(data.region, fight.stop), fight.key) || [])];
  const auto = [[0, 'a']];
  function settleLive(state, ctx, commands) {
    const { fight } = state;
    state.fight = null;
    const stop = stopById(ctx.data.region, fight.stop);
    if (!foesOf(stop, fight.key)) return null;
    const result = applyLife(state, Live.run(fightTeams(fight, ctx.data), ctx.data, fight.seed, commands));
    Object.defineProperty(result, 'input', { value: { teams: [fight.mine] }, enumerable: false });
    const progress = state.stops[stop.id] = clone(progressOf(state, stop.id));
    const outcome = fight.key === 'platinum' ? platinumOutcome(state, ctx, progress, result) : fightOutcome(state, ctx, stop, progress, fight.key, result);
    return { ...outcome, battle: undefined, winner: result.winner, left: endOf(result) };
  }

  // Replay das lutas do mapa: a última tentativa de cada luta fica na parada (`replays`: 0, 1, 2… ou 'platinum'), só com a
  // minha equipe, a semente e a vida que sobrou em cada um. Os adversários vêm do mapa. Nada disso muda o jogo.
  const endOf = result => result.teams.map(team => team.map(monster => monster.remainingHp));
  function record(progress, key, result) {
    const mine = result.input.teams[0].map(({ monsterId, level, cardIds, variant, life, itemId }) => ({ monsterId, level, ...(cardIds.length ? { cardIds: [...cardIds] } : {}), ...(variant ? { variant } : {}), ...(life === undefined ? {} : { life }), ...(itemId ? { itemId } : {}) }));
    const { live, commands = [] } = result;
    const replays = { ...progress.replays };
    // Toques demais (alguém ligando e desligando o Auto sem parar) pesariam no progresso: a luta fica sem replay.
    if (commands.length > 60) delete replays[key]; else replays[key] = { seed: result.seed, mine, end: endOf(result), ...(live ? { live: commands } : {}) };
    progress.replays = replays;
  }
  const hasReplay = (state, id, key) => Boolean(progressOf(state, id).replays?.[key]);
  // Refaz a luta gravada. Se as regras mudaram depois dela e o final já não é o mesmo, devolve null: a tela nunca mostra outra luta.
  function replayOf(state, id, key, data) {
    const saved = progressOf(state, id).replays?.[key];
    const stop = stopById(data.region, id);
    const foes = (key === 'platinum' ? stop?.platinum : stop?.fights?.[key])?.foes;
    if (!saved || !foes) return null;
    try {
      const teams = [
        saved.mine.map((monster, index) => ({ cardIds: [], ...monster, instanceId: String(index), ...(monster.itemId ? { itemBonus: itemById(monster.itemId).bonus } : {}) })),
        lineupOf(foes)
      ];
      const result = saved.live ? { ...Live.run(teams, data, saved.seed, saved.live), input: teams } : engine.simulateBattle({ mode: 'normal', teams }, data, saved.seed);
      return JSON.stringify(endOf(result)) === JSON.stringify(saved.end) ? result : null;
    } catch { return null; }
  }

  // Duelo entre amigos: todos começam com a vida cheia, e ela não muda depois. As duas equipes lutam com o mesmo número de monstros.
  // Com `live`, valem as regras das lutas ao vivo, com os dois lados no automático: só um dos amigos está olhando.
  function duel(state, other, ctx, live = false) {
    if (state.focus) fail('Encerre o foco antes de lutar.');
    const teams = [activeMonsters(state), activeMonsters(other)];
    const size = Math.min(...teams.map(team => team.length));
    if (!size) fail('As duas equipes precisam de pelo menos um monstro.');
    const input = teams.map(team => team.slice(0, size)
      .map(monster => ({ monsterId: monster.id, instanceId: monster.instanceId, level: monster.level, cardIds: monster.equipment, variant: monster.variant })));
    if (live) {
      const seed = ctx.randomInt(2 ** 31);
      const { winner } = Live.run(input, ctx.data, seed, [], [true, true]);
      return { duel: clone({ seed, teams: input }), winner, won: winner === 0, size };
    }
    const result = simulate({ mode: 'normal', teams: input }, ctx);
    return { battle: result, winner: result.winner, won: result.winner === 0, size };
  }

  function fightOutcome(state, ctx, stop, progress, index, result) {
    record(progress, index, result);
    countFight(state, ctx, result);
    const won = result.winner === 0;
    let rewards = null;
    let levelUp = null;
    if (won) {
      progress.wins++;
      progress.done = progress.wins >= fightsOf(stop).length;
      // Chefe e torneio têm prêmio próprio, entregue ao terminar; antes da final, cada vitória do torneio dá XP.
      rewards = !stop.reward ? { ...N.rewards.fight, ...fightPrize(state, ctx) } : progress.done ? { ...stop.reward } : { ...N.rewards.cupWin, gold: 0 };
      if (progress.done && stop.reward?.card) rewards.cards = [giveCard(state, ctx, stop.reward.card)];
      // Lutas normais: 1 Brilho a cada duas vitórias.
      if (!stop.reward) {
        state.winRest = (state.winRest + 1) % N.rewards.winsPerBrilho;
        rewards.brilhos = state.winRest ? 0 : 1;
      }
      Object.assign(rewards, winCover(state, ctx, Boolean(progress.done && stop.reward)));
      state.gold += rewards.gold;
      state.brilhos += rewards.brilhos || 0;
      levelUp = addPlayerXp(state, rewards.xp);
    }
    return { battle: result, won, index, done: progress.done, rewards, levelUp };
  }

  function platinumOutcome(state, ctx, progress, result) {
    record(progress, 'platinum', result);
    countFight(state, ctx, result);
    const won = result.winner === 0;
    let rewards = null;
    let levelUp = null;
    if (won) {
      progress.platinum = true;
      rewards = { ...N.rewards.platinum, cards: [giveCard(state, ctx, pickWeighted(ctx, N.platinumRarity))], ...winCover(state, ctx, false) };
      state.gold += rewards.gold;
      state.brilhos += rewards.brilhos;
      levelUp = addPlayerXp(state, rewards.xp);
    }
    return { battle: result, won, platinum: true, rewards, levelUp };
  }

  const actions = {
    ...Sanctuary.actions(fail),

    // Fim de uma luta ao vivo: `commands` são os toques da pessoa. O resultado é o que o servidor calcula com eles.
    'fight.finish'(state, { seed, commands }, ctx) {
      if (!state.fight || state.fight.seed !== seed) fail('Esta luta já terminou.');
      return settleLive(state, ctx, commands);
    },

    'hero.choose'(state, { hero }) {
      if (!HEROES.includes(hero)) fail('Personagem não encontrado.');
      state.hero = hero;
      return {};
    },

    'starter.choose'(state, { id }, ctx) {
      if (state.starter) fail('Você já escolheu seu primeiro monstro.');
      if (!N.starters.includes(id)) fail('Escolha um dos monstros iniciais.');
      state.starter = id;
      const monster = addMonster(state, ctx, id, 1);
      state.profile = { monster: id, variant: monster.variant || '1' };
      state.covers = { owned: [coverOf(id, monster.variant)], open: [] };
      return { monster };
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

    // Ninguém escolhe quem descansa (pedido do dono, 29/12/2026): os machucados da equipe recuperam a vida primeiro e, com ela cheia, treinam.
    'focus.start'(state, { minutes }, ctx) {
      if (!state.demoDone) fail('Termine a demonstração primeiro.');
      if (state.focus) fail('Já existe um foco em andamento.');
      if (!Number.isInteger(minutes) || minutes < N.focus.minMinutes || minutes > N.focus.maxMinutes) fail(`Escolha de ${N.focus.minMinutes} a ${N.focus.maxMinutes} minutos.`);
      if (state.day.date < ctx.today) state.day = { date: ctx.today, minutes: 0 };
      const tired = tiredTeam(state);
      state.focus = { startedAt: ctx.now, minutes, ...(tired.length ? { rest: tired } : {}) };
      return {};
    },

    // Vale o tempo feito, mesmo encerrando antes; nunca mais que a duração escolhida.
    // Encerrado sem conexão, o aviso chega depois: `minutes` diz quanto foi feito (só pode diminuir) e `startedAt`, de qual foco.
    'focus.finish'(state, { minutes: done, startedAt } = {}, ctx) {
      if (!state.focus || (startedAt !== undefined && startedAt !== state.focus.startedAt)) fail('Nenhum foco em andamento.');
      if (done !== undefined && (!Number.isInteger(done) || done < 0)) fail('Tempo de foco inválido.');
      const minutes = Math.max(0, Math.min(state.focus.minutes, done ?? Infinity, Math.floor((ctx.now - state.focus.startedAt) / 60000)));
      const complete = minutes >= state.focus.minutes;
      const { startedAt: began } = state.focus;
      const rest = state.focus.rest || [];
      state.focus = null;
      const energyBefore = energyOf(state);
      // Os minutos contam no dia em que o foco começou.
      state.energyPoints += pointsFor(minutes, state.day.minutes);
      const gold = focusCoins(minutes, state.day.minutes);
      const brilhos = focusBrilhos(minutes, state.day.minutes);
      state.gold += gold;
      state.brilhos += brilhos;
      const reached = state.day.minutes < N.focus.streakMinutes && state.day.minutes + minutes >= N.focus.streakMinutes;
      state.day.minutes += minutes;
      state.totalMinutes += minutes;
      const week = weekStart(state.day.date);
      if (state.week?.start !== week) state.week = { start: week, minutes: 0 };
      state.week.minutes += minutes;
      if (reached) { state.week.days = (state.week.days || 0) + 1; if (state.week.days === 7) count(state, 'fullWeeks'); }
      const xp = minutes * N.focus.xpPerMinute;
      const trained = activeMonsters(state).filter(monster => !rest.includes(monster.instanceId));
      const levelUps = xp ? trained.map(monster => addMonsterXp(monster, xp)).filter(Boolean) : [];
      const resting = state.monsters.filter(monster => rest.includes(monster.instanceId));
      const plan = restPlan(resting, minutes);
      const rested = resting.map((monster, index) => {
        const from = lifeOf(monster);
        setLife(monster, plan[index].life);
        // Com a vida cheia, quem é da equipe treina o resto do tempo.
        const after = state.team.includes(monster.instanceId) ? Math.floor(minutes - plan[index].rested + 1e-6) * N.focus.xpPerMinute : 0;
        const levelUp = after ? addMonsterXp(monster, after) : null;
        if (levelUp) levelUps.push(levelUp);
        if (lifeOf(monster) > from) count(state, 'cared');
        return { instanceId: monster.instanceId, id: monster.id, from, to: lifeOf(monster), xp: after };
      });
      let streakGrew = false;
      if (state.day.minutes >= N.focus.streakMinutes && state.streak.lastDate !== state.day.date) {
        const goes = state.streak.lastDate === dayBefore(state.day.date);
        if (!goes && state.streak.count >= 7) state.stats.lostStreak = true;
        state.streak = goes ? { ...state.streak, count: state.streak.count + 1, lastDate: state.day.date } : { count: 1, lastDate: state.day.date };
        streakGrew = true;
        best(state, 'bestStreak', state.streak.count);
        if (state.streak.count === 7 && state.stats.lostStreak) state.stats.comeback = 1;
        const prize = Goals.streakPrize(state.streak.count, !state.specialEgg);
        if (prize) state.inbox.push({ id: `streak:${state.day.date}`, days: state.streak.count, prize: givePrize(state, ctx, prize) });
      }
      best(state, 'maxDay', state.day.minutes);
      if (complete && minutes >= 60) count(state, 'longFocus');
      if (minutes >= N.focus.minMinutes) {
        const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: state.timeZone || 'UTC', hour: '2-digit', hourCycle: 'h23' }).format(new Date(began)));
        const time = hour >= 4 && hour < 7 ? 'early' : hour >= 21 || hour < 4 ? 'late' : null;
        if (time && state.stats[`${time}Day`] !== state.day.date) { state.stats[`${time}Day`] = state.day.date; count(state, time); }
        advance(state, ctx, 'sessions', 1, state.day.date);
      }
      if (minutes) { advance(state, ctx, 'minutes', minutes, state.day.date); Sanctuary.focused(state, minutes, ctx.today); }
      if (reached) advance(state, ctx, 'days', 1, state.day.date);
      // O foco atravessou a meia-noite: agora sim o dia vira.
      newDay(state, ctx.today, ctx.data);
      return { minutes, complete, energy: energyOf(state) - energyBefore, gold, brilhos, xp, trained: trained.length, rested, levelUps, streakGrew, streak: state.streak.count };
    },

    'team.set'(state, { ids }) {
      if (state.focus) fail('Encerre o foco antes de mudar a equipe.');
      if (!Array.isArray(ids) || !ids.length || ids.length > teamSlots(state) || new Set(ids).size !== ids.length) fail('Equipe inválida.');
      const chosen = ids.map(id => state.monsters.find(monster => monster.instanceId === id));
      if (chosen.some(monster => !monster)) fail('Monstro não encontrado.');
      if (chosen.some(monster => sameSpecies(chosen, monster.id) > N.sameSpecies)) fail(`A equipe pode ter no máximo ${N.sameSpecies} monstros iguais.`);
      state.team = [...ids];
      return {};
    },

    'profile.set'(state, { monster, variant }) {
      if (!state.covers.owned.includes(coverOf(monster, variant))) fail('Você ainda não tem esta capa.');
      state.profile = { monster, variant };
      return {};
    },

    'cover.buy'(state, { cover }) {
      if (!unlocked(state, 'shop')) fail(`A loja abre no nível ${N.player.unlocks.shop}.`);
      if (state.covers.owned.includes(cover)) fail('Você já tem esta capa.');
      if (!state.covers.open.includes(cover)) fail('Esta capa ainda não foi liberada.');
      if (state.brilhos < N.covers.price) fail(`Faltam ${N.covers.price - state.brilhos} Brilhos para comprar esta capa.`);
      state.brilhos -= N.covers.price;
      state.covers.open = state.covers.open.filter(item => item !== cover);
      state.covers.owned.push(cover);
      return { cover };
    },

    'shop.freeze'(state) {
      if (!unlocked(state, 'shop')) fail(`A loja abre no nível ${N.player.unlocks.shop}.`);
      if (state.freezes >= N.freeze.max) fail(`Você já tem ${N.freeze.max}, o máximo.`);
      if (state.gold < N.freeze.price) fail(`Faltam ${N.freeze.price - state.gold} de ouro para comprar este item.`);
      state.gold -= N.freeze.price;
      state.freezes++;
      return {};
    },

    // Avisos já mostrados (Protetor usado, prêmios da sequência, missões e conquistas).
    'inbox.clear'(state, { ids }) {
      if (!Array.isArray(ids)) fail('Aviso não encontrado.');
      state.inbox = state.inbox.filter(news => !ids.includes(news.id));
      return {};
    },

    // A mensagem das capas recebidas (`giveOldSurprises`) já foi vista.
    'covers.seen'(state) { state.coverGift = []; return {}; },

    // A mensagem do XP do torneio (`giveOldCupXp`) já foi vista.
    'cup.seen'(state) { state.cupGift = null; return {}; },

    // O presente de agradecimento (`N.thanks`), uma vez por conta.
    'gift.thanks'(state) {
      if (!hasThanks(state)) fail('Este presente já foi recebido.');
      state.gifts.push(N.thanks.id);
      state.gold += N.thanks.gold;
      return { gold: N.thanks.gold };
    },
    'gift.newyear'(state, _, ctx) {
      if (!hasNewYear(state, ctx.today)) fail(state.gifts.includes(N.newYear.id) ? 'Este presente já foi recebido.' : 'Este presente não está disponível hoje.');
      state.gifts.push(N.newYear.id);
      state.gold += N.newYear.gold;
      state.brilhos += N.newYear.brilhos;
      return { gold: N.newYear.gold, brilhos: N.newYear.brilhos };
    },
    // O tema das telas. Vai com a conta para os outros aparelhos (js/tema.js).
    'settings.theme'(state, { theme }) {
      if (!N.themes.includes(theme)) fail('Tema não encontrado.');
      state.settings = { ...state.settings, theme };
      return {};
    },

    // Quais avisos a pessoa quer (rules/notices.js).
    'settings.notifications'(state, payload) {
      const saved = { ...state.settings.notifications };
      for (const key of ['focus', 'study', 'streak', 'friends']) if (key in payload) { if (typeof payload[key] !== 'boolean') fail('Preferência inválida.'); saved[key] = payload[key]; }
      if ('hour' in payload) { if (!Number.isInteger(payload.hour) || payload.hour < 8 || payload.hour > 21) fail('Horário inválido.'); saved.hour = payload.hour; }
      state.settings = { ...state.settings, notifications: saved };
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

    // Ovo da loja: qualquer monstro Comum, com a mesma chance, mesmo que a pessoa já tenha. Nasce no nível da parada mais avançada que ela já concluiu (1 a mais ou a menos).
    'shop.egg'(state, _, ctx) {
      // O ovo ganho de presente abre em qualquer nível.
      if (!state.freeEggs && !unlocked(state, 'shop')) fail(`A loja abre no nível ${N.player.unlocks.shop}.`);
      if (state.freeEggs > 0) state.freeEggs--;
      else {
        if (state.gold < N.shopEgg.price) fail(`Faltam ${N.shopEgg.price - state.gold} de ouro para comprar este ovo.`);
        state.gold -= N.shopEgg.price;
      }
      const level = bestLevel(state, ctx);
      count(state, 'eggs');
      const species = eggSpecies(ctx);
      return { monster: addMonster(state, ctx, species[ctx.randomInt(species.length)], bornLevel(ctx, { level })) };
    },

    // O ovo especial da sequência (`N.specialEgg`).
    'egg.special'(state, _, ctx) {
      if (state.specialEgg !== 'fechado') fail('Você não tem um ovo especial para abrir.');
      state.specialEgg = 'aberto';
      count(state, 'eggs');
      return { monster: addMonster(state, ctx, N.specialEgg.monster, bornLevel(ctx, { level: bestLevel(state, ctx) })) };
    },

    // Usa uma carta repetida para dar XP a outra igual. A usada some.
    'monster.feed'(state, { targetId, sourceId }) {
      if (state.focus) fail('Encerre o foco antes de usar uma carta repetida.');
      const target = state.monsters.find(monster => monster.instanceId === targetId);
      const source = state.monsters.find(monster => monster.instanceId === sourceId);
      if (!target || !source) fail('Monstro não encontrado.');
      if (target === source) fail('Escolha outra carta deste monstro.');
      if (target.id !== source.id) fail('Só dá para usar uma carta do mesmo monstro.');
      if (target.level >= N.maxMonsterLevel) fail('Este monstro já está no nível máximo.');
      const xp = feedXpOf(source);
      // Se a carta usada estava na equipe, a que recebe o XP fica no lugar dela.
      if (!state.team.includes(target.instanceId)) state.team = state.team.map(id => (id === source.instanceId ? target.instanceId : id));
      removeMonster(state, source);
      return { xp, levelUp: addMonsterXp(target, xp), level: target.level };
    },

    // Vende cartas repetidas. Fica sempre pelo menos uma de cada monstro, e as da equipe não entram.
    'monster.sellRepeated'(state, { instanceIds }) {
      if (state.focus) fail('Encerre o foco antes de trocar uma carta repetida.');
      if (!Array.isArray(instanceIds) || !instanceIds.length || new Set(instanceIds).size !== instanceIds.length) fail('Escolha as cartas repetidas que quer trocar.');
      const sold = instanceIds.map(id => state.monsters.find(monster => monster.instanceId === id));
      if (sold.some(monster => !monster)) fail('Monstro não encontrado.');
      if (sold.some(monster => state.team.includes(monster.instanceId))) fail('Tire a carta da equipe antes de trocá-la.');
      if (sold.some(monster => !state.monsters.some(other => other.id === monster.id && !sold.includes(other)))) fail('Você precisa ficar com pelo menos uma carta de cada monstro.');
      for (const monster of sold) removeMonster(state, monster);
      const gold = sold.length * N.repeated.gold;
      state.gold += gold;
      return { count: sold.length, gold };
    },

    // Curativo e Reviver, usados fora da luta.
    'item.use'(state, { item: id, instanceId }) {
      if (state.focus) fail('Encerre o foco antes de usar um item.');
      const item = N.care.find(entry => entry.id === id);
      if (!item || !(state.items[id] > 0)) fail('Você não tem este item.');
      const monster = state.monsters.find(entry => entry.instanceId === instanceId);
      if (!monster) fail('Monstro não encontrado.');
      const life = lifeOf(monster);
      if (item.revive ? life > 0 : life <= 0) fail(item.revive ? 'Este monstro não está desmaiado.' : 'Este monstro está desmaiado. Use Reviver ou comece um foco com ele na equipe.');
      if (life >= 1) fail('Este monstro já está com a vida cheia.');
      setLife(monster, item.revive || life + item.heal);
      if (!--state.items[id]) delete state.items[id];
      return { item: id, from: life, to: lifeOf(monster) };
    },

    'stop.story'(state, { stop: id }, ctx) {
      const { progress } = openStop(state, ctx, id, ['story']);
      progress.done = true;
      return {};
    },

    // Recomeça só o MonCards2. Conta, amigos, conversas e placar dos duelos ficam em outras tabelas e não mudam; o MonCards também não.
    'account.reset'(state, { confirm }, ctx) {
      if (confirm !== 'RECOMECAR') fail('Confirme que quer recomeçar.');
      const { timeZone, timeZoneChangedAt, settings, gifts } = state;
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, createState(ctx), { timeZone, timeZoneChangedAt, settings, gifts });
      return {};
    },

    'talk.seen'(state, { id }) {
      if (!TALKS.includes(id)) fail('Conversa não encontrada.');
      if (!state.talks.includes(id)) state.talks.push(id);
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
      progress.done = true;
      return openChest(state, ctx, stop.level);
    },

    'stop.egg'(state, { stop: id }, ctx) {
      const { stop, progress } = openStop(state, ctx, id, ['egg']);
      if (progress.done) fail('Este ovo já foi aberto.');
      pay(state, stop.cost);
      const partner = stop.partner && N.partnerOf[state.starter];
      // Quem já tem todos recebe um repetido: o ovo nunca pode travar o caminho.
      const missing = missingSpecies(state, ctx);
      const species = missing.length ? missing : eggSpecies(ctx);
      const chosen = species.includes(partner) ? partner : species[ctx.randomInt(species.length)];
      count(state, 'eggs');
      progress.done = true;
      return { monster: addMonster(state, ctx, chosen, bornLevel(ctx, stop)) };
    },

    'stop.fight'(state, { stop: id, item, live }, ctx) {
      const { stop, progress } = openStop(state, ctx, id, ['fight', 'boss', 'tournament']);
      if (progress.done) fail('Você já venceu esta parada.');
      const index = progress.wins;
      pay(state, stop.cost);
      if (!progress.seen.includes(index)) progress.seen.push(index);
      if (live === true) return beginLive(state, ctx, stop, index, item);
      return fightOutcome(state, ctx, stop, progress, index, battle(state, ctx, fightsOf(stop)[index].foes, item));
    },

    'stop.platinum'(state, { stop: id, item, live }, ctx) {
      const { stop, progress } = openStop(state, ctx, id, ['fight']);
      if (!progress.done) fail('Vença as três lutas desta parada primeiro.');
      if (!unlocked(state, 'platinum')) fail(`As lutas de platina abrem no nível ${N.player.unlocks.platinum}.`);
      if (progress.platinum) fail('Você já conquistou a platina desta parada.');
      pay(state, stop.platinum.cost);
      progress.platinumSeen = true;
      if (live === true) return beginLive(state, ctx, stop, 'platinum', item);
      return platinumOutcome(state, ctx, progress, battle(state, ctx, stop.platinum.foes, item));
    }
  };

  // O que pode acontecer com uma luta aberta, sem encerrá-la.
  const DURING_FIGHT = new Set(['fight.finish', 'talk.seen', 'inbox.clear', 'covers.seen', 'cup.seen', 'settings.notifications', 'settings.theme']);

  // Devolve um estado novo; o recebido nunca é alterado (se a ação falhar, nada muda).
  function applyAction(state, action, payload, ctx) {
    if (!Object.hasOwn(actions, action)) fail('Ação desconhecida.');
    const next = clone(upgradeState(state, ctx.data));
    // Pedir uma luta com outra aberta devolve a que já existe, sem gastar nada: nenhuma luta acaba sem a pessoa ver.
    if (next.fight && payload?.live && ['stop.fight', 'stop.platinum'].includes(action)) return { state: next, result: { fight: clone(next.fight) } };
    // Luta ao vivo abandonada: termina no automático antes de o jogo seguir.
    if (next.fight && !DURING_FIGHT.has(action)) settleLive(next, ctx, auto);
    newDay(next, ctx.today, ctx.data);
    const result = actions[action](next, payload || {}, ctx);
    Goals.award(next, ctx.data);
    return { state: next, result };
  }

  const api = {
    SCHEMA, HEROES, TALKS, GameError, coveredStreak, focusBrilhos, count, best, advance, coverOf, award: Goals.award, createState, applyAction, energyOf, stopById, progressOf, playerLevel, unlocked, teamSlots, cardSlots,
    upgradeState, daysIn, profileOf, duoStreak, duoStart, duoBroken, duel, minutesThisWeek, weekStart,
    isOpen, missingSpecies, activeMonsters, minutesToday, streakNow, fightsOf, fightCost, pointsFor, itemById, lifeOf, newDay, restPlan, tiredTeam, focusCoins, feedXpOf, hasReplay, hasThanks, hasNewYear, replayOf, fightTeams, DURING_FIGHT
  };
  root.MC2Game = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
