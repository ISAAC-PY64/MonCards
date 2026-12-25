'use strict';

// Aba Ranking: batalha ranqueada, liga, temporada e as listas dos melhores jogadores.
// O servidor escolhe o adversário e calcula tudo (ação ranked.battle); aqui só mostramos.

const Ranking = { board: 'season', data: {}, request: 0 };
const LEAGUE_ICONS = { madeira: '🪵', bronze: '🥉', prata: '🥈', ouro: '🥇', diamante: '💎', mestre: '👑' };
const RANKING_BOARDS = { season: 'Temporada', general: 'Geral' };

const currentSeason = () => MonCardsRanking.seasonOf(Date.now());
const myRanked = () => MonCardsRanking.current(App.state?.ranked, currentSeason());
const seasonName = season => new Date(`${season}-15T12:00:00Z`).toLocaleDateString(MonCardsI18n.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });

async function loadRanking(board = Ranking.board) {
  const request = ++Ranking.request;
  const mine = myRanked();
  const played = board === 'season' ? mine.wins + mine.losses + mine.draws : mine.totalWins + mine.totalLosses + mine.totalDraws;
  try {
    const [rows, above] = await Promise.all([
      Backend.ranking.list(board, mine.season),
      played ? Backend.ranking.countAbove(board, mine.season, board === 'season' ? mine.trophies : mine.totalWins) : null
    ]);
    if (request !== Ranking.request) return;
    Ranking.data[board] = { rows, position: above === null ? null : above + 1 };
  } catch (error) {
    if (request !== Ranking.request) return;
    console.warn('MonCards: ranking', error);
    Ranking.data[board] = { error: true, rows: [] };
  }
  if (App.view === 'ranking' && App.session) render();
}

function rankingOpened() {
  loadRanking();
}

function rankingRowHtml(row, board, rank) {
  const mine = row.user_id === myId();
  const league = MonCardsRanking.leagueFor(row.trophies);
  const detail = board === 'season'
    ? `${LEAGUE_ICONS[league.id]} ${esc(league.name)} · ${plural(Number(row.wins), 'vitória', 'vitórias')}`
    : `Melhor marca: ${Number(row.best_trophies)} troféus`;
  return `<li class="ranking-row${mine ? ' is-me' : ''}"${mine ? ' aria-current="true"' : ''}>
    <b class="ranking-position">${rank}º</b>
    <span class="ranking-player"><b><span translate="no">${esc(row.profile?.display_name || MonCardsI18n.tr('Jogador'))}</span>${mine ? ' (você)' : ''}</b><small><span translate="no">@${esc(row.profile?.username || '—')}</span> · ${detail}</small></span>
    <b class="ranking-score">${board === 'season' ? `🏆 ${Number(row.trophies)}` : plural(Number(row.total_wins), 'vitória', 'vitórias')}</b></li>`;
}

function rankingListHtml() {
  const board = Ranking.board;
  const data = Ranking.data[board];
  if (!data) return '<p class="muted" role="status">Carregando o ranking…</p>';
  if (data.error) return '<p role="status">Não foi possível carregar o ranking. <button class="link" type="button" data-ranking-reload>Tentar de novo</button></p>';
  if (!data.rows.length) return '<p class="muted">Ninguém disputou ainda. A primeira batalha pode ser a sua!</p>';
  // Quem tem a mesma pontuação divide a mesma posição.
  const score = row => (board === 'season' ? row.trophies : row.total_wins);
  let rank = 0;
  const items = data.rows.map((row, index) => {
    if (!index || score(row) !== score(data.rows[index - 1])) rank = index + 1;
    const position = rank;
    return safeHtml('uma linha do ranking', () => rankingRowHtml(row, board, position), '');
  }).join('');
  return `${data.position ? `<p>Sua posição: <b>${data.position}º</b></p>` : '<p class="muted">Você ainda não aparece nesta lista: dispute uma batalha ranqueada.</p>'}
    <ol class="ranking-list">${items}</ol>`;
}

