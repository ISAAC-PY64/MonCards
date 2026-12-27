'use strict';

// Seção Batalha: desafios entre jogadores cadastrados e replay animado.
// A luta é calculada pelo servidor (MonCardsEngine.simulateBattle) quando o desafiado aceita;
// aqui só mostramos o resultado gravado.
//
// Divisão do sistema visual:
//   battle-particles.js  partículas (canvas)
//   battle-effects.js    efeitos elementais, de impacto e de habilidade
//   battle-animator.js   renderização e animação procedural dos monstros
//   battle.js            interface da batalha e direção do replay (este arquivo)

const Battle = { replay: null, playback: 0, searchTimer: null, speed: 1, stage: null, opener: null };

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

// Um desafio com dados inesperados vira um aviso na lista, sem travar a seção Batalha.
function challengeRow(challenge, actions) {
  return safeHtml('um desafio', () => challengeRowHtml(challenge, actions),
    '<article class="list-row challenge-item"><small>Este desafio não pôde ser exibido.</small></article>');
}

function challengeRowHtml(challenge, actions) {
  const mine = challenge.challenger_id === myId();
  const other = mine ? challenge.opponent_name : challenge.challenger_name;
  const pending = challenge.status === 'pending';
  const expired = pending && Date.parse(challenge.expires_at) <= Date.now();
  const when = pending ? (expired ? 'expirado' : `expira em ${esc(new Date(challenge.expires_at).toLocaleDateString(MonCardsI18n.locale, { day: '2-digit', month: '2-digit' }))}`) : esc(shortDateTime(challenge.created_at));
  return `<article class="list-row challenge-item">
    <div class="challenge-text"><b>${mine ? 'Você desafiou' : 'Desafio de'} ${esc(other)}</b>
      <small>${challenge.bet ? `Aposta: ${challenge.bet} moedas` : 'Sem aposta'} · Arena ${esc(modeLabel(challenge.mode))} · ${when}</small></div>
    <div class="item-actions">${actions(expired)}</div>
  </article>`;
}

// Selo do resultado (a cor vem do resultado, nunca do texto, que pode estar traduzido).
function outcomePill(challenge) {
  const kind = challenge.winner_id === null || challenge.winner_id === undefined ? 'draw' : challenge.winner_id === myId() ? 'win' : 'loss';
  return `<b class="outcome outcome--${kind}">${outcomeFor(challenge)}</b>`;
}

const playerOptions = players => players.map(player => `<option value="${esc(player.username)}" translate="no">${esc(player.display_name)}</option>`).join('');

// Só aparece enquanto o mínimo for menor que a equipe cheia (economy.battle.minTeam).
const smallTeamHelp = () => (ECON.battle.minTeam < ECON.maxActiveMonsters
  ? '<p class="muted">Dá para lutar com dois ou três monstros. Se uma equipe tiver dois e a outra três, a luta é 2×2, e o último monstro da equipe maior fica de fora.</p>' : '');

function battleView() {
  const state = App.state;
  const me = myId();
  const pending = App.challenges.filter(c => c.status === 'pending');
  const incoming = pending.filter(c => c.opponent_id === me);
  const outgoing = pending.filter(c => c.challenger_id === me);
  const finished = App.challenges.filter(c => c.status !== 'pending');
  const problem = teamProblem(state);
  const ready = !problem;
  const received = incoming.map(c => challengeRow(c, expired => expired
    ? '<small>Expirado</small>'
    : `<button class="btn alt" data-decline="${esc(c.id)}">Recusar</button><button class="btn gold" data-accept="${esc(c.id)}" ${ready ? '' : 'disabled'}>Aceitar e lutar</button>`)).join('');
  const sent = outgoing.map(c => challengeRow(c, expired =>
    `<button class="btn alt" data-cancel-challenge="${esc(c.id)}">${expired ? 'Recuperar aposta' : 'Cancelar'}</button>`)).join('');
  const results = finished.slice(0, 30).map(c => challengeRow(c, () => c.status === 'completed'
    ? `${outcomePill(c)}<button class="btn alt" data-watch="${esc(c.id)}">Assistir</button>`
    : `<small>${statusLabel[c.status]}</small>`)).join('');

  return `<h1 tabindex="-1" id="battleHeading">Batalha</h1>
    ${ready ? '' : `<div class="panel notice notice-action"><span>${esc(problem)}</span> <button class="btn alt" data-view="monstros">Ir para Monstros</button></div>`}
    ${received ? `<section class="panel notice"><h2>Desafios recebidos</h2>${received}</section>` : ''}
    <div class="two">
    <form class="panel" id="challengeForm"><h2>Desafiar um jogador</h2>
      <label for="opponentInput">Nome de usuário do adversário</label>
      <input id="opponentInput" name="opponent" list="opponentList" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="ex.: ana_estuda">
      <datalist id="opponentList">${playerOptions(friendsBy('accepted'))}</datalist>
      <div class="bet-row">
        <div><label for="betInput">Aposta (até ${ECON.battle.maxBet})</label><input id="betInput" name="bet" type="number" min="0" max="${Math.min(state.profile.coins, ECON.battle.maxBet)}" step="1" value="0" inputmode="numeric"></div>
        <div><label for="modeInput">Arena</label><select id="modeInput" name="mode"><option value="normal">Níveis reais</option><option value="balanced">Todos no nível ${C.rules.arenaBalancedLevel}</option></select></div>
      </div>
      <button class="btn gold btn-block" ${ready ? '' : 'disabled'}>Enviar desafio</button>
      ${foldHtml('battle-help', 'Como funciona', `<p class="muted">Sua equipe ativa luta contra a equipe do adversário quando ele aceitar. As equipes só são reveladas na batalha. A aposta fica retida até o resultado e volta para você se o desafio for recusado, cancelado ou expirar (${ECON.battle.challengeExpiresDays} dias).</p>
      <p class="muted">Vencedor: +${ECON.battle.medalsForWinner} medalhas e as duas apostas. Derrota ou empate: +${ECON.battle.medalsForOthers} medalhas.</p>${smallTeamHelp()}`)}
    </form>
    <div class="battle-lists">
    ${sent ? `<section class="panel"><h2>Desafios enviados</h2>${sent}</section>` : ''}
    <section class="panel"><h2>Resultados</h2>${results || '<p class="muted">Nenhuma batalha concluída ainda.</p>'}</section></div></div>`;
}

