// Objetivos: conquistas (badges), missões sorteadas e prêmios da sequência. Só definições e contas;
// quem entrega os prêmios é rules/game.js.
(function (root) {
  'use strict';

  const N = root.MC2Numbers || require('./numbers.js');

  // ---------- conquistas ----------

  const sum = list => list.reduce((total, value) => total + value, 0);
  const stopsOf = state => Object.values(state.stops);
  const stat = (state, name) => state.stats?.[name] || 0;
  const species = state => [...new Set(state.monsters.map(monster => monster.id))];
  const wins = state => sum(stopsOf(state).map(stop => stop.wins || 0));
  const doneStop = (state, data, test) => (data.region.stops.some(stop => test(stop) && state.stops[stop.id]?.done) ? 1 : 0);
  const bossIs = id => stop => stop.kind === 'boss' && stop.fights[0].foes[0].monsterId === id;
  const teamLevel = state => { const team = state.team.map(id => state.monsters.find(monster => monster.instanceId === id)).filter(Boolean); return team.length < 3 ? 0 : Math.min(...team.map(monster => monster.level)); };

  // `levels`: valor de cada nível (bronze, prata, ouro); as de um nível só são de ouro. `unit` aparece depois do número.
  const badge = (group, id, name, text, levels, unit, value) => Object.freeze({ group, id, name, text, levels: Object.freeze(levels), unit, value });
  const BADGES = Object.freeze([
    badge('foco', 'chama', 'Chama Viva', 'Sua maior sequência de foco', [7, 30, 100], 'dias', state => stat(state, 'bestStreak')),
    badge('foco', 'foco', 'Mestre do Foco', 'Tempo total de foco', [10, 50, 200], 'horas', state => Math.floor(state.totalMinutes / 60)),
    badge('foco', 'maratona', 'Maratonista', 'Foco em um só dia', [1, 2, 3], 'horas', state => Math.floor(stat(state, 'maxDay') / 60)),
    badge('foco', 'semana', 'Semana Cheia', 'Semanas com foco nos 7 dias', [1, 5, 20], '', state => stat(state, 'fullWeeks')),
    badge('foco', 'alvo', 'Sem Pausa', 'Focos de 1 hora ou mais, até o fim', [5, 25, 100], '', state => stat(state, 'longFocus')),
    badge('foco', 'sol', 'Madrugador', 'Dias em que você começou a focar entre 4h e 7h', [1, 10, 30], 'dias', state => stat(state, 'early')),
    badge('foco', 'lua', 'Coruja', 'Dias em que você começou a focar depois das 21h', [1, 10, 30], 'dias', state => stat(state, 'late')),
    badge('foco', 'volta', 'Volta por Cima', 'Perder uma sequência de 7 dias e chegar a 7 de novo', [1], '', state => stat(state, 'comeback')),
    badge('aventura', 'espada', 'Aventureiro', 'Lutas da Jornada vencidas', [10, 35, 67], '', wins),
    badge('aventura', 'platina', 'Platinado', 'Lutas de platina vencidas', [1, 10, 20], '', state => stopsOf(state).filter(stop => stop.platinum).length),
    badge('aventura', 'mapa', 'Explorador', 'Paradas concluídas', [10, 20, 34], '', state => stopsOf(state).filter(stop => stop.done).length),
    badge('aventura', 'invicto', 'Invicto', 'Vitórias seguidas na Jornada', [5, 15, 30], '', state => stat(state, 'bestRun')),
    badge('aventura', 'fio', 'Por um Fio', 'Vencer na Jornada com só um monstro de pé', [1, 10, 25], '', state => stat(state, 'narrow')),
    badge('aventura', 'golias', 'Gigante Caiu', 'Vencer na Jornada uma equipe de nível maior que a sua', [1, 10, 25], '', state => stat(state, 'giants')),
    badge('aventura', 'bau', 'Caça-Tesouros', 'Baús abertos', [1, 5, 15], '', state => stat(state, 'chests')),
    badge('aventura', 'trofeu', 'Campeão', 'Vencer o torneio da cidade', [1], '', (state, data) => doneStop(state, data, stop => stop.kind === 'tournament')),
    badge('aventura', 'tempestade', 'Domador da Tempestade', 'Derrotar o chefe Zaptor', [1], '', (state, data) => doneStop(state, data, bossIs('Zaptor'))),
    badge('aventura', 'raio', 'Coração de Raio', 'Derrotar o chefe Voltik', [1], '', (state, data) => doneStop(state, data, bossIs('Voltik'))),
    badge('monstros', 'cartas', 'Colecionador', 'Monstros diferentes na coleção', [5, 10, 13], '', state => species(state).length),
    badge('monstros', 'treinador', 'Treinador', 'Nível mais alto de um monstro', [10, 25, 50], '', state => Math.max(0, ...state.monsters.map(monster => monster.level))),
    badge('monstros', 'elite', 'Equipe de Elite', 'Nível dos três monstros da equipe', [10, 20, 35], '', teamLevel),
    badge('monstros', 'elementos', 'Seis Elementos', 'Elementos diferentes na coleção', [2, 4, 6], '', (state, data) => new Set(species(state).map(id => data.monsters.find(monster => monster.id === id)?.element).filter(Boolean)).size),
    badge('monstros', 'ovo', 'Chocadeira', 'Ovos abertos', [3, 10, 25], '', state => stat(state, 'eggs')),
    badge('monstros', 'cuidado', 'Bom Cuidador', 'Monstros que recuperaram vida descansando', [10, 50, 200], '', state => stat(state, 'cared')),
    badge('amigos', 'torcida', 'Bom Amigo', 'Dias em que você torceu por alguém', [5, 25, 100], 'dias', state => stat(state, 'cheerDays')),
    badge('amigos', 'dupla', 'Dupla Imbatível', 'Maior sequência em dupla', [7, 30, 60], 'dias', state => stat(state, 'bestDuo')),
    badge('amigos', 'popular', 'Turma Grande', 'Amigos', [3, 10, 20], '', state => stat(state, 'mostFriends')),
    badge('amigos', 'duelo', 'Duelista', 'Duelos vencidos', [5, 25, 100], '', state => stat(state, 'duels')),
    badge('amigos', 'vitrine', 'Vitrine', 'Capas de perfil', [3, 8, 15], '', state => state.covers?.owned.length || 0),
    badge('amigos', 'missao', 'Missão Cumprida', 'Missões completas', [10, 50, 200], '', state => stat(state, 'missions'))
  ]);
  const badgeById = id => BADGES.find(item => item.id === id);

  // Dá as conquistas alcançadas. Quem ganhou não perde mais, mesmo se o número cair (ex.: mudar a equipe).
  function award(state, data) {
    if (!data) return state;
    for (const item of BADGES) {
      const value = item.value(state, data);
      const tier = item.levels.filter(level => value >= level).length;
      if (tier <= (state.badges[item.id] || 0)) continue;
      state.badges[item.id] = tier;
      state.inbox = [...state.inbox.filter(news => news.badge !== item.id), { id: `badge:${item.id}:${tier}`, badge: item.id, tier }];
    }
    return state;
  }

  // ---------- missões ----------

  // `days`: quantos dias o período precisa ter pela frente (contando hoje) para a missão ser justa.
  const mission = (id, metric, target, days = 1) => Object.freeze({ id, metric, target, days });
  const MISSIONS = Object.freeze({
    day: Object.freeze([mission('d-foco30', 'minutes', 30), mission('d-foco45', 'minutes', 45), mission('d-focos2', 'sessions', 2), mission('d-luta1', 'wins', 1), mission('d-torcida', 'cheers', 1)]),
    week: Object.freeze([mission('w-dias5', 'days', 5, 5), mission('w-foco180', 'minutes', 180, 4), mission('w-foco240', 'minutes', 240, 5), mission('w-lutas5', 'wins', 5, 3)]),
    month: Object.freeze([mission('m-foco900', 'minutes', 900, 15), mission('m-dias15', 'days', 15, 20), mission('m-lutas15', 'wins', 15, 15)])
  });
  // Missões com data marcada (MISSOES.md): iguais para todos, no lugar do sorteio. A semana vale pela segunda-feira. Se a missão não
  // servir para a pessoa (sem amigos, mapa vencido), vale o sorteio. As de `DATED` só saem aqui.
  const DATED = Object.freeze({ day: Object.freeze([mission('d-foco20', 'minutes', 20), mission('d-luta2', 'wins', 2)]), week: Object.freeze([]), month: Object.freeze([]) });
  const CALENDAR = Object.freeze({
    day: Object.freeze({ '2027-01-01': 'd-foco20', '2027-01-02': 'd-luta1', '2027-01-03': 'd-foco30', '2027-01-04': 'd-focos2', '2027-01-05': 'd-torcida', '2027-01-06': 'd-luta2', '2027-01-07': 'd-foco45' }),
    week: Object.freeze({ '2027-01-04': 'w-dias5' }),
    month: Object.freeze({})
  });
  const PERIODS = Object.freeze(Object.keys(MISSIONS));
  const missionById = (period, id) => [...MISSIONS[period], ...DATED[period]].find(item => item.id === id);

  function weekStart(date) {
    const day = new Date(`${date}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
    return day.toISOString().slice(0, 10);
  }
  const periodKey = (period, date) => (period === 'day' ? date : period === 'week' ? weekStart(date) : date.slice(0, 7));
  function daysLeft(period, date) {
    if (period === 'day') return 1;
    const day = new Date(`${date}T12:00:00Z`);
    if (period === 'week') return 7 - (day.getUTCDay() + 6) % 7;
    return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate() - day.getUTCDate() + 1;
  }
  // Lutas do mapa que ainda dão para vencer; as platinas só contam depois de abrirem.
  function fightsLeft(state, data, platinum) {
    return sum(data.region.stops.map(stop => {
      const progress = state.stops[stop.id];
      return (stop.fights?.length || 0) - Math.min(progress?.wins || 0, stop.fights?.length || 0) + (platinum && stop.platinum && !progress?.platinum ? 1 : 0);
    }));
  }
  // O sorteio sai da conta e do período: o servidor e a tela chegam sempre à mesma missão.
  function draw(text, size) {
    let hash = 2166136261;
    for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
    hash = Math.imul(hash ^ hash >>> 15, 2246822507) >>> 0;
    return ((hash ^ hash >>> 13) >>> 0) % size;
  }
  function refreshMissions(state, today, data, platinum) {
    if (!data || !state.demoDone) return state;
    for (const period of PERIODS) {
      const key = periodKey(period, today);
      const old = state.missions[period];
      if (old && old.key >= key) continue;
      const left = daysLeft(period, today);
      const fits = item => item.days <= left && (item.metric !== 'wins' || fightsLeft(state, data, platinum) >= item.target) && (item.metric !== 'cheers' || stat(state, 'friends') > 0);
      const pool = MISSIONS[period].filter(item => item.id !== old?.id && fits(item));
      const dated = missionById(period, CALENDAR[period][key]);
      const chosen = dated && fits(dated) ? dated : pool.length ? pool[draw(`${state.createdAt}|${key}`, pool.length)] : null;
      state.missions[period] = { key, id: chosen?.id || null, value: 0, done: false };
    }
    return state;
  }
  // Soma nas missões do período em que `date` cai. Devolve as que acabaram de ser cumpridas.
  function advance(state, metric, amount, date) {
    const finished = [];
    for (const period of PERIODS) {
      const current = state.missions[period];
      const item = current?.id && missionById(period, current.id);
      if (!item || current.done || item.metric !== metric || current.key !== periodKey(period, date)) continue;
      current.value = Math.min(item.target, current.value + amount);
      if (current.value < item.target) continue;
      current.done = true;
      finished.push({ period, id: item.id, key: current.key });
    }
    return finished;
  }

  // ---------- sequência ----------

  // Prêmio de chegar a `days` dias, ou null. `special`: a pessoa ainda não ganhou o ovo especial.
  function streakPrize(days, special = false) {
    if (special === true && days >= N.specialEgg.streak) return { ...streakPrize(days), special: true };
    const { milestones, after } = N.streak;
    if (milestones[days]) return milestones[days];
    const last = Math.max(...Object.keys(milestones).map(Number));
    return days > last && (days - last) % after.every === 0 ? after.prize : null;
  }
  // Próximos prêmios depois de `count` dias: [{ days, prize }].
  function nextPrizes(count, size = 1, special = false) {
    const list = [];
    for (let days = count + 1; list.length < size; days++) { const prize = streakPrize(days, special); if (prize) list.push({ days, prize }); if (prize?.special) special = false; }
    return list;
  }

  const api = { BADGES, badgeById, award, MISSIONS, CALENDAR, PERIODS, missionById, refreshMissions, advance, daysLeft, periodKey, streakPrize, nextPrizes };
  root.MC2Goals = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
