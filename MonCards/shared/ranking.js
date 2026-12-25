(function (root) {
  'use strict';

  // Ranking: troféus, ligas e temporadas mensais. Regras puras, usadas pelo servidor
  // (ação ranked.battle) e pelo site (para mostrar). Os números ficam em economy.ranked.
  //
  // state.ranked (null em quem nunca disputou, inclusive contas antigas):
  //   { season, trophies, best, wins, losses, draws, totalWins, totalLosses, totalDraws, lastOpponent }
  // wins/losses/draws são da temporada; best e total* são de sempre. A tabela public.ranking é só
  // uma cópia para as listas: quem decide é o estado do jogador.

  const rules = () => root.MonCardsEconomy.economy.ranked;
  const count = value => (Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0);
  const SEASON = /^\d{4}-(0[1-9]|1[0-2])$/;

  // A temporada é o mês em UTC: começa e termina na mesma hora para todos.
  const seasonOf = now => new Date(now).toISOString().slice(0, 7);

  function seasonEnd(season) {
    const [year, month] = season.split('-').map(Number);
    return Date.UTC(year, month, 1);
  }

  function monthsBetween(from, to) {
    const [fromYear, fromMonth] = from.split('-').map(Number);
    const [toYear, toMonth] = to.split('-').map(Number);
    return (toYear - fromYear) * 12 + (toMonth - fromMonth);
  }

  // Na virada, o que passa de `softResetAbove` cai pela metade (uma vez por mês que passou).
  function softReset(trophies, months) {
    const { softResetAbove } = rules();
    let value = count(trophies);
    for (let i = 0; i < months && value > softResetAbove; i++) value = softResetAbove + Math.floor((value - softResetAbove) / 2);
    return value;
  }

  // Situação do jogador na temporada pedida, sem alterar o que foi recebido.
  function current(saved, season) {
    const data = saved && typeof saved === 'object' ? saved : {};
    const from = typeof data.season === 'string' && SEASON.test(data.season) ? data.season : season;
    const months = Math.max(0, monthsBetween(from, season));
    const same = months === 0;
    return {
      season,
      trophies: softReset(data.trophies, months),
      best: count(data.best),
      wins: same ? count(data.wins) : 0,
      losses: same ? count(data.losses) : 0,
      draws: same ? count(data.draws) : 0,
      totalWins: count(data.totalWins),
      totalLosses: count(data.totalLosses),
      totalDraws: count(data.totalDraws),
      lastOpponent: typeof data.lastOpponent === 'string' ? data.lastOpponent : null
    };
  }

  // Vencer alguém mais forte vale mais; perder para alguém mais forte custa menos.
  function trophyChange(outcome, mine, theirs) {
    const { winTrophies, lossTrophies, winRange, lossRange } = rules();
    const expected = 1 / (1 + 10 ** ((theirs - mine) / 400));
    const clamp = (value, [min, max]) => Math.max(min, Math.min(max, Math.round(value)));
    if (outcome === 'win') return clamp(winTrophies * 2 * (1 - expected), winRange);
    if (outcome === 'loss') return -Math.min(mine, clamp(lossTrophies * 2 * expected, lossRange));
    return 0;
  }

  function applyResult(ranked, outcome, theirs, opponentId) {
    const change = trophyChange(outcome, ranked.trophies, theirs);
    const next = { ...ranked, trophies: ranked.trophies + change, lastOpponent: opponentId };
    next.best = Math.max(ranked.best, next.trophies);
    const [season, total] = { win: ['wins', 'totalWins'], loss: ['losses', 'totalLosses'], draw: ['draws', 'totalDraws'] }[outcome];
    next[season]++;
    next[total]++;
    return { ranked: next, change };
  }

  function leagueFor(trophies) {
    const { leagues } = rules();
    const index = Math.max(0, leagues.findLastIndex
      ? leagues.findLastIndex(league => trophies >= league.min)
      : leagues.filter(league => trophies >= league.min).length - 1);
    return { ...leagues[index], next: leagues[index + 1] || null };
  }

  // Batalhas ranqueadas do dia: as gratuitas mais uma a cada bloco de estudo geral.
  function quota(daily) {
    const { freeBattlesPerDay, studyMinutesPerExtra } = rules();
    const total = freeBattlesPerDay + Math.floor(count(daily?.generalMinutes) / studyMinutesPerExtra);
    const used = count(daily?.rankedUsed);
    return { total, used, left: Math.max(0, total - used) };
  }

  // Linha da tabela public.ranking correspondente ao estado.
  const rowFor = ranked => ({
    season: ranked.season,
    trophies: ranked.trophies,
    best_trophies: ranked.best,
    wins: ranked.wins,
    losses: ranked.losses,
    draws: ranked.draws,
    total_wins: ranked.totalWins,
    total_losses: ranked.totalLosses,
    total_draws: ranked.totalDraws
  });

  const api = { seasonOf, seasonEnd, current, trophyChange, applyResult, leagueFor, quota, rowFor };
  root.MonCardsRanking = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