// =====================================================================
// Replay: campo de batalha com os seis monstros
// =====================================================================

const Anim = MonCardsAnimator;
const Fx = MonCardsBattleFx;
const ELEMENT_ICONS = { Fogo: 'fire', Água: 'water', Natureza: 'nature', Elétrico: 'electric', Terra: 'earth', Gelo: 'ice', Normal: 'normal' };

// Posições dos pés (x %, y %, profundidade) em uma câmera superior inclinada.
// Índice 0 = primeiro a lutar, à frente; 1 e 2 esperam atrás. "near" é a equipe de quem assiste.
const LAYOUTS = {
  wide: {
    near: [[30, 67, 1], [16, 46, 0.88], [17, 89, 1.04]],
    far: [[70, 67, 1], [84, 46, 0.88], [83, 89, 1.04]],
    sprite: (w, h) => Math.min(h * 0.22, w * 0.14)
  },
  tall: {
    near: [[50, 80, 1], [20, 95, 1.04], [80, 95, 1.04]],
    far: [[50, 43, 0.92], [24, 29, 0.84], [76, 29, 0.84]],
    sprite: (w, h) => Math.min(h * 0.165, w * 0.27)
  }
};

function abilityOf(monsterId) {
  return C.abilities.find(item => item.monsterId === monsterId) || def(monsterId)?.ability || null;
}

function viewerSide(challenge) {
  return challenge.opponent_id === myId() && challenge.challenger_id !== myId() ? 1 : 0;
}

const unitKey = (side, instanceId, monsterId) => `${side}:${instanceId || monsterId}`;

function unitFor(side, instanceId, monsterId) {
  const units = Battle.stage?.units;
  if (!units) return null;
  return units.get(unitKey(side, instanceId, monsterId)) ||
    [...units.values()].find(unit => unit.side === side && unit.monster.id === monsterId) || null;
}

// ---------- ordem das ações ----------
// No registro do motor, reações do alvo (escudos, reduções) aparecem antes do "ataque".
// Para a apresentação fazer sentido, dentro de cada ação mostramos: preparação do atacante
// → golpe → reações do alvo e efeitos do golpe → derrota/entrada → efeitos de fim de turno.

const PRE_ATTACK_TYPES = new Set(['firstDamage', 'healAtHalf', 'regen']);

function classify(entry) {
  const action = String(entry.action || '');
  if (action === 'ataque') return 'attack';
  if (action === 'atordoado') return 'stunned';
  if (action === 'derrotado') return 'defeat';
  if (action === 'entrada') return 'enter';
  if (action.startsWith('evento:')) return 'surge';
  if (entry.effect === 'sangramento') return 'tick-bleed';
  const ability = abilityOf(entry.monsterId);
  if (ability && action.startsWith(ability.name)) {
    if (action !== ability.name && entry.healing !== undefined) return 'tick-heal';
    if (action !== ability.name && entry.damageReduction) return 'tick-reduce';
    return 'ability';
  }
  return 'info';
}

function buildBeats(log) {
  const groups = [];
  for (const entry of log) {
    const last = groups[groups.length - 1];
    if (last && last.turn === entry.turn) last.entries.push(entry);
    else groups.push({ turn: entry.turn, entries: [entry] });
  }
  const ordered = [];
  for (const { entries } of groups) {
    const attack = entries.find(entry => entry.action === 'ataque');
    if (!attack) { ordered.push(...entries); continue; }
    const pre = [];
    const post = [];
    const tail = [];
    let after = false;
    for (const entry of entries) {
      if (entry === attack) { after = true; continue; }
      if (after) { tail.push(entry); continue; }
      const type = abilityOf(entry.monsterId)?.type;
      const kind = classify(entry);
      const isPre = entry.effect === 'escudo inicial' || kind === 'surge' ||
        (entry.side === attack.side && kind === 'ability' && PRE_ATTACK_TYPES.has(type));
      (isPre ? pre : post).push(entry);
    }
    ordered.push(...pre, attack, ...post, ...tail);
  }
  return ordered.map(entry => ({ entry, kind: classify(entry) }));
}

// Números do registro sempre inteiros (o motor guarda frações, ex.: 4.2437999…).
const whole = value => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : value);

function describe(beat) {
  const { entry, kind } = beat;
  const actor = entry.actor;
  switch (kind) {
    case 'attack': {
      const parts = [`${actor} atacou ${entry.target}: ${whole(entry.damage)} de dano`];
      if (entry.critical) parts.push('crítico');
      if (entry.elementMultiplier > 1) parts.push('vantagem elemental');
      if (entry.elementMultiplier < 1) parts.push('desvantagem elemental');
      if (entry.hpDamage !== undefined && whole(entry.damage - entry.hpDamage) > 0) parts.push(`escudo absorveu ${whole(entry.damage - entry.hpDamage)}`);
      return parts.join(' · ');
    }
    case 'stunned': return `${actor} está atordoado e perdeu a vez`;
    case 'defeat': return `${actor} foi derrotado`;
    case 'enter': return `${actor} entrou no duelo`;
    case 'surge': return `${actor}: surto de energia (+10% de dano)`;
    case 'tick-heal': return `${actor}: ${entry.action} de ${whole(entry.healing)} HP`;
    case 'tick-reduce': return `${actor}: ${entry.action}`;
    case 'tick-bleed': return `${actor} sangrou e perdeu ${whole(entry.damage)} HP`;
    default: {
      const extras = [];
      if (entry.healing !== undefined) extras.push(`recuperou ${whole(entry.healing)} HP`);
      if (entry.shield !== undefined) extras.push(`escudo de ${whole(entry.shield)}`);
      return `${actor} usou ${entry.action}${extras.length ? ` · ${extras.join(' · ')}` : ''}`;
    }
  }
}

