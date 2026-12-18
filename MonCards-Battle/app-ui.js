'use strict';

function battleStats(entries) {
  return `<div class="battle-stats">${entries.map(([label, value]) =>
    `<span><small>${label}</small><b>${esc(value)}</b></span>`
  ).join('')}</div>`;
}

function teamCodeEntry(player) {
  const member = B.players[player];
  return `<h1>${esc(member.name)}: cole o código da equipe</h1>
    <p class="muted">No MonCards, escolha três monstros ativos e equipe as cartas. Gere o código e cole-o abaixo. Faça uma etapa por jogador para manter as equipes privadas.</p>
    <div class="panel team-code-panel">
      <label for="teamCode">Código da equipe</label>
      <textarea id="teamCode" rows="5" spellcheck="false" autocomplete="off" placeholder="Cole aqui o código copiado do MonCards"></textarea>
      <label for="playerName">Nome para exibição</label>
      <input id="playerName" maxlength="40" value="${esc(member.name)}">
      <small>${member.team.length ? 'Equipe validada: ' + member.team.map(item => esc(item.monsterId) + ' · Nível ' + item.level).join(', ') : 'Nenhuma equipe validada ainda.'}</small>
    </div>
    <div class="panel">
      <h2>Modo da Arena</h2>
      <select id="mode">
        <option value="normal" ${B.mode === 'normal' ? 'selected' : ''}>Normal — níveis e status reais</option>
        <option value="balanced" ${B.mode === 'balanced' ? 'selected' : ''}>Equilibrada — nível efetivo 25</option>
      </select>
    </div>
    <div class="panel">
      <h2>Aposta opcional</h2>
      <p>Se houver aposta, importe a autorização preparada no MonCards.</p>
      <label for="authFile">Arquivo de autorização</label>
      <input id="authFile" type="file" accept=".json,application/json">
      <small>${member.auth ? 'Aposta validada: ' + member.auth.amount + ' moedas' : 'Sem aposta.'}</small>
    </div>
    <button class="btn gold" id="lockPick">Validar equipe e continuar</button>`;
}

async function validateTeamCodeForPlayer() {
  const index = B.step === 'p1pick' ? 0 : 1;
  const player = B.players[index];
  const code = document.querySelector('#teamCode').value;
  const validated = await MonCardsTeamTransfer.validateTeamCode(
    code,
    { monsters: D.monsters, cards: D.cards, xpForNext: MonCardsEngine.xpForNext },
    D.catalogVersion
  );
  if (index === 1 && validated.profileId === B.players[0].playerId) {
    throw Error('Cada jogador precisa colar o código do próprio perfil.');
  }

  const authFile = document.querySelector('#authFile').files[0];
  let authorization = null;
  if (authFile) {
    authorization = JSON.parse(await authFile.text());
    MonCardsBetting.validateAuthorizationShape(authorization);
    if (authorization.playerId !== validated.profileId) {
      throw Error('A autorização não corresponde ao perfil da equipe.');
    }
    const clean = {
      protocol: authorization.protocol,
      playerId: authorization.playerId,
      amount: authorization.amount,
      nonce: authorization.nonce,
      createdAt: authorization.createdAt,
      status: authorization.status
    };
    if (await sha(clean) !== authorization.checksum) {
      throw Error('A autorização não pôde ser validada.');
    }
    const registry = MonCardsBetting.normalizeRegistry(B.betRegistry);
    if (registry.usedAuthNonces[authorization.nonce] || registry.reserved[authorization.nonce]) {
      throw Error('Esta aposta já foi utilizada neste navegador.');
    }
  }

  if (index === 1 && Boolean(authorization) !== Boolean(B.players[0].auth)) {
    throw Error('Os dois jogadores precisam usar apostas ou jogar sem aposta.');
  }

  player.team = validated.team;
  player.ids = player.team.map(item => item.monsterId);
  player.profileId = validated.profileId;
  player.playerId = validated.profileId;
  player.name = document.querySelector('#playerName').value.trim() || `Jogador ${index + 1}`;
  player.auth = authorization;
  B.mode = document.querySelector('#mode').value;

  if (authorization) B.betRegistry = MonCardsBetting.registerReservation(B.betRegistry, authorization);

  player.confirmed = true;
  MonCardsMatchFlow.afterTeamSelection(B, index);
  save();
  render();
}

