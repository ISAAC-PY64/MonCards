'use strict';

// Luta ao vivo: a pessoa toca no poder do monstro, troca de monstro ou deixa no Auto, e a luta nunca para.
// As contas são de rules/live.js; a arena, as placas e o resultado são de js/arena.js; o desenho dos poderes é de js/golpes.js.
// O mesmo arquivo mostra os replays e os duelos entre amigos, em que os toques já estão gravados.

const HIT_MS = 490; // tempo entre dois golpes
const Live = {
  KEY: 'moncards2-luta', AUTO: 'moncards2-auto', fight: null, commands: null, running: 0, jitter: 0,
  get auto() { try { return localStorage.getItem(this.AUTO) === '1'; } catch { return false; } },
  set auto(on) { try { localStorage.setItem(this.AUTO, on ? '1' : '0'); } catch { /* navegação privada */ } },
  // Os toques ficam no aparelho até o servidor confirmar: se o site fechar no meio, a luta termina deste ponto, no automático.
  save() { if (!this.fight || Battle.replay?.commands) return; try { localStorage.setItem(this.KEY, JSON.stringify({ seed: this.fight.state.seed, step: this.fight.state.step, commands: this.fight.state.commands })); } catch { /* navegação privada */ } },
  saved(seed) { try { const item = JSON.parse(localStorage.getItem(this.KEY)); return item?.seed === seed && item.step > 0 ? item : null; } catch { return null; } },
  clear() { try { localStorage.removeItem(this.KEY); } catch { /* navegação privada */ } }
};

// O que o poder faz, para o botão da luta (curto) e para a carta do monstro (completo).
const POWER_HINT = {
  firstDamage: 'Próximo ataque mais forte', counterBoost: 'Devolve o golpe com mais força', slow: 'Deixa o adversário lento', quake: 'Ataque forte que baixa a defesa',
  firstReduce: 'Reduz o próximo ataque', reduceNext: 'Reduz o próximo ataque', stun: 'Chance de atordoar', healAtHalf: 'Recupera vida', regen: 'Recupera vida aos poucos',
  shield: 'Cria um escudo', shieldLow: 'Cria um escudo', guard: 'Recebe menos dano por 2 ataques'
};
function powerText(ability, level) {
  const tier = level >= 50 ? 4 : level >= 35 ? 3 : level >= 20 ? 2 : level >= 10 ? 1 : 0;
  const percent = number => (Math.round(number * 1000) / 10).toLocaleString(MonCardsI18n.locale);
  const value = percent(ability.values[tier]);
  switch (ability.type) {
    case 'firstDamage': return `Seu próximo ataque causa ${value}% mais dano. Volta depois de 3 ataques.`;
    case 'counterBoost': return `Depois de levar um golpe, seu próximo ataque causa ${value}% mais dano. Volta depois de 3 ataques.`;
    case 'firstReduce': case 'reduceNext': return `O próximo ataque recebido causa ${value}% menos dano. Volta depois de 4 ataques.`;
    case 'quake': return `Seu próximo ataque causa ${value}% mais dano, e a DEF adversária cai ${percent(ability.secondary[tier])}% por 2 ataques. Volta depois de 4 ataques.`;
    case 'slow': return `A VEL adversária cai ${value}% por 2 ataques. Volta depois de 4 ataques.`;
    case 'stun': return `Tem ${value}% de chance de fazer o adversário perder um ataque. Volta depois de 5 ataques.`;
    case 'healAtHalf': return `Recupera ${value}% do HP máximo. Uma vez por luta.`;
    case 'regen': return `Recupera ${value}% do HP máximo depois de cada um dos próximos ${level >= 50 ? 5 : level >= 35 ? 4 : 3} ataques. Uma vez por luta.`;
    case 'shield': return `Cria um escudo de ${value}% do HP máximo. Uma vez por luta.`;
    case 'guard': return `Recebe ${value}% menos dano por 2 ataques. Uma vez por luta.`;
    case 'bleed': return `Sai sozinho: todo ataque deixa o adversário sangrando, e ele perde ${value}% do HP máximo depois de cada um dos próximos 2 ataques.`;
    case 'lastStand': return `Sai sozinho, uma vez por luta: ao levar um golpe fatal, continua com ${value}% do HP máximo.`;
    case 'shieldLow': return ability.monsterId === 'GranitoNormal' ? `Sai sozinho, uma vez por luta: com 30% de HP ou menos, ganha um escudo de ${value}% do HP máximo.` : `Cria um escudo de ${value}% do HP máximo. Uma vez por luta.`;
    default: return '';
  }
}

