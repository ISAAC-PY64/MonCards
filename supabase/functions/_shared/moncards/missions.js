(function (root) {
  'use strict';

  // Missões do Início e linha do tempo das recompensas da sequência.
  // Funções puras sobre o estado do jogador: rodam no site, nos testes e (no futuro) no servidor.
  // O catálogo fica em data/missions.json. Por enquanto as missões não dão recompensa, só
  // mostram o progresso; o registro por dia (state.dayLog) é gravado pelo servidor.

  const PERIODS = ['daily', 'weekly', 'monthly'];
  const METRICS = ['studyMinutes', 'studyDays', 'reviews', 'languageWords', 'battles', 'streak'];

  function validMission(mission) {
    return Boolean(mission && typeof mission.id === 'string' && PERIODS.includes(mission.period) &&
      /^\d{4}-\d{2}-\d{2}$/.test(mission.start) && /^\d{4}-\d{2}-\d{2}$/.test(mission.end) && mission.start <= mission.end &&
      METRICS.includes(mission.metric) && Number.isFinite(Number(mission.target)) && Number(mission.target) > 0 &&
      typeof mission.title === 'string');
  }

  // Missões que valem hoje, por período (só os períodos que têm missão).
  function activeMissions(catalog, today) {
    const list = (catalog?.missions || []).filter(validMission).filter(mission => mission.start <= today && today <= mission.end);
    const groups = {};
    for (const period of PERIODS) {
      const items = list.filter(mission => mission.period === period);
      if (items.length) groups[period] = items;
    }
    return groups;
  }

  // As missões diárias do mesmo grupo da missão de hoje (a faixa de dias da semana).
  function dailyStrip(catalog, today) {
    const list = (catalog?.missions || []).filter(validMission).filter(mission => mission.period === 'daily');
    const current = list.find(mission => mission.start <= today && today <= mission.end);
    if (!current || !current.group) return current ? [current] : [];
    return list.filter(mission => mission.group === current.group).sort((a, b) => a.start.localeCompare(b.start));
  }

  // Datas de start a end (inclusive), no máximo 62 dias.
  function datesBetween(start, end) {
    const dates = [];
    const day = new Date(`${start}T12:00:00Z`);
    while (dates.length < 62) {
      const value = day.toISOString().slice(0, 10);
      if (value > end) break;
      dates.push(value);
      day.setUTCDate(day.getUTCDate() + 1);
    }
    return dates;
  }

  // O que o jogador fez num dia. O dia de hoje também olha o `daily` (estados de antes do dayLog).
  function dayTotals(state, date) {
    const log = state?.dayLog?.[date] || {};
    const daily = state?.daily?.date === date ? state.daily : null;
    return {
      minutes: Math.max(Number(log.minutes) || 0, Number(daily?.generalMinutes) || 0),
      reviews: Number(log.reviews) || 0,
      words: Math.max(Number(log.words) || 0, Array.isArray(daily?.languageWords) ? daily.languageWords.length : 0)
    };
  }

  // ctx: { today, yesterday, userId, challenges, dateOf(iso) -> AAAA-MM-DD no fuso do jogador }
  function progress(mission, state, ctx = {}) {
    const target = Number(mission.target);
    const dates = datesBetween(mission.start, mission.end);
    const sum = field => dates.reduce((total, date) => total + dayTotals(state, date)[field], 0);
    let value = 0;
    switch (mission.metric) {
      case 'studyMinutes': value = sum('minutes'); break;
      case 'reviews': value = sum('reviews'); break;
      case 'languageWords': value = sum('words'); break;
      case 'studyDays': {
        const minimum = Number(mission.minMinutes) || 1;
        value = dates.filter(date => dayTotals(state, date).minutes >= minimum).length;
        break;
      }
      case 'battles': {
        const dateOf = typeof ctx.dateOf === 'function' ? ctx.dateOf : iso => String(iso || '').slice(0, 10);
        value = (ctx.challenges || []).filter(challenge => challenge?.status === 'completed' && challenge.resolved_at &&
          (!ctx.userId || challenge.challenger_id === ctx.userId || challenge.opponent_id === ctx.userId) &&
          dates.includes(dateOf(challenge.resolved_at))).length;
        break;
      }
      case 'streak': {
        const streak = state?.streak || {};
        value = typeof streak.lastDate === 'string' && ctx.yesterday && streak.lastDate >= ctx.yesterday ? Number(streak.count) || 0 : 0;
        break;
      }
      default: value = 0;
    }
    return { value: Math.min(value, target), target, done: value >= target, unit: mission.metric };
  }

  // ---------- sequência ----------

  const CHEST_NAMES = { basico: 'Baú básico', intermediario: 'Baú intermediário', avancado: 'Baú avançado' };
  const COSMETIC_NAMES = { frame: 'Moldura especial', title: 'Título especial', effect: 'Efeito especial', aura: 'Aura especial', exclusive: 'Item exclusivo' };

  function cosmeticName(id) {
    const key = Object.keys(COSMETIC_NAMES).find(name => String(id).includes(`-${name}-`));
    return key ? COSMETIC_NAMES[key] : 'Item especial';
  }

  // Próximos marcos da sequência, a partir do próximo. Um marco com ovo que o jogador ainda não
  // ganhou aparece como "Recompensa misteriosa" (o ovo é surpresa).
  function streakTimeline(state, economy, { today, yesterday, count: maxCount = 5 } = {}) {
    const streak = state?.streak || {};
    const alive = typeof streak.lastDate === 'string' && yesterday && streak.lastDate >= yesterday;
    const current = alive ? Number(streak.count) || 0 : 0;
    const studiedToday = typeof streak.lastDate === 'string' && today && streak.lastDate >= today;
    const granted = new Set(state?.rewardsGranted || []);
    const milestones = Object.keys(economy.streakMilestones).map(Number).sort((a, b) => a - b);
    const repeat = economy.streakRepeat;
    const days = [];
    for (const day of milestones) if (day > current) days.push(day);
    for (let day = repeat.after + repeat.every; days.length < maxCount; day += repeat.every) if (day > current) days.push(day);
    const upcoming = days.slice(0, maxCount).map(day => {
      const reward = economy.streakMilestones[day] || repeat.reward;
      const mystery = Boolean(reward.egg && !(reward.eggOnce && granted.has(`egg:${reward.egg}`)));
      const parts = [];
      if (reward.coins) parts.push(`${reward.coins} moedas`);
      if (reward.chest) parts.push(CHEST_NAMES[reward.chest] || 'Baú');
      if (reward.cosmetic) parts.push(cosmeticName(reward.cosmetic));
      return { days: day, mystery, label: mystery ? 'Recompensa misteriosa' : parts.join(' + '), remaining: day - current };
    });
    return { current, studiedToday, upcoming };
  }

  const api = { activeMissions, dailyStrip, progress, dayTotals, streakTimeline, validMission, datesBetween };
  root.MonCardsMissions = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
