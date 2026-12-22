'use strict';

// Seção Batalha: desafios entre jogadores cadastrados e replay animado.
// A luta é calculada pelo servidor quando o desafiado aceita; aqui só exibimos o resultado.

const Battle = { replay: null, playback: 0, searchTimer: null };

const outcomeFor = challenge => challenge.winner_id === null || challenge.winner_id === undefined
  ? 'Empate'
  : challenge.winner_id === myId() ? 'Vitória' : 'Derrota';
const modeLabel = mode => mode === 'balanced' ? `Equilibrada (nível ${C.rules.arenaBalancedLevel})` : 'Normal';
const statusLabel = { pending: 'Aguardando', completed: 'Concluído', declined: 'Recusado', cancelled: 'Cancelado', expired: 'Expirado' };

async function loadChallenges() {
  try {
    App.challenges = await Backend.challenges.list();
    if (App.view === 'batalha') render();
  } catch (error) {
    toast(error.message);
  }
}

function battleOpened() {
  loadChallenges();
}

function challengeRow(challenge, actions) {
  const mine = challenge.challenger_id === myId();
  const other = mine ? challenge.opponent_name : challenge.challenger_name;
  const expired = challenge.status === 'pending' && Date.parse(challenge.expires_at) <= Date.now();
  return `<article class="panel challenge-item">
    <div><b>${mine ? 'Você desafiou' : 'Desafio de'} ${esc(other)}</b><br>
      <small>Aposta: ${challenge.bet} moedas · Arena ${esc(modeLabel(challenge.mode))} · ${esc(new Date(challenge.created_at).toLocaleString('pt-BR'))}
      ${challenge.status === 'pending' ? ` · ${expired ? 'expirado' : `expira em ${esc(new Date(challenge.expires_at).toLocaleDateString('pt-BR'))}`}` : ` · ${statusLabel[challenge.status]}`}</small></div>
    <div class="row">${actions(expired)}</div>
  </article>`;
}

function battleView() {
  const state = App.state;
  const active = state.monsters.filter(monster => monster.active);
  const me = myId();
  const pending = App.challenges.filter(c => c.status === 'pending');
  const incoming = pending.filter(c => c.opponent_id === me);
  const outgoing = pending.filter(c => c.challenger_id === me);
  const finished = App.challenges.filter(c => c.status !== 'pending');
  const ready = active.length === ECON.maxActiveMonsters;

  return `<h1>Batalha</h1>
    ${Battle.replay ? replayView() : ''}
    ${ready ? '' : `<div class="panel notice">Ative exatamente três monstros na aba <button class="link" data-view="monstros">Monstros</button> para desafiar ou aceitar desafios.</div>`}
    <form class="panel" id="challengeForm"><h2>Desafiar um jogador</h2>
      <p class="muted">Sua equipe ativa luta contra a equipe do adversário quando ele aceitar. As equipes só são reveladas na batalha. A aposta fica retida até o resultado e volta para você se o desafio for recusado, cancelado ou expirar (${ECON.battle.challengeExpiresDays} dias).</p>
      <label for="opponentInput">Nome de usuário do adversário</label>
      <input id="opponentInput" name="opponent" list="opponentList" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="ex.: ana_estuda">
      <datalist id="opponentList"></datalist>
      <div class="row">
        <div><label for="betInput">Aposta (moedas)</label><input id="betInput" name="bet" type="number" min="0" max="${state.profile.coins}" step="1" value="0" inputmode="numeric"></div>
        <div><label for="modeInput">Arena</label><select id="modeInput" name="mode"><option value="normal">Normal — níveis reais</option><option value="balanced">Equilibrada — todos no nível ${C.rules.arenaBalancedLevel}</option></select></div>
      </div>
      <button class="btn gold" ${ready ? '' : 'disabled'}>Enviar desafio</button>
      <small>Vencedor: +${ECON.battle.medalsForWinner} medalhas e as duas apostas. Derrota ou empate: +${ECON.battle.medalsForOthers} medalhas.</small>
    </form>
    <h2>Desafios recebidos</h2><div class="challenge-list">${incoming.map(c => challengeRow(c, expired => expired
      ? '<small>Expirado</small>'
      : `<button class="btn gold" data-accept="${esc(c.id)}" ${ready ? '' : 'disabled'}>Aceitar e lutar</button><button class="btn alt" data-decline="${esc(c.id)}">Recusar</button>`)).join('') || '<p class="muted">Nenhum desafio aguardando você.</p>'}</div>
    <h2>Desafios enviados</h2><div class="challenge-list">${outgoing.map(c => challengeRow(c, expired =>
      `<button class="btn alt" data-cancel-challenge="${esc(c.id)}">${expired ? 'Recuperar aposta' : 'Cancelar'}</button>`)).join('') || '<p class="muted">Nenhum desafio enviado.</p>'}</div>
    <h2>Resultados</h2><div class="challenge-list">${finished.slice(0, 30).map(c => challengeRow(c, () => c.status === 'completed'
      ? `<b>${outcomeFor(c)}</b><button class="btn alt" data-watch="${esc(c.id)}">Assistir</button>`
      : `<small>${statusLabel[c.status]}</small>`)).join('') || '<p class="muted">Nenhuma batalha concluída ainda.</p>'}</div>`;
}