// ---------- abrir ----------

// options: { teams, seed, title, sides, cup, resultHtml, actionsHtml, back }, mais
//   finish(commands): luta de verdade; pergunta o resultado ao servidor e devolve { winner, resultHtml, actionsHtml } (null = sem resposta);
//   commands + auto: luta já acontecida (replay ou duelo), só para assistir;
//   jump: { commands, step } de uma luta interrompida, que vai direto para o fim.
function openLive(options) {
  Battle.replay = { ...options, live: true };
  startLive();
}
function startLive() {
  const { replay } = Battle;
  const watching = Boolean(replay.commands);
  const token = ++Battle.playback;
  Live.running = 0;
  Live.commands = watching ? [...replay.commands] : null;
  Live.fight = MC2Live.create(replay.teams, C, replay.seed, replay.auto);
  if (!watching && Live.auto) Live.fight.command('a');
  replay.result = MC2Live.summary(Live.fight.state);
  if (!watching && Battle.speed > 2) Battle.speed = 2;
  Anim.speed = Battle.speed;
  Golpes.clear();
  buildStage();
  const { stage } = Battle;
  stage.fx.back.speed = stage.fx.front.speed = Battle.speed;
  stage.root.querySelector('.bf-stage').classList.add('is-live');
  if (watching) $('.bf-bottom').remove();
  else {
    stage.root.querySelector('.bf-stage').classList.add('has-bar');
    $('.bf-controls').insertAdjacentHTML('afterbegin', `<button class="btn alt" type="button" id="liveAuto" aria-pressed="${Live.auto}">Auto</button>`);
    $('.bf-bottom').innerHTML = '<div class="lt-bar" id="liveBar"></div>';
    drawBar(true);
  }
  layoutStage();
  if (replay.jump) return jumpToEnd(replay.jump);
  requestAnimationFrame(() => { if (token === Battle.playback) runLive(token); });
}
const unitAt = (side, index) => [...(Battle.stage?.units.values() || [])].find(unit => unit.side === side && unit.place === index);
const shown = () => new Promise(done => { if (!document.hidden) return done(); document.addEventListener('visibilitychange', () => done(), { once: true }); });

async function runLive(token) {
  await intro(token);
  if (token !== Battle.playback) return;
  Live.running = token;
  drawBar();
  const { fight } = Live;
  while (token === Battle.playback && fight.state.winner === undefined) {
    await shown();
    if (token !== Battle.playback) return;
    while (Live.commands?.length && Live.commands[0][0] <= fight.state.step) showEvents(fight.command(Live.commands.shift()[1]));
    const events = fight.step();
    showEvents(events);
    drawBar();
    if (events.some(item => item.kind !== 'attack')) Live.save();
    await sleep(HIT_MS + (events.some(item => item.kind === 'defeat') ? 450 : 0));
  }
  if (token !== Battle.playback) return;
  // O servidor confere enquanto a vitória aparece.
  const answer = askResult();
  await sleep(700);
  if (token !== Battle.playback) return;
  settleStage();
  const ready = await Promise.all([answer, celebrate(token)]);
  if (token === Battle.playback && ready[0]) showResult();
}

// Resultado: num replay já se sabe; na luta de verdade, quem diz é o servidor.
async function askResult() {
  const { replay } = Battle;
  const token = Battle.playback;
  if (replay.commands) return true;
  Live.save();
  const answer = await replay.finish(Live.fight.state.commands);
  if (token !== Battle.playback) return false;
  if (!answer) { showOffline(); return false; }
  Live.clear();
  Object.assign(replay, answer, { commands: Live.fight.state.commands, finish: null, jump: null });
  replay.result.winner = answer.winner;
  return true;
}
function showOffline() {
  const box = $('#bfResult');
  if (!box) return;
  box.innerHTML = '<div class="bf-result-card" role="alert"><h3>Quase lá!</h3><p>A luta acabou, mas não deu para falar com o servidor. Ela está guardada neste aparelho.</p><div class="row"><button class="btn gold" type="button" id="liveRetry">Tentar de novo</button></div></div>';
  box.hidden = false;
  $('#bfSkip').hidden = $('#bfSpeed').hidden = true;
  $('#liveRetry').focus({ preventScroll: true });
}
async function retryResult() { $('#bfResult').hidden = true; if (await askResult()) showResult(); }

