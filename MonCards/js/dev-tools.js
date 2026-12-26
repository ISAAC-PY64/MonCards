'use strict';

// Aba "Testes": ferramentas para testar o jogo no MODO LOCAL (localhost, dados só neste navegador).
// Só aparece quando o backend local está em uso (Backend.devTools). No site publicado esse
// objeto não existe, e a Edge Function não tem nenhuma ação equivalente.

function devToolsAvailable() {
  return Boolean(Backend?.devTools);
}

function devToolsView() {
  if (!devToolsAvailable()) return '<p class="panel">As ferramentas de teste só existem no modo local.</p>';
  const tools = Backend.devTools;
  const active = App.state.monsters.filter(monster => monster.active);
  const average = active.length ? Math.round(active.reduce((sum, monster) => sum + monster.level, 0) / active.length) : 15;
  const stages = MonCardsEngine.evolutionStages;
  return `<div translate="no"><h1>Ferramentas de teste</h1>
    <div class="panel notice"><b>Só no modo local.</b> Tudo aqui vale apenas para este navegador (${esc(location.host)}). Nada disso existe no site publicado nem mexe no banco de produção.</div>
    <div class="two">
      <section class="panel"><h2>Monstros</h2>
        <label for="devLevel">Nível</label>
        <input id="devLevel" type="number" min="1" max="${ECON.maxLevel}" step="1" value="30" inputmode="numeric">
        <small>Estágios: ${stages.map((stage, index) => `${esc(stage.name)} ${index < stages.length - 1 ? `${stage.minLevel}–${stages[index + 1].minLevel - 1}` : `${stage.minLevel}+`}`).join(' · ')}</small>
        <div class="dev-actions">
          <button class="btn" type="button" data-dev="species">Ganhar todas as espécies neste nível</button>
          <button class="btn alt" type="button" data-dev="variants">Ganhar todas as variações de carta</button>
          <button class="btn alt" type="button" data-dev="levelAll">Pôr todos os meus monstros neste nível</button>
          <button class="btn alt" type="button" data-dev="levelActive">Pôr só a equipe ativa neste nível</button>
          <button class="btn alt" type="button" data-dev="activate">Ativar os 3 primeiros monstros</button>
        </div>
        <p class="muted">Dica: com um monstro no nível 14, ponha-o no 15 (ou no 30) para ver a animação de evolução.</p>
      </section>
      <section class="panel"><h2>Recursos</h2>
        <div class="dev-actions">
          <button class="btn alt" type="button" data-dev="coins">+1.000 moedas</button>
          <button class="btn alt" type="button" data-dev="brilhos">+200 Brilhos</button>
          <button class="btn alt" type="button" data-dev="egg">+1 ovo básico</button>
          <button class="btn alt" type="button" data-dev="cards">Uma carta de cada tipo</button>
        </div>
        <h2>Sequência: ${streakView()} ${streakView() === 1 ? 'dia' : 'dias'}</h2>
        <div class="row">
          <button class="btn alt" type="button" data-dev="streakDown" ${streakView() ? '' : 'disabled'}>−1 dia</button>
          <button class="btn alt" type="button" data-dev="streakUp">+1 dia</button>
        </div>
        <small>+1 dia dá os prêmios dos marcos (3, 5, 7…). −1 dia libera o marco de novo, para repetir o teste.</small>
        <h2>Ranking</h2>
        <div class="dev-actions">
          <button class="btn alt" type="button" data-dev="rankedRivals">Criar 6 adversários (usa o nível ao lado)</button>
          <button class="btn alt" type="button" data-dev="rankedQuota">Liberar as batalhas ranqueadas de hoje</button>
          <button class="btn alt" type="button" data-dev="friendRequests">Receber convites de amizade</button>
        </div>
        <h2>Notificações</h2>
        <div class="dev-actions">
          <button class="btn alt" type="button" data-dev="pushStudy">Ver o lembrete de estudo</button>
          <button class="btn alt" type="button" data-dev="pushStreak">Ver o aviso de sequência</button>
          <button class="btn alt" type="button" data-dev="pushBattle">Ver o aviso de desafio</button>
        </div>
      </section>
    </div>
    <form class="panel" id="devBattleForm"><h2>Batalha rápida contra o rival</h2>
      <p>Cria (ou reaproveita) o jogador <b>@${esc(tools.rivalUsername)}</b>, que aceita o desafio na hora. A luta passa pelo mesmo servidor de jogo das batalhas reais, sem aposta, e fica na lista de resultados da aba Batalha.</p>
      <p>Sua equipe ativa: <b>${active.length}/${ECON.maxActiveMonsters}</b>${active.length ? ` — ${active.map(monster => `${esc(def(speciesOf(monster))?.name || speciesOf(monster))} (N${monster.level})`).join(', ')}` : ''}</p>
      <div class="row">
        <div><label for="devRivalLevel">Nível do rival</label><input id="devRivalLevel" name="level" type="number" min="1" max="${ECON.maxLevel}" step="1" value="${average}" inputmode="numeric"></div>
        <div><label for="devMode">Arena</label><select id="devMode" name="mode"><option value="normal">Normal — níveis reais</option><option value="balanced">Equilibrada — todos no nível ${C.rules.arenaBalancedLevel}</option></select></div>
      </div>
      <label class="check"><input type="checkbox" name="newTeam" checked> Sortear uma nova equipe para o rival</label>
      <button class="btn gold" ${active.length >= ECON.battle.minTeam ? '' : 'disabled'}>Batalhar agora</button>
      ${active.length >= ECON.battle.minTeam ? '' : '<small>Ative mais monstros (use os botões acima ou a aba Monstros).</small>'}
    </form></div>`;
}