// ---------- replay ----------

function cardBadge(id) {
  const card = cardDef(id);
  return card ? `<span><img src="./Assets/${esc(card.image)}" alt="">${esc(card.name)}</span>` : '';
}

function replayView() {
  const { challenge, result } = Battle.replay;
  const names = [0, 1].map(side => result.players?.[side]?.name || `Jogador ${side + 1}`);
  const headline = result.winner === null ? 'Empate' : `${esc(names[result.winner])} venceu`;
  const fighters = result.teams.map((team, side) => `<section class="fighter ${result.winner === side ? 'victory' : ''}" data-fighter="${side}">
    <h2>${esc(names[side])}</h2><div class="battle-roster">${team.map(monster => `
      <article class="monster-line battle-monster element-${esc(monster.element)}" data-monster="${esc(monster.id)}" data-instance="${esc(monster.instanceId)}" data-side="${side}">
        <div class="avatar"><img src="./Assets/Monsters/${esc(monster.id)}.webp" alt="${esc(monster.name)}"></div>
        <div class="battle-monster-info"><b>${esc(monster.name)}</b><span class="tag">${esc(monster.element)} · Nível ${monster.level}</span>
          <div class="battle-stats"><span><small>ATQ</small><b>${Math.round(monster.stats.attack)}</b></span><span><small>DEF</small><b>${Math.round(monster.stats.defense)}</b></span><span><small>VEL</small><b>${Math.round(monster.stats.speed)}</b></span></div>
          <div class="hp"><i data-max="${monster.maxHp}" style="width:100%"></i></div><small class="hp-label">HP ${Math.round(monster.maxHp)}/${Math.round(monster.maxHp)}</small><small class="shield-label"></small>
          <div class="card-tags">${(monster.cardIds || []).map(cardBadge).join('') || '<span>Sem cartas</span>'}</div>
        </div></article>`).join('')}</div></section>`).join('');
  return `<div class="battle-arena" id="battleArena">
      <div class="result">${headline}</div>
      <p>${esc(challenge.challenger_name)} × ${esc(challenge.opponent_name)} · Arena ${esc(modeLabel(challenge.mode))} · aposta ${challenge.bet} moedas · ${result.turns} ações</p>
      <div class="fighters">${fighters}</div>
    </div>
    <div class="panel"><div class="row"><button class="btn alt" id="replayAgain">Reproduzir de novo</button><button class="btn alt" id="replaySkip">Pular para o fim</button><button class="btn alt" id="replayClose">Fechar replay</button></div>
      <h2>Registro de combate</h2><div class="battle-log" id="combatLog" aria-live="off"></div></div>`;
}

function lineForLog(side, instanceId, monsterId) {
  const fighter = document.querySelector(`[data-fighter="${side}"]`);
  if (!fighter) return null;
  return (instanceId && fighter.querySelector(`[data-instance="${CSS.escape(instanceId)}"]`)) ||
    (monsterId && fighter.querySelector(`[data-monster="${CSS.escape(monsterId)}"]`));
}