function settleStage() {
  const { state } = Live.fight;
  Battle.replay.result = MC2Live.summary(state);
  Live.running = 0;
  for (const unit of Battle.stage.units.values()) unit.remaining = state.teams[unit.side][unit.place].hp;
  const bar = $('#liveBar');
  if (bar) bar.hidden = true;
  if ($('#liveAuto')) $('#liveAuto').hidden = true;
}
// Pular: o resto da luta acontece de uma vez. Na luta de verdade, no automático.
async function skipLive() {
  const { fight } = Live;
  if (!Battle.stage || Battle.stage.done) return;
  const token = ++Battle.playback;
  if (!Live.commands) fight.command('a');
  while (fight.state.winner === undefined) {
    while (Live.commands?.length && Live.commands[0][0] <= fight.state.step) fight.command(Live.commands.shift()[1]);
    fight.step();
  }
  const { stage } = Battle;
  stage.done = true;
  Golpes.clear();
  stage.fx.back.clear(); stage.fx.front.clear(); stage.texts.innerHTML = '';
  settleStage();
  for (const unit of stage.units.values()) {
    setHp(unit, unit.remaining, { instant: true }); setShield(unit, 0);
    unit.defeated = unit.remaining <= 0;
    unit.element.classList.remove('is-active');
    unit.element.classList.toggle('is-defeated', unit.defeated);
    if (unit.defeated) Anim.setDefeated(unit.sprite, unit.side ? 1 : -1);
  }
  stage.active = [null, null];
  updateAdvantage();
  if (await askResult() && token === Battle.playback) showResult();
}
function jumpToEnd({ commands, step }) {
  // Desfaz o Auto inicial da preferência: valem só os toques que já tinham acontecido.
  Live.fight = MC2Live.create(Battle.replay.teams, C, Battle.replay.seed);
  let next = 0;
  while (Live.fight.state.winner === undefined && Live.fight.state.step < step) {
    while (next < commands.length && commands[next][0] <= Live.fight.state.step) Live.fight.command(commands[next++][1]);
    Live.fight.step();
  }
  while (next < commands.length && commands[next][0] <= Live.fight.state.step) Live.fight.command(commands[next++][1]);
  return skipLive();
}

// ---------- o que aparece ----------

// Quem luta vem para a frente; quem saiu vai para o lugar dele.
function bringForward(unit) {
  const { stage } = Battle;
  const front = [...stage.units.values()].find(other => other.side === unit.side && other.index === 0);
  if (front !== unit) { [front.index, unit.index] = [unit.index, front.index]; layoutStage(); setTimeout(() => { if (Battle.stage === stage) layoutStage(); }, 420); }
  setActive(unit.side, unit);
}
// A vida na tela muda por diferença, na ordem em que cada coisa aparece: um poder tocado enquanto um golpe ainda está no ar
// não é apagado quando ele chega. `seen`: vida e escudo já mostrados.
const seenOf = unit => (unit.seen ||= { hp: unit.hp, shield: 0 });
function lifeBy(unit, delta) { const seen = seenOf(unit); seen.hp = Math.max(0, seen.hp + delta); setHp(unit, seen.hp); }
function shieldBy(unit, delta) { const seen = seenOf(unit); seen.shield += delta; setShield(unit, seen.shield); }