// ---------- montagem do palco ----------

// O nome na plaquinha diminui até caber (nomes longos, fileira de trás, telas estreitas);
// só corta com reticências se nem no tamanho mínimo couber.
function fitPlateName(name) {
  if (!name) return;
  name.style.fontSize = '';
  let size = 1;
  while (name.scrollWidth > name.clientWidth + 0.5 && size > 0.66) {
    size = Math.max(0.66, size - 0.04);
    name.style.fontSize = `${size.toFixed(2)}em`;
  }
}

function plateHtml(monster, stage) {
  const definition = def(monster.id);
  const icon = ELEMENT_ICONS[monster.element];
  return `<div class="bf-plate">
      <div class="bf-plate-row">${icon ? `<img class="bf-el" src="./Assets/Cards/Elements/${icon}.svg" alt="">` : `<span class="bf-el">${esc(definition?.emoji || '◈')}</span>`}
        <b class="bf-name">${esc(monster.name)}</b><span class="bf-lv">N${Number(monster.level)}</span><span class="bf-adv" hidden></span></div>
      <div class="bf-hp"><i class="bf-hp-lag"></i><i class="bf-hp-fill"></i><i class="bf-hp-shield"></i></div>
      <div class="bf-plate-row bf-plate-sub"><small class="bf-hp-text">${Math.round(monster.maxHp)}/${Math.round(monster.maxHp)}</small>${hasStages() ? `<small class="bf-evo">${esc(stage.name)}</small>` : ''}</div>
    </div>`;
}

function inspectHtml(unit) {
  const { monster, stage } = unit;
  const ability = abilityOf(monster.id);
  const cards = (monster.cardIds || []).map(cardDef).filter(Boolean);
  const stats = monster.stats || {};
  return `<b>${esc(monster.name)}</b> <small>${esc(monster.element)} · Nível ${Number(monster.level)}${hasStages() ? ` · ${esc(stage.name)}` : ''}</small>
    <div class="bf-inspect-stats"><span>HP <b>${Math.round(monster.maxHp)}</b></span><span>ATQ <b>${Math.round(stats.attack)}</b></span><span>DEF <b>${Math.round(stats.defense)}</b></span><span>VEL <b>${Math.round(stats.speed)}</b></span></div>
    ${ability ? `<small>Habilidade: <b>${esc(ability.name)}</b> — ${esc(MonCardsMonsterCard.abilityDescription(ability, Number(monster.level)))}</small>` : ''}
    <small>Cartas: ${cards.length ? cards.map(card => esc(card.name)).join(', ') : 'nenhuma'}</small>`;
}

// Personagem do jogo escolhido como adversário na ranqueada (data/characters.json), se for o caso.
const replayCharacter = () => (C.characters || []).find(item => item.id === Battle.replay?.challenge?.character) || null;

function characterHtml(character) {
  return `<div class="bf-character" id="bfCharacter"><figure><img src="./Assets/${esc(character.image)}" alt=""><figcaption><small>Adversário</small><b translate="no">${esc(character.name)}</b></figcaption></figure></div>`;
}

function stageHtml() {
  const { challenge, result } = Battle.replay;
  const near = viewerSide(challenge);
  const character = replayCharacter();
  const names = [0, 1].map(side => result.players?.[side]?.name || (side === 0 ? challenge.challenger_name : challenge.opponent_name) || `Jogador ${side + 1}`);
  return `<div class="bf-stage" role="dialog" aria-modal="true" aria-labelledby="bfTitle" aria-describedby="bfMeta">
    <div class="bf-top">
      <h2 class="bf-title" id="bfTitle"><span class="bf-team bf-team--near" translate="no">${esc(names[near])}</span><span class="bf-vs">×</span>${character ? `<img class="bf-face" src="./Assets/${esc(character.face)}" alt="">` : ''}<span class="bf-team bf-team--far" translate="no">${esc(names[1 - near])}</span></h2>
      <small class="bf-meta" id="bfMeta">${challenge.ranked ? 'Batalha ranqueada' : `Arena ${esc(modeLabel(challenge.mode))}`}${challenge.bet ? ` · aposta ${Number(challenge.bet)} moedas` : ''} · <span id="bfTurn">Ação 0 de ${Number(result.turns)}</span></small>
      <div class="bf-controls">
        <button class="btn alt" type="button" id="bfSpeed" aria-label="Velocidade do replay">${Battle.speed}×</button>
        <button class="btn alt" type="button" id="bfSkip">Pular</button>
        <button class="btn alt" type="button" id="bfClose">Fechar</button>
      </div>
    </div>
    <div class="bf-arena" id="bfArena">
      <div class="bf-scene" id="bfScene">
        <div class="bf-backdrop" aria-hidden="true"></div>
        <canvas class="bf-fx bf-fx--back" aria-hidden="true"></canvas>
        <div class="bf-units" id="bfUnits"></div>
        <canvas class="bf-fx bf-fx--front" aria-hidden="true"></canvas>
        <div class="bf-texts" id="bfTexts" aria-hidden="true"></div>
        <div class="bf-banner" id="bfBanner" aria-hidden="true"></div>
      </div>
      <div class="bf-inspect" id="bfInspect" hidden></div>
      ${character && !Battle.replay.introduced ? characterHtml(character) : ''}
      <div class="bf-result" id="bfResult" hidden></div>
    </div>
    <div class="bf-bottom">
      <ol class="bf-ticker" id="bfTicker" aria-hidden="true"></ol>
      <details class="bf-log-panel"><summary>Registro completo</summary><div class="battle-log" id="combatLog" aria-live="off"></div></details>
    </div>
  </div>`;
}