function battleResultPage() {
  const result = B.last;
  if (!result) return home();
  const winner = result.winner === null ? 'Empate' : `${esc(B.players[result.winner].name)} venceu`;
  const fighters = result.teams.map((team, side) => `
    <section class="fighter ${result.winner === side ? 'victory' : ''}" data-fighter="${side}">
      <h2>${esc(B.players[side].name)}</h2>
      <div class="battle-roster">
        ${team.map(monster => {
          const savedMember = B.players[side]?.team?.find(item => item.instanceId === monster.instanceId);
          const definition = D.monsters.find(item => item.id === monster.id);
          const stats = monster.stats || MonCardsEngine.statsWithCards(
            {
              ...definition,
              individualModifiers: savedMember?.individualModifiers || {
                hp: 0, attack: 0, defense: 0, speed: 0
              }
            },
            monster.level,
            monster.cardIds.map(id => D.cards.find(card => card.id === id)).filter(Boolean)
          );
          const currentHp = monster.maxHp;
          return `<article class="monster-line battle-monster element-${esc(monster.element)}"
              data-monster="${esc(monster.id)}" data-instance="${esc(monster.instanceId)}"
              data-element="${esc(monster.element)}" data-side="${side}">
            <div class="avatar">${monsterAvatar(monster)}</div>
            <div class="battle-monster-info">
              <b>${esc(monster.name)}</b>
              <span class="tag">${esc(monster.element)} · Nível ${monster.level}</span>
              ${battleStats([['ATQ', stats.attack], ['DEF', stats.defense], ['VEL', stats.speed]])}
              <div class="hp"><i data-max="${monster.maxHp}" style="width:100%"></i></div>
              <small class="hp-label">HP ${currentHp}/${monster.maxHp}</small>
              <small class="shield-label"></small>
              <div class="card-tags">${monster.cardIds.map(cardBadge).join('') || '<span>Sem cartas</span>'}</div>
            </div>
          </article>`;
        }).join('')}
      </div>
    </section>`).join('');

  return `<h1>Resultado da batalha</h1>
    <div class="arena battle-arena">
      <div class="result">${winner}</div>
      <p>${result.turns} ações · ${esc(result.rulesVersion)} · Semente ${result.seed}</p>
      <div class="fighters">${fighters}</div>
    </div>
    <div class="panel">
      <div class="row">
        <button class="btn" id="exportLog">Exportar histórico JSON</button>
        <button class="btn alt" id="exportProof">Gerar comprovante / código</button>
        <button class="btn alt" id="replay">Reproduzir batalha</button>
        <button class="btn alt" id="newMatch">Nova partida</button>
      </div>
      <textarea id="proofCode" class="hidden" rows="5" placeholder="Código de comprovante para copiar e importar no MonCards"></textarea>
      <button class="btn alt hidden" id="copyProof">Copiar código</button>
      <p class="muted">O comprovante deve ser importado no MonCards de cada jogador. Sem duas autorizações válidas, não há liquidação de moedas.</p>
    </div>
    <div class="panel"><h2>Registro de combate</h2><div class="battle-log" id="combatLog"></div></div>`;
}

function confrontationPage() {
  const teams = B.players.map((player, side) => `
    <section class="panel confrontation-player">
      <h2>${esc(player.name)}</h2>
      <div class="battle-roster">
        ${player.team.map(member => {
          const definition = D.monsters.find(item => item.id === member.monsterId);
          const level = B.mode === 'balanced' ? D.rules.arenaBalancedLevel : member.level;
          const cards = member.cardIds.map(id => D.cards.find(card => card.id === id));
          const stats = MonCardsEngine.statsWithCards(
            { ...definition, individualModifiers: member.individualModifiers },
            level,
            cards
          );
          return `<article class="monster-line battle-monster element-${esc(definition.element)}">
            <div class="avatar">${monsterAvatar(definition)}</div>
            <div class="battle-monster-info">
              <b>${esc(definition.name)}</b>
              <span class="tag">${esc(definition.element)} · Nível ${level}</span>
              ${battleStats([['HP', stats.hp], ['ATQ', stats.attack], ['DEF', stats.defense], ['VEL', stats.speed]])}
              <div class="card-tags">${member.cardIds.map(cardBadge).join('') || '<span>Sem cartas</span>'}</div>
            </div>
          </article>`;
        }).join('')}
      </div>
      <small>${player.auth ? `Aposta: ${player.auth.amount} moedas` : 'Sem aposta'}</small>
    </section>`).join('');
  return `<h1>Confronto</h1>
    <p class="muted">Equipes validadas. Os atributos individuais e bônus das cartas foram recalculados a partir dos catálogos.</p>
    <div class="two confrontation-teams">${teams}</div>
    <div class="panel battle-launch">
      <p><b>Modo:</b> ${B.mode === 'normal' ? 'Arena normal — atributos reais' : 'Arena equilibrada — nível efetivo 25'}</p>
      <button class="btn gold" id="startBattle">Iniciar batalha</button>
    </div>`;
}