function animateProjectile(arena, actorLine, targetLine, element) {
  const source = actorLine?.querySelector('.avatar');
  const target = targetLine?.querySelector('.avatar');
  if (!source || !target || !arena || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const arenaRect = arena.getBoundingClientRect();
  const sourceRect = source.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const projectile = document.createElement('span');
  projectile.className = 'battle-projectile';
  projectile.dataset.element = element;
  projectile.setAttribute('aria-hidden', 'true');
  projectile.style.left = `${sourceRect.left + sourceRect.width / 2 - arenaRect.left}px`;
  projectile.style.top = `${sourceRect.top + sourceRect.height / 2 - arenaRect.top}px`;
  projectile.style.setProperty('--dx', `${targetRect.left + targetRect.width / 2 - sourceRect.left - sourceRect.width / 2}px`);
  projectile.style.setProperty('--dy', `${targetRect.top + targetRect.height / 2 - sourceRect.top - sourceRect.height / 2}px`);
  arena.append(projectile);
  setTimeout(() => projectile.remove(), 650);
}

function setHp(line, hp) {
  const bar = line?.querySelector('.hp i');
  const label = line?.querySelector('.hp-label');
  if (!bar || hp === undefined) return;
  const max = Number(bar.dataset.max) || 1;
  bar.style.width = `${Math.max(0, Math.min(100, hp / max * 100))}%`;
  if (label) label.textContent = `HP ${Math.max(0, Math.round(hp))}/${Math.round(max)}`;
}

function applyLogEntry(entry, index, animate) {
  const box = document.querySelector('#combatLog');
  if (!box) return;
  const names = Battle.replay.result.players || [];
  const description = `${entry.action}${entry.damage !== undefined ? ` · ${entry.damage} dano` : ''}${entry.critical ? ' · CRÍTICO' : ''}${entry.elementMultiplier > 1 ? ' · vantagem elemental' : ''}${entry.healing ? ` · cura ${entry.healing}` : ''}`;
  const line = document.createElement('p');
  line.textContent = `Ação ${entry.turn || index + 1} · ${names[entry.side]?.name || `Jogador ${entry.side + 1}`} — ${entry.actor}: ${description}`;
  box.append(line);
  const actorLine = lineForLog(entry.side, entry.instanceId, entry.monsterId);
  if (animate && entry.action === 'ataque') {
    const targetLine = lineForLog(1 - entry.side, entry.targetInstanceId, entry.targetId);
    if (actorLine) { actorLine.classList.remove('attacking'); void actorLine.offsetWidth; actorLine.classList.add('attacking'); }
    if (targetLine && entry.damage > 0) { targetLine.classList.remove('damage-flash'); void targetLine.offsetWidth; targetLine.classList.add('damage-flash'); }
    animateProjectile($('#battleArena'), actorLine, targetLine, def(entry.monsterId)?.element || 'Fogo');
  }
  if (entry.targetInstanceId || entry.targetId) setHp(lineForLog(1 - entry.side, entry.targetInstanceId, entry.targetId), entry.targetHp);
  if (entry.hp !== undefined) setHp(actorLine, entry.hp);
  if (actorLine && entry.shield !== undefined) {
    const shield = actorLine.querySelector('.shield-label');
    if (shield) shield.textContent = entry.shield > 0 ? `Escudo ${entry.shield}` : '';
  }
  if (entry.action === 'derrotado' && actorLine) actorLine.classList.add('defeated');
  if (entry.action === 'entrada' && actorLine && animate) actorLine.classList.add('entering');
  box.scrollTop = box.scrollHeight;
}

function playReplay(index = 0, token = ++Battle.playback) {
  if (token !== Battle.playback || !Battle.replay || App.view !== 'batalha') return;
  const log = Battle.replay.result.log;
  if (index >= log.length) return;
  applyLogEntry(log[index], index, true);
  setTimeout(() => playReplay(index + 1, token), 110);
}

function restartReplay({ skip = false } = {}) {
  Battle.playback++;
  render();
  requestAnimationFrame(() => {
    if (skip) Battle.replay.result.log.forEach((entry, index) => applyLogEntry(entry, index, false));
    else playReplay();
    $('#battleArena')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

async function openReplay(challengeId) {
  try {
    const challenge = await Backend.challenges.result(challengeId);
    if (!challenge?.result) return toast('O resultado desta batalha não está disponível.');
    Battle.replay = { challenge, result: challenge.result };
    restartReplay();
  } catch (error) {
    toast(error.message);
  }
}

// ---------- eventos (chamados por app.js) ----------

async function battleClick(target, data) {
  if (data.accept) {
    const result = await run('challenge.accept', { challengeId: data.accept });
    await loadChallenges();
    if (result?.challengeId) openReplay(result.challengeId);
    return;
  }
  if (data.decline) {
    if (!confirm('Recusar este desafio? A aposta volta para quem desafiou.')) return;
    await run('challenge.decline', { challengeId: data.decline });
    return loadChallenges();
  }
  if (data.cancelChallenge) {
    await run('challenge.cancel', { challengeId: data.cancelChallenge });
    toast('Desafio encerrado e aposta devolvida.');
    return loadChallenges();
  }
  if (data.watch) return openReplay(data.watch);
  if (target.id === 'replayAgain') return restartReplay();
  if (target.id === 'replaySkip') return restartReplay({ skip: true });
  if (target.id === 'replayClose') { Battle.replay = null; Battle.playback++; render(); }
}

async function battleSubmit(form, fields) {
  if (form.id !== 'challengeForm') return;
  const result = await run('challenge.create', {
    opponent: String(fields.opponent || '').trim().replace(/^@/, '').toLowerCase(),
    bet: Number(fields.bet || 0),
    mode: fields.mode
  });
  if (result) {
    toast('Desafio enviado! Você verá o resultado quando o adversário aceitar.');
    await loadChallenges();
  }
}

document.addEventListener('input', event => {
  if (event.target.id !== 'opponentInput') return;
  clearTimeout(Battle.searchTimer);
  const value = event.target.value.trim().replace(/^@/, '');
  Battle.searchTimer = setTimeout(async () => {
    try {
      const players = await Backend.findPlayers(value);
      const list = $('#opponentList');
      if (list) list.innerHTML = players.map(player => `<option value="${esc(player.username)}">${esc(player.display_name)}</option>`).join('');
    } catch {
      // A busca é só uma sugestão; o envio valida o nome de usuário.
    }
  }, 250);
});