function buildStage() {
  const root = $('#battle-stage-root');
  closeStageInternals();
  root.innerHTML = stageHtml();
  document.body.classList.add('battle-stage-open');
  const { challenge, result } = Battle.replay;
  const near = viewerSide(challenge);
  const stage = {
    root,
    arena: $('#bfArena'),
    scene: $('#bfScene'),
    unitsBox: $('#bfUnits'),
    texts: $('#bfTexts'),
    fx: {
      back: new MonCardsParticles.Layer(root.querySelector('.bf-fx--back')),
      front: new MonCardsParticles.Layer(root.querySelector('.bf-fx--front'))
    },
    units: new Map(),
    active: [null, null],
    near,
    layout: 'wide',
    recent: []
  };
  const reduced = Anim.reduced();
  stage.fx.back.enabled = stage.fx.front.enabled = !reduced;
  Battle.stage = stage;

  result.teams.forEach((team, side) => team.forEach((monster, index) => {
    const definition = def(monster.id);
    const stageInfo = MonCardsEngine.evolutionStages.find(item => item.id === monster.stage) || MonCardsEngine.stageForLevel(monster.level);
    const image = MonCardsMonsterCard.battleImageFor(definition || { id: monster.id }, stageInfo.id, monster.variant);
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `bf-unit bf-unit--${side === near ? 'near' : 'far'} element-${monster.element}`;
    element.dataset.unit = unitKey(side, monster.instanceId, monster.id);
    element.setAttribute('aria-label', `${monster.name}, ${monster.element}, nível ${monster.level}, equipe ${side === near ? 'sua' : 'adversária'}`);
    element.innerHTML = plateHtml(monster, stageInfo);
    const sprite = Anim.createSprite({ image, alt: '', element: monster.element });
    // Tamanho da arte na arena, por espécie (só aparência; escala uniforme, entre 0,5 e 1,6).
    const scale = Number(definition?.battleScale);
    if (Number.isFinite(scale) && scale !== 1) sprite.style.setProperty('--art-scale', String(Math.min(1.6, Math.max(0.5, scale))));
    element.append(sprite);
    stage.unitsBox.append(element);
    const remaining = monster.remainingHp ?? result.remaining?.[side]?.[index] ?? 0;
    stage.units.set(element.dataset.unit, { element, sprite, side, index, monster, stage: stageInfo, hp: monster.maxHp, max: monster.maxHp, remaining, defeated: false });
  }));

  stage.observer = new ResizeObserver(() => layoutStage());
  stage.observer.observe(stage.arena);
  layoutStage();
  requestAnimationFrame(() => $('#bfClose')?.focus({ preventScroll: true }));
}

function layoutStage() {
  const stage = Battle.stage;
  if (!stage) return;
  const rect = stage.arena.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const kind = rect.width / rect.height >= 1.15 ? 'wide' : 'tall';
  const layout = LAYOUTS[kind];
  stage.layout = kind;
  stage.arena.dataset.layout = kind;
  const base = layout.sprite(rect.width, rect.height);
  for (const unit of stage.units.values()) {
    const [x, y, depth] = layout[unit.side === stage.near ? 'near' : 'far'][unit.index];
    const style = unit.element.style;
    style.left = `${x}%`;
    style.top = `${y}%`;
    style.setProperty('--size', `${Math.round(base * depth)}px`);
    style.zIndex = String(Math.round(y * 10));
    // Cada um olha para o adversário. Em tela alta, quem espera nos cantos olha para o centro.
    const looks = kind === 'tall' && x !== 50 ? (x < 50 ? 'right' : 'left') : unit.side === stage.near ? 'right' : 'left';
    unit.sprite.classList.toggle('is-mirrored', looks !== (def(unit.monster.id)?.facing || 'left'));
  }
  for (const unit of stage.units.values()) fitPlateName(unit.element.querySelector('.bf-name'));
  // Monstro grande no fundo da arena: a plaquinha desce até caber, para o nome não ser cortado no alto.
  for (const { element } of stage.units.values()) {
    const plate = element.querySelector('.bf-plate');
    plate.style.top = plate.style.left = plate.style.zIndex = '';
    const above = 4 - (element.offsetTop - element.offsetHeight + plate.offsetTop);
    if (above > 0) { plate.style.top = `${Math.ceil(above)}px`; plate.style.zIndex = '1'; }
  }
  // Em tela pequena, as plaquinhas de quem espera se afastam para os lados se a do ativo encostar nelas.
  if (kind === 'tall') {
    const units = [...stage.units.values()].map(unit => ({ unit, plate: unit.element.querySelector('.bf-plate') }));
    for (const { unit, plate } of units) {
      const front = units.find(other => other.unit.side === unit.side && other.unit.index === 0);
      if (!unit.index || !front) continue;
      const a = plate.getBoundingClientRect();
      const b = front.plate.getBoundingClientRect();
      if (a.bottom <= b.top || a.top >= b.bottom) continue;
      const onLeft = a.left < b.left;
      const over = onLeft ? a.right - b.left : b.right - a.left;
      const room = onLeft ? a.left - rect.left - 12 : rect.right - a.right - 4;
      const shift = Math.floor(Math.min(over + 2, room));
      if (over > 0 && shift > 0) plate.style.left = `${onLeft ? -shift : shift}px`;
    }
  }
  stage.fx.back.resize();
  stage.fx.front.resize();
}