function lineForLog(side, instanceId, monsterId) {
  const fighter = document.querySelector(`[data-fighter="${side}"]`);
  if (!fighter) return null;
  return (instanceId && fighter.querySelector(`[data-instance="${instanceId}"]`)) ||
    (monsterId && fighter.querySelector(`[data-monster="${monsterId}"]`));
}

function animateProjectile(arena, actorLine, targetLine, element) {
  const source = actorLine?.querySelector('.avatar');
  const target = targetLine?.querySelector('.avatar');
  if (!source || !target || !arena) return;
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

function playBattleLog(index, token) {
  if (token === undefined) token = ++playbackId;
  if (token !== playbackId) return;
  const box = document.querySelector('#combatLog');
  if (!box) return;
  const entries = B.last.log;
  if (index >= entries.length) return;
  const entry = entries[index];
  const playerName = B.players[entry.side]?.name || `Jogador ${entry.side + 1}`;
  const description = `${entry.action}${entry.damage !== undefined ? ` · ${entry.damage} dano` : ''}${entry.critical ? ' · CRÍTICO' : ''}${entry.elementMultiplier > 1 ? ' · vantagem elemental' : ''}${entry.healing ? ` · cura ${entry.healing}` : ''}`;
  const line = document.createElement('p');
  line.textContent = `Ação ${entry.turn || index + 1} · ${playerName} — ${description}`;
  box.append(line);

  const actorLine = lineForLog(entry.side, entry.instanceId, entry.monsterId);
  if (entry.action === 'ataque') {
    const targetLine = lineForLog(1 - entry.side, entry.targetInstanceId, entry.targetId);
    if (actorLine) {
      actorLine.classList.remove('attacking');
      void actorLine.offsetWidth;
      actorLine.classList.add('attacking');
    }
    if (targetLine && entry.damage > 0) {
      targetLine.classList.remove('damage-flash');
      void targetLine.offsetWidth;
      targetLine.classList.add('damage-flash');
    }
    const element = D.monsters.find(monster => monster.id === entry.monsterId)?.element || 'Fogo';
    animateProjectile(document.querySelector('.battle-arena'), actorLine, targetLine, element);
  }

  if (entry.targetInstanceId || entry.targetId) {
    const targetLine = lineForLog(1 - entry.side, entry.targetInstanceId, entry.targetId);
    if (targetLine) {
      const bar = targetLine.querySelector('.hp i');
      const label = targetLine.querySelector('.hp-label');
      if (bar && entry.targetHp !== undefined) {
        const max = Number(bar.dataset.max) || 1;
        bar.style.width = `${Math.max(0, Math.min(100, entry.targetHp / max * 100))}%`;
      }
      if (label && entry.targetHp !== undefined) {
        label.textContent = `HP ${entry.targetHp}/${bar?.dataset.max || ''}`;
      }
    }
  }

  if (actorLine && entry.hp !== undefined) {
    const bar = actorLine.querySelector('.hp i');
    const label = actorLine.querySelector('.hp-label');
    if (bar) {
      const max = Number(bar.dataset.max) || 1;
      bar.style.width = `${Math.max(0, Math.min(100, entry.hp / max * 100))}%`;
    }
    if (label) label.textContent = `HP ${entry.hp}/${bar?.dataset.max || ''}`;
  }
  if (actorLine && entry.shield !== undefined) {
    const label = actorLine.querySelector('.shield-label');
    if (label) label.textContent = entry.shield > 0 ? `Escudo ${entry.shield}` : '';
  }
  if (entry.action === 'derrotado' && actorLine) actorLine.classList.add('defeated');
  if (entry.action === 'entrada' && actorLine) actorLine.classList.add('entering');
  box.scrollTop = box.scrollHeight;
  setTimeout(() => playBattleLog(index + 1, token), 110);
}

window.pick = teamCodeEntry;
window.ready = confrontationPage;
window.lockPick = async function lockPickFromCode() {
  try {
    await validateTeamCodeForPlayer();
  } catch (error) {
    toast(`Equipe não validada: ${error.message}`);
  }
};
window.resultPage = battleResultPage;
window.playLog = playBattleLog;