function strike(item) {
  const { stage } = Battle;
  const actor = unitAt(item.side, item.index);
  const target = unitAt(1 - item.side, item.target);
  const duration = 540;
  const { element } = actor.monster;
  const from = geometry(actor), to = geometry(target);
  const toward = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  const big = item.critical || item.boosted;
  setTimeout(() => { if (Battle.stage === stage && !stage.done) Fx.projectile(stage.fx, element, toward(from.center, to.center, .15), toward(to.center, from.center, .2), Anim.ms(duration * .38), { scale: from.radius / 60 * (item.boosted ? 1 : .75), critical: big }); }, Anim.ms(duration * .14));
  Anim.attack(actor.sprite, target.sprite, stage.scene, { duration, onImpact: () => {
    if (Battle.stage !== stage || stage.done) return;
    const where = geometry(target), source = geometry(actor).center;
    const dx = source.x - where.center.x, dy = source.y - where.center.y, length = Math.hypot(dx, dy) || 1;
    const point = { x: where.center.x + dx / length * where.radius * .6, y: where.center.y + dy / length * where.radius * .45 };
    if (big) Fx.impact(stage.fx, element, point, { radius: where.radius, feet: where.feet, strength: item.boosted ? 1.5 : 1.4 });
    if (actor.monster.id === 'Polektor') Golpes.play('Polektor', actor, target);
    Fx.hitSpark(stage.fx, point, big);
    if (item.critical && !Anim.reduced()) Fx.shake(stage.scene, 3, Anim.speed);
    Anim.hit(target.sprite, actor.sprite, stage.scene, { critical: item.critical, duration: 260 });
    lifeBy(target, item.absorbed - item.damage);
    if (item.absorbed) shieldBy(target, -item.absorbed);
    Live.jitter = (Live.jitter + 1) % 3;
    float(target, `-${item.damage}`, item.critical ? 'crit' : 'damage', Live.jitter * 15 - 15);
  } });
}

function showEvents(events) {
  const { stage } = Battle;
  if (!stage || !events.length) return;
  // O que é consequência do golpe só aparece quando ele acerta.
  const hit = events.findIndex(item => item.kind === 'attack');
  if (hit >= 0 && hit < events.length - 1) {
    const after = events.slice(hit + 1);
    setTimeout(() => { if (Battle.stage === stage && !stage.done) showEvents(after); }, Anim.ms(540 * (Anim.reduced() ? .2 : .52)) + 12);
    events = events.slice(0, hit + 1);
  }
  for (const item of events) {
    const unit = unitAt(item.side, item.index);
    if (item.kind === 'attack') strike(item);
    else if (item.kind === 'power') {
      const where = Fx.abilityVisual(item.type).on === 'target' ? stage.active[1 - item.side] || unit : unit;
      abilityLabel(unit, item.name);
      Golpes.play(unit.monster.id, unit, stage.active[1 - item.side]);
      if (item.revived) { lifeBy(unit, item.revived); float(unit, 'Resistiu!', 'heal'); }
      if (item.healing) { lifeBy(unit, item.healing); float(unit, `+${item.healing}`, 'heal'); }
      if (item.gained) { shieldBy(unit, item.gained); float(unit, `Escudo ${item.shield}`, 'shield'); }
      if (item.stunned !== undefined) float(where, item.stunned ? 'Atordoado!' : 'Sem efeito', item.stunned ? 'stun' : 'resist');
      if (item.power && !Anim.reduced()) { stage.scene.classList.remove('lt-flash', 'lt-flash--foe'); void stage.scene.offsetWidth; stage.scene.classList.add(item.side ? 'lt-flash--foe' : 'lt-flash'); }
    } else if (item.kind === 'swap' || item.kind === 'enter') {
      bringForward(unit);
      Anim.engage(unit.sprite);
      if (item.kind === 'swap') float(unit, 'Entrando!', 'info');
    } else if (item.kind === 'defeat') {
      unit.defeated = true;
      unit.element.classList.remove('is-active');
      unit.element.classList.add('is-defeated');
      if (stage.active[unit.side] === unit) stage.active[unit.side] = null;
      updateAdvantage();
      Anim.defeat(unit.sprite, { side: unit.side ? 1 : -1 });
    } else if (item.kind === 'heal') { lifeBy(unit, item.healing); float(unit, `+${item.healing}`, 'heal'); Fx.abilityEffect(stage.fx, 'heal', unit.monster.element, geometry(unit)); }
    else if (item.kind === 'bleed') { lifeBy(unit, -item.damage); float(unit, `-${item.damage}`, 'damage', 20); Fx.abilityEffect(stage.fx, 'bleed', unit.monster.element, geometry(unit)); }
    else if (item.kind === 'stunned') { Fx.abilityEffect(stage.fx, 'stun', 'Elétrico', geometry(unit)); Anim.stunned(unit.sprite, { duration: 300 }); }
  }
}