function closeStageInternals() {
  const stage = Battle.stage;
  if (!stage) return;
  stage.observer?.disconnect();
  stage.fx.back.clear();
  stage.fx.front.clear();
  Battle.stage = null;
}

// ---------- atualização da interface ----------

function setHp(unit, hp, { instant = false } = {}) {
  if (!unit || hp === undefined || hp === null) return;
  unit.hp = Math.max(0, Math.min(unit.max, Number(hp)));
  const ratio = unit.max ? unit.hp / unit.max : 0;
  const fill = unit.element.querySelector('.bf-hp-fill');
  const lag = unit.element.querySelector('.bf-hp-lag');
  const plate = unit.element.querySelector('.bf-plate');
  if (instant) { fill.style.transition = lag.style.transition = 'none'; }
  fill.style.width = `${ratio * 100}%`;
  lag.style.width = `${ratio * 100}%`;
  plate.dataset.hp = ratio <= 0.25 ? 'low' : ratio <= 0.5 ? 'mid' : 'high';
  unit.element.querySelector('.bf-hp-text').textContent = `${Math.round(unit.hp)}/${Math.round(unit.max)}`;
  if (instant) requestAnimationFrame(() => { fill.style.transition = lag.style.transition = ''; });
}

function setShield(unit, shield) {
  if (!unit || shield === undefined || shield === null) return;
  const value = Math.max(0, Number(shield));
  unit.element.querySelector('.bf-hp-shield').style.width = `${Math.min(100, unit.max ? value / unit.max * 100 : 0)}%`;
  unit.sprite.classList.toggle('has-shield', value > 0);
}

function setActive(side, unit) {
  const stage = Battle.stage;
  const previous = stage.active[side];
  if (previous && previous !== unit) previous.element.classList.remove('is-active');
  stage.active[side] = unit;
  unit?.element.classList.add('is-active');
  updateAdvantage();
}

// Indicador de vantagem elemental entre os dois monstros do duelo atual.
function updateAdvantage() {
  const stage = Battle.stage;
  for (const unit of stage.units.values()) unit.element.querySelector('.bf-adv').hidden = true;
  const [a, b] = stage.active;
  if (!a || !b) return;
  for (const [self, other] of [[a, b], [b, a]]) {
    const multiplier = MonCardsEngine.elementMultiplier(self.monster.element, other.monster.element, C.elements);
    const chip = self.element.querySelector('.bf-adv');
    if (multiplier === 1) continue;
    chip.hidden = false;
    chip.dataset.kind = multiplier > 1 ? 'up' : 'down';
    chip.textContent = multiplier > 1 ? '▲' : '▼';
    chip.title = multiplier > 1 ? `Vantagem elemental contra ${other.monster.name}` : `Desvantagem elemental contra ${other.monster.name}`;
  }
}

function setActing(unit, acting) {
  unit?.element.classList.toggle('is-acting', acting);
}

function geometry(unit) {
  return Anim.geometry(unit.sprite, Battle.stage.scene);
}

// Números e avisos aparecem no canto superior do sprite, sem cobrir a placa nem o centro da arte.
function float(unit, text, kind, offset = 0) {
  const stage = Battle.stage;
  if (!stage || !unit) return;
  const { center, radius } = geometry(unit);
  const width = stage.scene.clientWidth;
  const side = center.x + radius * 1.6 > width ? -1 : 1;
  const x = Math.max(30, Math.min(width - 30, center.x + side * radius * 0.7));
  Fx.floatText(stage.texts, { x, y: center.y - radius * 0.45 + offset }, text, kind, { reduced: Anim.reduced(), speed: Anim.speed });
}

function banner(text, kind = '') {
  const element = $('#bfBanner');
  if (!element) return;
  element.textContent = text;
  element.dataset.kind = kind;
  element.classList.remove('show');
  void element.offsetWidth;
  element.classList.add('show');
}

function abilityLabel(unit, text) {
  const stage = Battle.stage;
  if (!stage || !unit) return;
  // Acima da placa do monstro.
  const box = stage.scene.getBoundingClientRect();
  const plate = unit.element.querySelector('.bf-plate').getBoundingClientRect();
  const label = document.createElement('span');
  label.className = `bf-skill element-${unit.monster.element}`;
  label.textContent = text;
  label.style.left = `${Math.max(70, Math.min(box.width - 70, plate.left + plate.width / 2 - box.left))}px`;
  label.style.top = `${Math.max(14, plate.top - box.top - 14)}px`;
  stage.texts.append(label);
  const animation = label.animate([
    { opacity: 0, transform: 'translate(-50%, -50%) translateY(6px)' },
    { opacity: 1, transform: 'translate(-50%, -50%)', offset: 0.15 },
    { opacity: 1, transform: 'translate(-50%, -50%)', offset: 0.8 },
    { opacity: 0, transform: 'translate(-50%, -50%) translateY(-4px)' }
  ], { duration: Anim.ms(1200) });
  animation.onfinish = animation.oncancel = () => label.remove();
}

function logLine(beat) {
  const stage = Battle.stage;
  if (!stage) return;
  const { entry } = beat;
  const text = describe(beat);
  const mine = entry.side === stage.near;
  const box = $('#combatLog');
  if (box) {
    const line = document.createElement('p');
    line.className = mine ? 'is-near' : 'is-far';
    line.textContent = `Ação ${entry.turn} · ${text}`;
    box.append(line);
    box.scrollTop = box.scrollHeight;
  }
  stage.recent.push({ text, mine });
  if (stage.recent.length > 3) stage.recent.shift();
  const ticker = $('#bfTicker');
  if (ticker) ticker.innerHTML = stage.recent.map(item => `<li class="${item.mine ? 'is-near' : 'is-far'}">${esc(item.text)}</li>`).join('');
  const turn = $('#bfTurn');
  if (turn) turn.textContent = `Ação ${entry.turn} de ${Battle.replay.result.turns}`;
}