// Mostra agora, neste aparelho, a mesma notificação que o servidor enviaria (mesmo texto e mesmo SW).
async function devToolsPush(kind) {
  if (!PushNotices.supported()) return toast('Este navegador não mostra notificações.');
  if (await Notification.requestPermission() !== 'granted') return toast('Libere as notificações para este endereço no navegador.');
  const noon = Date.parse('2026-06-10T12:00:00Z');
  const player = { timeZone: 'UTC', settings: { language: MonCardsI18n.lang, notifications: { hour: 12 } }, daily: null, streak: { count: 6, lastDate: '2026-06-09' } };
  const notice = {
    pushStudy: () => MonCardsNotifications.dueReminder(player, noon),
    pushStreak: () => MonCardsNotifications.dueReminder(player, noon + 8 * 3600000),
    pushBattle: () => MonCardsNotifications.battleNotice({ kind: 'incoming', challenge: { id: 'teste', challenger_name: 'Rival de Teste', bet: 10 } }, player, noon)
  }[kind]();
  const registration = await navigator.serviceWorker.ready;
  await registration.showNotification(notice.title, { body: notice.body, tag: notice.tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: `./index.html?secao=${notice.section}` } });
  toast('Notificação enviada. Se ela não aparecer, confira o modo "Não incomodar" do aparelho.');
}

async function devToolsRun(task) {
  if (App.busy) return null;
  App.busy = true;
  document.body.classList.add('busy');
  try {
    const result = await task();
    await refreshPlayer({ force: true });
    return result;
  } catch (error) {
    toast(error.message);
    return null;
  } finally {
    App.busy = false;
    document.body.classList.remove('busy');
    render();
  }
}

async function devToolsClick(action) {
  if (!devToolsAvailable()) return;
  if (action.startsWith('push')) {
    try { await devToolsPush(action); } catch (error) { toast(`Não foi possível mostrar a notificação: ${error.message}`); }
    return;
  }
  const tools = Backend.devTools;
  const level = Number($('#devLevel')?.value);
  const tasks = {
    species: () => tools.grantAllSpecies(level),
    variants: () => tools.grantAllVariants(level),
    levelAll: () => tools.setLevel(level),
    levelActive: () => tools.setLevel(level, { onlyActive: true }),
    activate: () => tools.activateFirstThree(),
    coins: () => tools.addCoins(1000),
    brilhos: () => tools.addBrilhos(200),
    egg: () => tools.addEgg(),
    streakUp: () => { const { detail, reward } = tools.changeStreak(1); App.streakReward = reward; return detail; },
    streakDown: () => tools.changeStreak(-1).detail,
    cards: () => tools.addAllCards(),
    rankedRivals: () => tools.createRankedRivals(level),
    friendRequests: () => tools.friendRequests(),
    rankedQuota: () => tools.resetRankedQuota()
  };
  if (!tasks[action]) return;
  const detail = await devToolsRun(async () => tasks[action]());
  if (detail) toast(detail);
}

async function devToolsSubmit(form, fields) {
  if (form.id !== 'devBattleForm' || !devToolsAvailable()) return;
  const challengeId = await devToolsRun(() => Backend.devTools.quickBattle({
    level: Number(fields.level),
    mode: fields.mode,
    newTeam: fields.newTeam === 'on'
  }));
  if (!challengeId) return;
  App.challenges = await Backend.challenges.list();
  openReplay(challengeId);
}