// ---------- comandos ----------

const attacksLeft = hits => Math.ceil(hits / MC2Live.HITS);
// `fresh` monta os botões; depois só mudam os estados, para nenhum toque se perder no meio de uma troca de desenho.
function drawBar(fresh) {
  const bar = $('#liveBar');
  if (!bar) return;
  const { fight } = Live;
  const team = fight.state.teams[0];
  const icon = monster => `<img src="${esc(faceUrl(monster.id, monster.variant || '1'))}" alt="">`;
  if (fresh) bar.innerHTML = `<button class="lt-power" type="button" id="livePower"><span class="lt-fill"></span>${team.map((monster, index) => `<span class="lt-face" data-face="${index}">${icon(monster)}</span>`).join('')}<span class="lt-text"><b></b><small></small></span></button>
    ${team.length > 1 ? `<div class="lt-bench">${team.map((monster, index) => `<button type="button" data-swap="${index}">${icon(monster)}<span><b>${esc(monster.name)}</b><i><u></u></i><small></small></span></button>`).join('')}</div>` : ''}`;
  const now = fight.state.active[0];
  const me = team[now];
  const power = $('#livePower');
  const why = fight.blocked(0);
  const running = Live.running === Battle.playback;
  bar.querySelectorAll('[data-face]').forEach(item => { item.hidden = Number(item.dataset.face) !== now; });
  power.style.setProperty('--fill', !me.power ? 0 : why !== 'carregando' ? 1 : me.power.recharge ? 1 - me.cool / me.power.recharge : 0);
  power.dataset.state = !me.power ? 'passive' : why || !running ? 'wait' : 'ready';
  power.setAttribute('aria-disabled', String(Boolean(why) || !running));
  const left = attacksLeft(me.cool);
  const text = !me.power ? 'Sai sozinho' : !why ? POWER_HINT[me.type] : why === 'vida cheia' ? 'Vida cheia' : why !== 'carregando' ? 'Precisa levar um golpe' : !me.power.recharge ? 'Já usado nesta luta' : left === 1 ? 'Volta em 1 ataque' : `Volta em ${left} ataques`;
  const put = (element, value) => { if (element.dataset.text !== value) { element.dataset.text = value; element.textContent = value; } };
  put(power.querySelector('b'), me.abilityName);
  put(power.querySelector('small'), text);
  bar.querySelectorAll('[data-swap]').forEach(item => {
    const index = Number(item.dataset.swap), monster = team[index];
    item.hidden = index === now;
    item.setAttribute('aria-disabled', String(!running || !fight.canSwap(0, index)));
    item.querySelector('u').style.width = `${monster.hp / monster.maxHp * 100}%`;
    put(item.querySelector('small'), monster.hp <= 0 ? 'Desmaiado' : fight.state.swapCool[0] ? `Troca em ${attacksLeft(fight.state.swapCool[0])}` : 'Trocar');
  });
}
function order(what) {
  if (Live.commands || Live.fight?.state.winner !== undefined || Live.running !== Battle.playback) return;
  const events = Live.fight.command(what);
  if (events.length) { showEvents(events); drawBar(); Live.save(); }
}

// Antes do ouvinte da arena, que só conhece a luta já pronta.
document.addEventListener('click', event => {
  if (!Battle.replay?.live || !Battle.stage) return;
  const target = event.target.closest('button');
  if (!target) return;
  const mine = {
    bfSkip: skipLive, bfReplay: startLive, livePower: () => order('p'), liveRetry: retryResult,
    liveAuto: () => { Live.auto = !Live.auto; target.setAttribute('aria-pressed', String(Live.auto)); Live.fight.command(Live.auto ? 'a' : 'm'); Live.save(); },
    bfSpeed: () => { Battle.speed = Battle.speed >= (Live.commands ? 4 : 2) ? 1 : Battle.speed * 2; Anim.speed = Battle.stage.fx.back.speed = Battle.stage.fx.front.speed = Battle.speed; target.textContent = `${Battle.speed}×`; }
  }[target.id] || (target.dataset.swap && (() => order(Number(target.dataset.swap))));
  if (!mine) return;
  event.stopImmediatePropagation();
  mine();
}, true);
addEventListener('pagehide', () => { if (Live.running && Live.running === Battle.playback) Live.save(); });