// ---------- execução de cada ação ----------

const sleep = ms => Anim.wait(ms);

async function performAttack(entry) {
  const stage = Battle.stage;
  const actor = unitFor(entry.side, entry.instanceId, entry.monsterId);
  const target = unitFor(1 - entry.side, entry.targetInstanceId, entry.targetId);
  if (!actor || !target) return;
  setActing(actor, true);
  const element = actor.monster.element;
  const from = geometry(actor);
  const to = geometry(target);
  const duration = 820;
  // O projétil sai no avanço e chega no instante do impacto.
  const toward = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  // Sai em 14% da ação e chega em 52%, junto com o impacto (Anim.attack).
  setTimeout(() => Fx.projectile(stage.fx, element, toward(from.center, to.center, 0.15), toward(to.center, from.center, 0.2), Anim.ms(duration * 0.38), { scale: from.radius / 60, critical: entry.critical }), Anim.ms(duration * 0.14));
  await Anim.attack(actor.sprite, target.sprite, stage.scene, {
    duration,
    onImpact: () => {
      if (Battle.stage !== stage) return;
      // O golpe acerta a borda do alvo virada para o atacante, sem cobrir o centro da arte.
      const where = geometry(target);
      const source = geometry(actor).center;
      const dx = source.x - where.center.x;
      const dy = source.y - where.center.y;
      const length = Math.hypot(dx, dy) || 1;
      const point = { x: where.center.x + dx / length * where.radius * 0.6, y: where.center.y + dy / length * where.radius * 0.45 };
      Fx.impact(stage.fx, element, point, { radius: where.radius, feet: where.feet, strength: entry.critical ? 1.4 : 1 });
      Fx.hitSpark(stage.fx, point, entry.critical);
      if (entry.bleed) Fx.slashes(stage.fx, point, where.radius);
      if (entry.critical && !Anim.reduced()) Fx.shake(stage.scene, 5, Anim.speed);
      Anim.hit(target.sprite, actor.sprite, stage.scene, { critical: entry.critical });
      setHp(target, entry.targetHp);
      setShield(target, entry.targetShield);
      float(target, `-${entry.damage}`, entry.critical ? 'crit' : 'damage');
      if (entry.critical) float(target, 'CRÍTICO!', 'crit-label', 26);
      else if (entry.elementMultiplier > 1) float(target, 'Vantagem!', 'advantage', 24);
      else if (entry.elementMultiplier < 1) float(target, 'Resistido', 'resist', 24);
      else if (entry.bleed) float(target, 'Sangrando!', 'crit-label', 24);
    }
  });
  setActing(actor, false);
}

async function performAbility(entry) {
  const stage = Battle.stage;
  const owner = unitFor(entry.side, entry.instanceId, entry.monsterId);
  if (!owner) return;
  const ability = abilityOf(entry.monsterId);
  const visual = Fx.abilityVisual(ability?.type);
  const opponent = stage.active[1 - entry.side];
  const failed = entry.stunned === false;
  const effectUnit = visual.on === 'target' && opponent ? opponent : owner;
  setActing(owner, true);
  abilityLabel(owner, ability?.name || entry.action);
  const motion = visual.motion === 'defend' ? Anim.defend(owner.sprite) : Anim.special(owner.sprite);
  if (!failed) {
    setTimeout(() => {
      if (Battle.stage !== stage) return;
      Fx.abilityEffect(stage.fx, visual.effect, owner.monster.element, geometry(effectUnit));
    }, Anim.ms(160));
  }
  if (entry.healing !== undefined) {
    setHp(owner, entry.hp);
    float(owner, `+${entry.healing}`, 'heal');
  }
  if (entry.shield !== undefined) {
    setShield(owner, entry.shield);
    float(owner, `Escudo ${entry.shield}`, 'shield');
  }
  if (failed) float(effectUnit, 'Sem efeito', 'resist');
  else if (entry.stunned) float(effectUnit, 'Atordoado!', 'stun');
  else if (visual.text && entry.healing === undefined && entry.shield === undefined) float(effectUnit, visual.text, 'info');
  await motion;
  setActing(owner, false);
}

async function performBeat(beat) {
  const stage = Battle.stage;
  const { entry, kind } = beat;
  const unit = unitFor(entry.side, entry.instanceId, entry.monsterId);
  logLine(beat);
  switch (kind) {
    case 'attack':
      await performAttack(entry);
      return sleep(150);
    case 'ability':
      await performAbility(entry);
      return sleep(120);
    case 'tick-heal':
      if (!unit) return;
      setHp(unit, entry.hp);
      float(unit, `+${entry.healing}`, 'heal');
      Fx.abilityEffect(stage.fx, 'heal', unit.monster.element, geometry(unit));
      return sleep(480);
    case 'tick-bleed':
      if (!unit) return;
      setHp(unit, entry.hp);
      float(unit, `-${entry.damage}`, 'damage');
      Fx.abilityEffect(stage.fx, 'bleed', unit.monster.element, geometry(unit));
      return sleep(420);
    case 'tick-reduce':
      if (!unit) return;
      Fx.abilityEffect(stage.fx, 'veil', unit.monster.element, geometry(unit));
      float(unit, 'Dano reduzido', 'info');
      return sleep(380);
    case 'stunned':
      if (!unit) return;
      setActing(unit, true);
      Fx.abilityEffect(stage.fx, 'stun', 'Elétrico', geometry(unit));
      float(unit, 'Atordoado', 'stun');
      await Anim.stunned(unit.sprite);
      setActing(unit, false);
      return sleep(150);
    case 'surge':
      if (!unit) return;
      float(unit, 'Surto de energia!', 'advantage');
      Fx.aura(stage.fx, unit.monster.element, { ...geometry(unit).center, feetY: geometry(unit).feet.y }, geometry(unit).radius, 450);
      return sleep(420);
    case 'defeat':
      if (!unit) return;
      unit.defeated = true;
      unit.element.classList.remove('is-active');
      unit.element.classList.add('is-defeated');
      if (stage.active[unit.side] === unit) stage.active[unit.side] = null;
      updateAdvantage();
      await Anim.defeat(unit.sprite, { side: unit.side === stage.near ? -1 : 1 });
      return sleep(160);
    case 'enter':
      if (!unit) return;
      setActive(unit.side, unit);
      banner(`${entry.actor} entra no duelo`, unit.side === stage.near ? 'near' : 'far');
      await Anim.engage(unit.sprite);
      return sleep(200);
    default:
      return sleep(250);
  }
}