function rankingView() {
  const rules = ECON.ranked;
  const mine = myRanked();
  const league = MonCardsRanking.leagueFor(mine.trophies);
  const quota = MonCardsRanking.quota(dailyView());
  const problem = teamProblem();
  const progress = league.next ? Math.round((mine.trophies - league.min) / (league.next.min - league.min) * 100) : 100;
  const end = new Date(MonCardsRanking.seasonEnd(mine.season));
  return `<h1 tabindex="-1" id="rankingHeading">Ranking</h1>
    ${problem ? `<div class="panel notice">${esc(problem)} <button class="link" data-view="monstros">Ir para Monstros</button></div>` : ''}
    <section class="panel ranked-card" aria-label="Sua temporada">
      <div class="ranked-league"><span class="ranked-league-icon" aria-hidden="true">${LEAGUE_ICONS[league.id]}</span>
        <div><small>Liga</small><h2>${esc(league.name)}</h2></div>
        <div class="ranked-trophies"><small>Troféus</small><b>🏆 ${mine.trophies}</b></div></div>
      <div class="bar" role="progressbar" aria-label="Progresso para a próxima liga" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div>
      <small>${league.next ? `Faltam ${league.next.min - mine.trophies} troféus para a liga ${esc(league.next.name)}.` : 'Você está na liga mais alta!'}</small>
      <p>Temporada de ${esc(seasonName(mine.season))}: <b>${plural(mine.wins, 'vitória', 'vitórias')}</b>, ${plural(mine.losses, 'derrota', 'derrotas')}${mine.draws ? `, ${plural(mine.draws, 'empate', 'empates')}` : ''} · termina em ${esc(end.toLocaleString(MonCardsI18n.locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</p>
      <button class="btn gold" type="button" id="rankedBattle" ${problem || !quota.left ? 'disabled' : ''}>Batalhar pelo ranking</button>
      <p class="muted">${quota.left ? `${quota.left === 1 ? 'Resta 1 batalha' : `Restam ${quota.left} batalhas`} hoje.` : 'Você usou todas as batalhas de hoje.'}
        São ${rules.freeBattlesPerDay} por dia, mais uma a cada ${rules.studyMinutesPerExtra} minutos de estudo geral (até ${ECON.study.dailyLimitMinutes} minutos).</p>
      <details><summary>Como funciona</summary>
        <p>O servidor escolhe um adversário com troféus parecidos, e a sua equipe ativa luta contra a dele na hora, com os níveis reais. Não há aposta, e quem é escolhido como adversário não perde nada.</p>
        <p>A vitória vale cerca de ${rules.winTrophies} troféus e a derrota tira cerca de ${rules.lossTrophies}: vencer alguém mais forte vale mais. Na virada do mês, o que passar de ${rules.softResetAbove} troféus cai pela metade.</p>
        <p>Ligas: ${rules.leagues.map(item => `${LEAGUE_ICONS[item.id]} ${esc(item.name)} (${item.min})`).join(' · ')}</p></details>
    </section>
    <section class="panel" aria-label="Melhores jogadores"><h2>Melhores jogadores</h2>
      <div class="ranking-tabs" role="group" aria-label="Tipo de ranking">${Object.entries(RANKING_BOARDS).map(([id, label]) =>
        `<button class="btn ${Ranking.board === id ? '' : 'alt'}" type="button" data-ranking-board="${id}" aria-pressed="${Ranking.board === id}">${label}</button>`).join('')}</div>
      <p class="muted">${Ranking.board === 'season' ? 'Os 100 com mais troféus nesta temporada.' : 'Os 100 com mais vitórias ranqueadas desde o começo.'}</p>
      ${rankingListHtml()}</section>`;
}

async function rankingClick(target, data) {
  if (data.rankingBoard in RANKING_BOARDS) {
    Ranking.board = data.rankingBoard;
    render();
    await loadRanking();
    return true;
  }
  if (target.hasAttribute('data-ranking-reload')) { await loadRanking(); return true; }
  if (target.id !== 'rankedBattle') return false;
  const result = await run('ranked.battle');
  if (!result) return true;
  Battle.replay = {
    challenge: { id: null, challenger_id: myId(), opponent_id: null, challenger_name: App.profile.display_name, opponent_name: result.opponent.name, mode: 'normal', bet: 0, ranked: { change: result.change, trophies: result.trophies } },
    result: result.battle
  };
  startReplay();
  loadRanking();
  return true;
}