async function intro(token) {
  const stage = Battle.stage;
  // O personagem aparece antes da luta, só na primeira vez em que o replay é visto.
  const character = $('#bfCharacter');
  if (character) {
    Battle.replay.introduced = true;
    await character.querySelector('img').decode().catch(() => {});
    await sleep(2000);
    character.remove();
    if (token !== Battle.playback) return;
  }
  const units = [...stage.units.values()];
  const push = stage.layout === 'wide' ? 60 : 50;
  await Promise.all(units.map((unit, order) => {
    const near = unit.side === stage.near;
    const dx = stage.layout === 'wide' ? (near ? -push : push) : 0;
    const dy = stage.layout === 'tall' ? (near ? push : -push) : 0;
    return Anim.enter(unit.sprite, { dx, dy, delay: unit.index * 110 + (near ? 0 : 60) + order * 0 });
  }));
  if (token !== Battle.playback) return;
  const first = [0, 1].map(side => units.find(unit => unit.side === side && unit.index === 0));
  first.forEach(unit => unit && setActive(unit.side, unit));
  banner('Batalha!', 'start');
  await Promise.all(first.map(unit => unit && Anim.engage(unit.sprite)));
  await sleep(380);
}

async function finale(token) {
  const stage = Battle.stage;
  if (!stage || token !== Battle.playback) return;
  const { result } = Battle.replay;
  stage.active = [null, null];
  for (const unit of stage.units.values()) unit.element.classList.remove('is-active');
  updateAdvantage();
  if (result.winner !== null && result.winner !== undefined) {
    const winners = [...stage.units.values()].filter(unit => unit.side === result.winner && !unit.defeated);
    winners.forEach(unit => {
      const where = geometry(unit);
      Fx.celebrate(stage.fx, where.center, where.radius);
      Anim.victory(unit.sprite);
    });
    await sleep(1100);
  } else {
    await sleep(400);
  }
  if (token === Battle.playback) showResult();
}

async function playReplay(token = Battle.playback) {
  const beats = Battle.beats;
  await intro(token);
  for (let index = 0; index < beats.length; index++) {
    if (token !== Battle.playback || !Battle.stage) return;
    await performBeat(beats[index]);
  }
  await finale(token);
}

// Pular para o fim: aplica o estado final sem animações.
function skipToEnd() {
  const stage = Battle.stage;
  if (!stage) return;
  Battle.playback++;
  stage.fx.back.clear();
  stage.fx.front.clear();
  $('#bfCharacter')?.remove();
  stage.root.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel());
  stage.texts.innerHTML = '';
  const box = $('#combatLog');
  if (box) box.innerHTML = '';
  stage.recent = [];
  for (const beat of Battle.beats) logLine(beat);
  for (const unit of stage.units.values()) {
    setHp(unit, unit.remaining, { instant: true });
    setShield(unit, 0);
    unit.element.classList.remove('is-active', 'is-acting');
    unit.defeated = unit.remaining <= 0;
    unit.element.classList.toggle('is-defeated', unit.defeated);
    if (unit.defeated) Anim.setDefeated(unit.sprite, unit.side === stage.near ? -1 : 1);
  }
  stage.active = [null, null];
  updateAdvantage();
  showResult();
}

function showResult() {
  const stage = Battle.stage;
  const box = $('#bfResult');
  if (!stage || !box) return;
  const { challenge, result } = Battle.replay;
  const near = stage.near;
  const outcome = result.winner === null || result.winner === undefined ? 'draw' : result.winner === near ? 'win' : 'loss';
  const title = { win: 'Vitória!', loss: 'Derrota', draw: 'Empate' }[outcome];
  const bet = Number(challenge.bet) || 0;
  const medals = outcome === 'win' ? ECON.battle.medalsForWinner : ECON.battle.medalsForOthers;
  const coins = !bet ? '' : outcome === 'win'
    ? `<li>${gameIcon('coin')} <span>+${bet * 2} moedas (as duas apostas)</span></li>`
    : outcome === 'loss' ? `<li>${gameIcon('coin')} <span>Aposta de ${bet} moedas perdida</span></li>` : `<li>${gameIcon('coin')} <span>Apostas devolvidas (${bet} moedas)</span></li>`;
  // A ranqueada não dá moedas nem medalhas: mostra só os troféus.
  const rewards = challenge.ranked
    ? `<li>🏆 ${challenge.ranked.change > 0 ? '+' : ''}${Number(challenge.ranked.change)} troféus (total: ${Number(challenge.ranked.trophies)})</li>`
    : `<li>${gameIcon('medal')} <span>+${medals} medalhas</span></li>${coins}`;
  const team = side => [...stage.units.values()].filter(unit => unit.side === side)
    .map(unit => `<span class="${unit.remaining > 0 ? '' : 'is-out'}">${esc(unit.monster.name)} <small>${Math.round(unit.remaining)}/${Math.round(unit.max)}</small></span>`).join('');
  const opponent = challenge.ranked ? { username: challenge.opponent_username } : { userId: challenge.challenger_id === myId() ? challenge.opponent_id : challenge.challenger_id };
  const character = replayCharacter();
  box.innerHTML = `<div class="bf-result-card" data-outcome="${outcome}" role="status">
      <h3>${title}</h3>
      <p>${result.turns} ações${challenge.mode === 'balanced' ? ' · Arena Equilibrada' : ''}</p>
      <ul class="bf-rewards">${rewards}</ul>
      <div class="bf-survivors"><div><small>Sua equipe</small>${team(near)}</div><div><small>Adversário</small>${character ? `<span class="bf-result-character"><img class="bf-face" src="./Assets/${esc(character.face)}" alt=""><b translate="no">${esc(character.name)}</b></span>` : ''}${team(1 - near)}</div></div>
      <div class="row"><button class="btn gold" type="button" id="bfReplay">Assistir de novo</button><button class="btn alt" type="button" id="bfCloseResult">Fechar</button>${canInvite(opponent) ? `<button class="btn alt" type="button" ${inviteData(opponent)}>Adicionar adversário como amigo</button>` : ''}</div>
    </div>`;
  box.hidden = false;
  requestAnimationFrame(() => $('#bfReplay')?.focus({ preventScroll: true }));
}

function startReplay() {
  const token = ++Battle.playback;
  Anim.speed = Battle.speed;
  Battle.replay.result = MonCardsEngine.visibleBattle(Battle.replay.result);
  buildStage();
  const stage = Battle.stage;
  stage.fx.back.speed = stage.fx.front.speed = Battle.speed;
  Battle.beats = buildBeats(Battle.replay.result.log || []);
  // Fechado ou trocado antes do primeiro quadro: não começa.
  requestAnimationFrame(() => { if (token === Battle.playback) playReplay(token); });
}

function closeReplay() {
  Battle.playback++;
  closeStageInternals();
  const root = $('#battle-stage-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('battle-stage-open');
  const challengeId = Battle.replay?.challenge?.id;
  Battle.replay = null;
  if (!App.session) return;
  render();
  const opener = challengeId && document.querySelector(`[data-watch="${CSS.escape(challengeId)}"]`);
  (opener || $('#battleHeading') || $('#rankingHeading'))?.focus({ preventScroll: false });
}

async function openReplay(challengeId) {
  try {
    const challenge = await Backend.challenges.result(challengeId);
    if (!challenge?.result) return toast('O resultado desta batalha não está disponível.');
    Battle.replay = { challenge, result: challenge.result };
    startReplay();
  } catch (error) {
    toast(error.message);
  }
}

function toggleInspect(key) {
  const stage = Battle.stage;
  const box = $('#bfInspect');
  if (!stage || !box) return;
  const unit = stage.units.get(key);
  if (!unit || box.dataset.unit === key) { box.hidden = true; box.dataset.unit = ''; return; }
  box.innerHTML = inspectHtml(unit);
  box.dataset.unit = key;
  box.dataset.side = unit.side === stage.near ? 'near' : 'far';
  box.hidden = false;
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
    if (!await askConfirm('Recusar este desafio? A aposta volta para quem desafiou.', { ok: 'Recusar', danger: true })) return;
    await run('challenge.decline', { challengeId: data.decline });
    return loadChallenges();
  }
  if (data.cancelChallenge) {
    const result = await run('challenge.cancel', { challengeId: data.cancelChallenge });
    if (result) toast('Desafio encerrado e aposta devolvida.');
    return loadChallenges();
  }
  if (data.watch) return openReplay(data.watch);
  if (data.unit) return toggleInspect(data.unit);
  if (target.id === 'bfSpeed') {
    Battle.speed = Battle.speed >= 3 ? 1 : Battle.speed + 1;
    Anim.speed = Battle.speed;
    if (Battle.stage) Battle.stage.fx.back.speed = Battle.stage.fx.front.speed = Battle.speed;
    target.textContent = `${Battle.speed}×`;
    return;
  }
  if (target.id === 'bfSkip') return skipToEnd();
  if (target.id === 'bfReplay') return startReplay();
  if (target.id === 'bfClose' || target.id === 'bfCloseResult') return closeReplay();
}

async function battleSubmit(form, fields) {
  if (form.id !== 'challengeForm') return;
  const result = await run('challenge.create', {
    opponent: String(fields.opponent || '').trim().replace(/^@/, '').toLowerCase(),
    bet: Number(fields.bet || 0),
    mode: fields.mode
  });
  if (result) {
    // run() já redesenhou a tela: limpa o formulário que está nela, não o do evento.
    $('#challengeForm')?.reset();
    toast('Desafio enviado! Você verá o resultado quando o adversário aceitar.');
    await loadChallenges();
  }
}

// O palco é um diálogo: Esc fecha e o foco fica preso dentro dele.
document.addEventListener('keydown', event => {
  const dialog = $('#battle-stage-root .bf-stage');
  if (!dialog) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    const inspect = $('#bfInspect');
    if (inspect && !inspect.hidden) { inspect.hidden = true; inspect.dataset.unit = ''; return; }
    closeReplay();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...dialog.querySelectorAll('button:not([disabled]), summary, [href]')].filter(element => element.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}, true);

// Sugestões de jogadores enquanto a pessoa digita (Batalha e Amigos).
document.addEventListener('input', event => {
  const listId = { opponentInput: 'opponentList', friendInput: 'friendPlayers' }[event.target.id];
  if (!listId) return;
  clearTimeout(Battle.searchTimer);
  const value = event.target.value.trim().replace(/^@/, '');
  Battle.searchTimer = setTimeout(async () => {
    try {
      const players = await Backend.findPlayers(value);
      const list = document.getElementById(listId);
      if (list && players.length) list.innerHTML = playerOptions(players);
    } catch {
      // A busca é só uma sugestão; o envio valida o nome de usuário.
    }
  }, 250);
});
