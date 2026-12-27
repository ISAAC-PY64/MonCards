'use strict';

// Telas do MonCards2. Quem decide é o servidor (rules/server.js e rules/game.js); aqui só se mostra o estado e
// se mandam intenções por `act`, que é sempre assíncrono: use `await`.

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const N = MC2Numbers;
const G = MC2Game;
let Net = null;
const App = { social: null, person: null, busy: false, loadedAt: 0, state: null, view: 'mapa', minutes: 30, clockOffset: 0, pending: [], sheet: null, hatch: null, people: [] };
let C = null;

const def = id => C.monsters.find(monster => monster.id === id);
const cardDef = id => C.cards.find(card => card.id === id);
const art = (id, variant) => MonCardsMonsterCard.battleImageFor(def(id), 'jovem', variant);
const ELEMENT_FILES = { Fogo: 'fire', Água: 'water', Natureza: 'nature', Elétrico: 'electric', Terra: 'earth', Gelo: 'ice', Normal: 'normal' };
const elementIcon = element => `<img class="el-icon" src="./Assets/Cards/Elements/${ELEMENT_FILES[element]}.svg" alt="${esc(element)}">`;

const ICONS = {
  map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14M15 6v14"/>',
  clock: '<circle cx="12" cy="12.5" r="8"/><path d="M12 8v4.8l3 1.8"/>',
  paw: '<ellipse cx="7" cy="10" rx="1.7" ry="2.3"/><ellipse cx="10.3" cy="6.3" rx="1.7" ry="2.3"/><ellipse cx="14.7" cy="6.3" rx="1.7" ry="2.3"/><ellipse cx="18" cy="10" rx="1.7" ry="2.3"/><path d="M12.5 11.5c-3 0-5.5 3.200-5.5 5.600 0 1.700 1.300 2.400 2.700 2.100 1-.2 1.800-.6 2.800-.6s1.800.4 2.800.6c1.400.3 2.700-.4 2.700-2.100 0-2.400-2.500-5.600-5.500-5.600Z"/>',
  swords: '<path d="M4.5 4.5 15 15M19.5 4.5 9 15M12.5 17.5l5-5M6.5 12.5l5 5M16 16l3.5 3.5M8 16l-3.5 3.5"/>',
  book: '<path d="M12 6.5C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500Zm0 0V20"/>',
  shop: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5"/>',
  check: '<path d="m5.500 12.500 4.200 4.200 8.800-9.400"/>',
  lock: '<rect x="5.500" y="11" width="13" height="9" rx="1.500"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5.500H3.500C3.500 9 5 10.500 7.500 10.500M17 5.500h3.500c0 3.500-1.500 5-4 5M12 14v3.500M8 20.500h8M9.500 20.500c0-2 1-3 2.500-3s2.500 1 2.500 3"/>',
  crown: '<path d="m4 8 4 4 4-7 4 7 4-4-1.500 10h-13Z"/>',
  friends: '<circle cx="9" cy="8.500" r="3.300"/><path d="M3 19c0-3.500 2.700-5.500 6-5.500s6 2 6 5.500M15.500 5.500a3.200 3.200 0 0 1 0 6M17.500 14c2.200.6 3.500 2.400 3.500 5"/>',
  heart: '<path d="M12 20C6 15.500 3.500 12.500 3.500 9A4.300 4.300 0 0 1 12 7.500 4.300 4.300 0 0 1 20.500 9c0 3.500-2.500 6.500-8.500 11Z"/>',
  back: '<path d="M14.500 5 8 12l6.500 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
const BOLT = '<svg class="bolt" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13.500 1.500 4 13.500h6L8.500 22.500 20 9.500h-6.500Z"/></svg>';
const GEM = '<svg class="gem" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 4h10l4 5.500L12 21 3 9.500Z"/><path class="gem-line" d="M3 9.500h18M7 4l5 17 5-17"/></svg>';
const FLAME = '<svg class="flame" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12.500 1.500c.5 4.500 6.500 7 6.500 13a7 7 0 0 1-14 0c0-3 1.500-5 3-6.500.2 2 .9 3 2 3.500-.3-4 .5-7.500 2.500-10Z" fill="#e4622a"/><path d="M12.300 11c.4 2.200 3 3.200 3 6a3.300 3.300 0 0 1-6.600 0c0-1.400.6-2.300 1.400-3 .2.800.6 1.200 1.100 1.300 0-1.600.3-3 1.100-4.300Z" fill="#ffd15a"/></svg>';
const COIN = '<img class="coin" src="./Assets/UI/moeda.webp" alt="">';

// ---------- relógio, estado e ações ----------

// Relógio do servidor: a diferença para o do aparelho é medida a cada resposta.
const nowMs = () => Date.now() + App.clockOffset;
const context = () => ({ now: nowMs(), ...G.daysIn(nowMs(), App.state?.timeZone) });

// Manda uma intenção ao servidor e devolve o resultado, ou null se foi recusada. Uma de cada vez:
// toques repetidos enquanto a resposta não chega são ignorados.
async function act(action, payload = {}) {
  const answer = await ask(() => Net.act(action, payload));
  return answer ? answer.result || {} : null;
}

async function ask(request) {
  if (App.busy) return null;
  App.busy = true;
  const slow = setTimeout(() => document.body.classList.add('is-busy'), 250);
  try {
    const answer = await request();
    receive(answer);
    return answer;
  } catch (error) {
    if (['unauthorized', 'no_profile'].includes(error.code)) { location.replace(MC2Net.LOGIN); return null; }
    if (error.code === 'conflict') await reload().catch(() => {});
    if (!error.code) console.error('MonCards2:', error);
    toast(error.message && (error.code || error instanceof MC2Server.ServerError || Net.mode === 'local') ? error.message : 'Algo deu errado aqui. Tente de novo.');
    return null;
  } finally {
    clearTimeout(slow);
    App.busy = false;
    document.body.classList.remove('is-busy');
  }
}

function receive(answer) {
  if (answer?.now) App.clockOffset = answer.now - Date.now();
  if (answer?.state) App.state = G.upgradeState(answer.state);
  if (answer?.social) App.social = answer.social;
}

// Busca de novo o progresso e os amigos (outro aparelho pode ter mudado).
async function reload() { receive(await Net.act('load', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })); App.loadedAt = Date.now(); }

function toast(message) {
  const box = $('#toast');
  // Com a janela aberta, o aviso precisa estar dentro dela para aparecer por cima.
  ($('#sheet').open ? $('#sheet') : document.body).append(box);
  box.textContent = message;
  box.style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { box.style.display = 'none'; }, 3400);
}

const formatDuration = minutes => (minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`);
const pad = number => String(number).padStart(2, '0');
const formatClock = seconds => (seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds % 3600 / 60))}:${pad(seconds % 60)}` : `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`);

// ---------- desenho geral ----------

let painted = '';
function render() {
  const state = App.state;
  const focusing = Boolean(state.focus || state.demoStartedAt);
  const onboarding = !state.demoDone;
  document.documentElement.classList.toggle('is-focusing', focusing);
  document.body.classList.toggle('is-onboarding', onboarding);
  document.body.dataset.view = focusing ? 'foco' : onboarding ? 'inicio' : App.view;
  $('#hud').innerHTML = onboarding || focusing ? '' : hudHtml();
  $('#tabs').innerHTML = onboarding || focusing ? '' : tabsHtml();
  const key = focusing ? `foco|${state.focus?.startedAt || state.demoStartedAt}` : onboarding ? `inicio|${state.starter}` : App.view === 'amigos' ? `amigos|${App.person?.username || ''}` : App.view;
  // A tela de foco não é refeita, para as animações não reiniciarem.
  if (focusing && painted === key) return updateFocus();
  const same = painted === key;
  painted = key;
  $('#app').innerHTML = focusing ? focusHtml() : onboarding ? onboardingHtml() : { mapa: mapHtml, focar: startFocusHtml, monstros: monstersHtml, amigos: friendsHtml, loja: shopHtml }[App.view]();
  if (focusing) updateFocus();
  if (!same) {
    window.scrollTo({ top: 0 });
    if (key === 'mapa') scrollToCurrent(false);
  }
}

function hudHtml() {
  const state = App.state;
  const level = G.playerLevel(state.xp);
  const next = N.player.levels[level];
  const base = N.player.levels[level - 1];
  const progress = next ? 100 * (state.xp - base) / (next - base) : 100;
  const streak = G.streakNow(state, context());
  return `<div class="hud-level" title="${next ? `${state.xp}/${next} XP para o nível ${level + 1}` : 'Nível máximo desta versão'}"><small>Nível</small><b>${level}</b><span class="hud-bar"><i style="width:${progress}%"></i></span></div>
    <div class="hud-item hud-energy" aria-label="${G.energyOf(state)} de energia">${BOLT}<b>${G.energyOf(state)}</b></div>
    <div class="hud-item" aria-label="${state.gold} de ouro">${COIN}<b>${state.gold}</b></div>
    <div class="hud-item" aria-label="Sequência de ${streak} dias">${FLAME}<b>${streak}</b></div>
    <button class="hud-dev" type="button" data-go="conta" aria-label="Conta e opções">${icon('menu')}</button>`;
}

const tabsHtml = () => [['mapa', 'map', 'Mapa'], ['focar', 'clock', 'Focar'], ['monstros', 'paw', 'Monstros'], ['amigos', 'friends', 'Amigos'], ['loja', 'shop', 'Loja']]
  .map(([view, symbol, label]) => `<button type="button" data-view="${view}" class="${App.view === view ? 'active' : ''}" ${App.view === view ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${label}</span></button>`).join('');

// ---------- começo ----------

const STARTER_TEXT = {
  Ignis: 'Bate forte e cai rápido.', Aquilo: 'Rápido, e se cura no meio da luta.', Sylvi: 'Aguenta mais e se recupera aos poucos.'
};

function onboardingHtml() {
  const starter = App.state.starter;
  if (!starter) {
    return `<section class="start"><h1>Escolha seu primeiro monstro</h1><p>Ele vai lutar e treinar com você desde o começo.</p>
      <div class="starters">${N.starters.map(id => `<button class="starter element-${esc(def(id).element)}" type="button" data-starter="${esc(id)}">
        <img class="starter-art" src="${esc(art(id))}" alt=""><b>${esc(def(id).name)}</b><span>${elementIcon(def(id).element)} ${esc(def(id).element)}</span><small>${STARTER_TEXT[id]}</small></button>`).join('')}</div></section>`;
  }
  return `<section class="start"><h1>${esc(def(starter).name)} está com você!</h1>
    <img class="start-hero" src="${esc(art(starter, App.state.monsters[0].variant))}" alt="">
    <p>Enquanto você foca, seus monstros descansam e treinam. O foco vira <b>energia</b> para você e <b>XP</b> para eles.</p>
    <button class="btn gold big" type="button" data-act="demo">Focar por ${N.demo.seconds} segundos</button></section>`;
}

// ---------- foco ----------

function focusClock() {
  const state = App.state;
  const demo = !state.focus;
  const total = demo ? N.demo.seconds : state.focus.minutes * 60;
  const elapsed = Math.max(0, (nowMs() - (demo ? state.demoStartedAt : state.focus.startedAt)) / 1000);
  return { demo, total, elapsed: Math.min(total, elapsed), remaining: Math.max(0, Math.ceil(total - elapsed)) };
}

// 1/3 descansando, 1/3 treinando, 1/3 descansando. É só visual.
const PHASES = [['descanso', 'Descansando'], ['treino', 'Treinando'], ['descanso', 'Descansando de novo']];

// O boneco fica à direita, então todos treinam virados para a direita.
const camperArt = monster => `<span class="camper-art"><img class="${def(monster.id).facing === 'right' ? '' : 'is-mirrored'}" src="${esc(art(monster.id, monster.variant))}" alt=""></span>`;

// Anel, cena e textos iguais aos da sessão de estudo do MonCards (mesmas classes de estilo).
function focusHint(clock) {
  if (clock.demo) return 'Uma demonstração rápida. Depois, você escolhe o tempo.';
  const today = context().today;
  if (App.state.streak.lastDate === today) return 'A sequência de hoje já está garantida. Continue no seu ritmo.';
  const missing = N.focus.streakMinutes - G.minutesToday(App.state, today) - Math.floor(clock.elapsed / 60);
  return missing > 0 ? `Faltam ${missing} min para garantir a sequência de hoje.` : 'Ao terminar, a sequência de hoje fica garantida.';
}

function focusHtml() {
  const clock = focusClock();
  const team = G.activeMonsters(App.state);
  return `<section class="focus study-focus" aria-labelledby="focusTitle">
    <h1 id="focusTitle" class="focus-kicker">Hora de focar</h1>
    <div class="focus-ring"><svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle class="focus-ring-track" cx="60" cy="60" r="54"/><circle class="focus-ring-fill" id="focusRing" cx="60" cy="60" r="54" pathLength="100"/></svg>
      <div class="focus-ring-text"><b id="focusTime" role="timer"></b><small>restantes de ${clock.demo ? `${clock.total} segundos` : formatDuration(clock.total / 60)}</small></div></div>
    <p class="focus-hint" id="focusHint"></p>
    <div class="training" id="camp" role="img" aria-label="Seus monstros descansam e treinam enquanto você foca">
      <img class="camp-fire" src="./Assets/Ornaments/fogueira.webp" alt="">
      ${team.map((monster, index) => `<div class="trainer" style="--train-delay:${(-1.4 * index).toFixed(1)}s"><span class="trainer-art"><img class="${def(monster.id).facing === 'right' ? '' : 'is-mirrored'}" src="${esc(art(monster.id, monster.variant))}" alt="" draggable="false"></span><span class="trainer-dummy"><img src="./Assets/UI/boneco-treino.webp" alt="" draggable="false"></span><span class="camper-z" aria-hidden="true">z</span></div>`).join('')}
    </div>
    <p id="focusPhase" class="focus-phase" aria-live="polite"></p>
    ${clock.demo ? '' : `<button class="btn alt focus-stop" type="button" data-act="stop-focus">Encerrar foco</button>
    <p class="focus-note">Você pode fechar o site: o tempo continua contando.</p>
    ${Net.mode === 'local' ? '<div class="dev-inline"><small>Só na versão de teste:</small><button type="button" data-skip="6">+6 min</button><button type="button" data-skip="30">+30 min</button></div>' : ''}`}
  </section>`;
}

function updateFocus() {
  const clock = focusClock();
  const time = $('#focusTime');
  if (!time) return;
  time.textContent = formatClock(clock.remaining);
  $('#focusRing').style.strokeDashoffset = String(100 * clock.elapsed / clock.total);
  $('#focusHint').textContent = focusHint(clock);
  const phase = Math.min(2, Math.floor(clock.elapsed / clock.total * 3));
  const camp = $('#camp');
  if (camp.dataset.phase !== String(phase)) {
    camp.dataset.phase = String(phase);
    camp.dataset.mode = PHASES[phase][0];
    $('#focusPhase').textContent = PHASES[phase][1];
  }
  if (!clock.remaining) finishFocus();
}

async function finishFocus() {
  // Sem conexão, tenta de novo só depois de alguns segundos.
  if (App.busy || Date.now() < (finishFocus.retryAt || 0)) return;
  const demo = !App.state.focus;
  const result = await act(demo ? 'demo.finish' : 'focus.finish');
  if (!result) { finishFocus.retryAt = Date.now() + 5000; painted = ''; render(); return; }
  App.view = demo ? 'mapa' : 'focar';
  render();
  if (demo) App.view = 'mapa';
  openSheet('foco', { ...result, demo, duos: demo ? [] : duosToday() });
  if (!demo) refreshSocial();
}

// Seletor circular do MonCards (js/app.js, studyDialHtml): mesmo desenho, mesmo arraste e mesmos limites.
const DIAL = { min: N.focus.minMinutes, max: N.focus.maxMinutes, step: N.focus.stepMinutes };
const clampMinutes = value => Math.min(DIAL.max, Math.max(DIAL.min, Math.round(Number(value) / DIAL.step) * DIAL.step || 30));

function focusDialHtml() {
  const minutes = App.minutes;
  const ticks = Array.from({ length: 24 }, (_, index) => `<line class="${index % 6 ? '' : 'is-major'}" x1="60" y1="${index % 6 ? 15.5 : 14.5}" x2="60" y2="18" transform="rotate(${index * 15} 60 60)"/>`).join('');
  return `<div class="study-dial" id="focusDial" style="--dial-angle:${minutes / DIAL.max * 360}deg">
      <input type="range" id="focusMinutes" min="${DIAL.min}" max="${DIAL.max}" step="${DIAL.step}" value="${minutes}" aria-label="Tempo de foco" aria-valuetext="${formatDuration(minutes)}">
      <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><g class="dial-ticks">${ticks}</g><circle class="dial-track" cx="60" cy="60" r="52"/>
        <circle class="dial-fill" id="focusDialFill" cx="60" cy="60" r="52" pathLength="100" transform="rotate(-90 60 60)" style="stroke-dashoffset:${100 - minutes / DIAL.max * 100}"/></svg>
      <div class="dial-hit" aria-hidden="true"><span class="dial-arm"><span class="dial-knob"></span></span></div>
      <div class="dial-center" aria-hidden="true"><b id="focusDialValue">${minutes}</b><small>minutos</small></div>
    </div>`;
}

function focusGainHtml() {
  const points = G.pointsFor(App.minutes, G.minutesToday(App.state, context().today));
  const energy = Math.floor((App.state.energyPoints % N.energy.pointsPerEnergy + points) / N.energy.pointsPerEnergy);
  return `${BOLT}<b>+${energy}</b> de energia <span>e</span> <b>+${App.minutes} XP</b> para cada monstro da equipe`;
}

function setFocusMinutes(value) {
  const minutes = clampMinutes(value);
  if (minutes === App.minutes) return;
  App.minutes = minutes;
  try { localStorage.setItem('moncards2-minutos', String(minutes)); } catch { /* navegação privada */ }
  const dial = $('#focusDial');
  if (!dial) return;
  dial.style.setProperty('--dial-angle', `${minutes / DIAL.max * 360}deg`);
  $('#focusDialFill').style.strokeDashoffset = 100 - minutes / DIAL.max * 100;
  $('#focusDialValue').textContent = minutes;
  $('#focusMinutes').value = minutes;
  $('#focusMinutes').setAttribute('aria-valuetext', formatDuration(minutes));
  $('#focusGain').innerHTML = focusGainHtml();
}

// Minutos na posição do dedo (0 no alto, sentido horário).
function dragFocusDial(event, start = false) {
  const box = $('#focusDial')?.getBoundingClientRect();
  if (!box) return;
  const angle = Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY);
  const position = (angle / (2 * Math.PI) + 1) % 1 * DIAL.max;
  // Ao passar do alto arrastando, para no limite em vez de pular de 120 para 10 (ou o contrário).
  const crossed = Math.abs(position - App.minutes) > DIAL.max / 2 && (!start || position < DIAL.min / 2);
  setFocusMinutes(crossed ? (App.minutes > DIAL.max / 2 ? DIAL.max : DIAL.min) : position);
}

function startFocusHtml() {
  const state = App.state;
  const today = G.minutesToday(state, context().today);
  const streakLeft = N.focus.streakMinutes - today;
  const tier = N.energy.tiers.find(item => item.untilMinute === null || today < item.untilMinute);
  return `<section class="panel start-focus"><h1>Quanto tempo você vai focar?</h1>
    ${focusDialHtml()}
    <p class="focus-gain" id="focusGain">${focusGainHtml()}</p>
    <button class="btn gold big" type="button" data-act="start-focus">Começar</button></section>
  <section class="panel"><h2>Hoje</h2><p><b>${formatDuration(today)}</b> de foco. ${streakLeft > 0 ? `Faltam ${streakLeft} min para a sequência de hoje.` : 'A sequência de hoje está garantida.'}</p>
    <p class="muted">Agora, cada ${N.energy.pointsPerEnergy / tier.points} minutos dão 1 de energia. Ela vem mais devagar conforme o foco do dia aumenta; o XP dos monstros não muda.</p></section>`;
}

// ---------- mapa ----------

const KIND_NAMES = { training: 'Treino', fight: 'Luta', boss: 'Chefe', chest: 'Baú', egg: 'Ovo', story: 'História', tournament: 'Torneio' };
const ROUTE_NAMES = { atalho: 'Atalho', lateral: 'Caminho lateral', longo: '' };

function currentStop() {
  const open = C.region.stops.filter(stop => G.isOpen(App.state, stop) && !G.progressOf(App.state, stop.id).done);
  return open.find(stop => stop.route !== 'lateral' && stop.route !== 'atalho') || open[0] || null;
}

function mapHtml() {
  const state = App.state;
  const done = id => G.progressOf(state, id).done;
  const open = stop => G.isOpen(state, stop);
  const current = currentStop();
  return `<section class="map" aria-label="Mapa: ${esc(C.region.name)}">${sceneryHtml()}${roadsHtml(C.region, done, open)}
    ${C.region.parts.map(partHtml).join('')}
    ${C.region.stops.map(stop => nodeHtml(stop, current)).join('')}${portalHtml(done(C.region.stops[C.region.stops.length - 1].id))}</section>`;
}

function nodeHtml(stop, current) {
  const progress = G.progressOf(App.state, stop.id);
  const open = G.isOpen(App.state, stop);
  const place = placeOf(stop.id);
  const status = progress.done ? 'is-done' : open ? 'is-open' : 'is-locked';
  const boss = stop.kind === 'boss';
  const picture = {
    training: () => '<img src="./Assets/UI/boneco-treino.webp" alt="">', fight: () => icon('swords'), tournament: () => icon('trophy'), story: () => icon('book'),
    chest: () => `<img src="./Assets/Chests/basico.webp" alt="">`, egg: () => `<img src="./Assets/Eggs/basico${progress.done ? '-quebrado' : ''}.webp" alt="">`,
    boss: () => (progress.seen.length ? `<img src="${esc(art(stop.fights[0].foes[0].monsterId))}" alt="">` : '<span class="unknown">?</span>')
  }[stop.kind]();
  const pips = stop.kind === 'fight' && open && !progress.done ? `<span class="pips">${[0, 1, 2].map(index => `<i class="${index < progress.wins ? 'on' : ''}"></i>`).join('')}</span>` : '';
  const badge = progress.platinum ? `<span class="node-badge is-platinum">${GEM}</span>` : progress.done ? `<span class="node-badge">${icon('check')}</span>` : open ? '' : `<span class="node-badge is-lock">${icon('lock')}</span>`;
  const label = `${stop.id ? `Parada ${stop.id}: ` : ''}${KIND_NAMES[stop.kind]}${progress.done ? ', concluída' : open ? ', aberta' : ', fechada'}`;
  return `<button type="button" class="node node--${stop.kind}${stop.kind === 'tournament' ? ' node--boss' : ''} ${status}${current?.id === stop.id ? ' is-current' : ''}" style="left:${place.x}%;top:${topOf(place.y)}" data-stop="${stop.id}" aria-label="${label}">
    <span class="node-face">${picture}</span>${badge}${pips}${boss ? `<span class="node-crown">${icon('crown')}</span>` : ''}${ROUTE_NAMES[stop.route] && ![19, 31].includes(stop.id) ? `<small class="node-route">${ROUTE_NAMES[stop.route]}</small>` : ''}</button>`;
}

function scrollToCurrent(smooth = true) {
  const node = $('.node.is-current') || $('.node.is-done:last-of-type') || $('[data-stop="33"]');
  if (!node) return;
  const box = node.getBoundingClientRect();
  window.scrollTo({ top: window.scrollY + box.top - innerHeight * .52, behavior: smooth ? 'smooth' : 'instant' });
}

// ---------- janelas ----------

function openSheet(kind, data = {}) {
  App.sheet = { kind, ...data };
  drawSheet();
  const sheet = $('#sheet');
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

function drawSheet() {
  // A janela pode ter sido fechada enquanto a resposta do servidor não chegava.
  if (!App.sheet) return render();
  const sheet = $('#sheet');
  const build = { parada: stopSheet, foco: focusSheet, monstro: monsterSheet, premio: rewardSheet, nivel: levelSheet, ovo: eggSheet, encerrar: stopFocusSheet, testes: devSheet, conta: accountSheet, portal: portalSheet, treinado: trainedSheet, recomecar: restartSheet, fala: talkSheet, icone: profileSheet, torcer: cheerSheet, duelo: duelSheet, desfazer: unfriendSheet, campeao: championSheet }[App.sheet.kind];
  sheet.dataset.kind = App.sheet.kind;
  sheet.innerHTML = build(App.sheet);
}

function closeSheet() {
  const sheet = $('#sheet');
  if (App.sheet?.kind === 'ovo' && !App.sheet.open) return;
  App.sheet = null;
  document.body.append($('#toast'));
  sheet.close();
  sheet.innerHTML = '';
  render();
  // Prêmios em fila (ex.: subir de nível depois de vencer).
  if (App.pending.length) { const [kind, data] = App.pending.shift(); openSheet(kind, data); }
}

const closeButton = '<button class="sheet-close" type="button" data-act="close" aria-label="Fechar">×</button>';
const costHtml = energy => `<span class="cost">${BOLT}${energy}</span>`;

function foeHtml(foe, seen, boss = false) {
  if (!seen) return `<div class="foe is-unknown"><span class="unknown">?</span><b>Desconhecido</b></div>`;
  const monster = def(foe.monsterId);
  return `<div class="foe"><img src="${esc(art(foe.monsterId))}" alt=""><b>${esc(monster.name)}</b><small>${elementIcon(monster.element)} Nível ${foe.level}${boss ? ' · Chefe' : ''}</small></div>`;
}

function teamOrderHtml() {
  const team = G.activeMonsters(App.state);
  return `<ol class="order">${team.map((monster, index) => `<li><img src="${esc(art(monster.id, monster.variant))}" alt=""><div><b>${esc(def(monster.id).name)}</b><small>${elementIcon(def(monster.id).element)} Nível ${monster.level}</small></div>
    ${team.length > 1 ? `<span class="order-buttons"><button type="button" data-move="${index}" data-by="-1" ${index ? '' : 'disabled'} aria-label="${esc(def(monster.id).name)} luta antes">${icon('up')}</button><button type="button" data-move="${index}" data-by="1" ${index < team.length - 1 ? '' : 'disabled'} aria-label="${esc(def(monster.id).name)} luta depois">${icon('down')}</button></span>` : ''}</li>`).join('')}</ol>`;
}

const ITEM_ICONS = {
  vida: '<path d="M9.500 3h5M10.500 3v5.500L6 15.500A3.800 3.800 0 0 0 9.300 21h5.400a3.800 3.800 0 0 0 3.300-5.500L13.500 8.500V3"/><path class="fill" d="M8 14.500h8l1.300 2.500a2.300 2.300 0 0 1-2.200 3H8.900a2.300 2.300 0 0 1-2.200-3Z"/>',
  forca: '<path class="fill" d="M12 2.500 15 9h-1.500v8h-3V9H9Z"/><path d="M7 17h10M12 17v4.500"/>',
  escudo: '<path class="fill" d="M12 3 5 5.500v6c0 4.500 3 7.500 7 9.500 4-2 7-5 7-9.500v-6Z"/>'
};
const itemIcon = id => `<svg class="item-icon item-${id}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ITEM_ICONS[id]}</svg>`;

function shopHtml() {
  const state = App.state;
  const open = G.unlocked(state, 'shop');
  return `<section class="collection"><h1>Loja</h1><p class="muted">Itens de uso único: ajudam um monstro em uma luta e acabam, ganhando ou perdendo.</p>
    ${open ? '' : `<p class="need">${icon('lock')} A loja abre no seu nível ${N.player.unlocks.shop}.</p>`}
    <div class="shop">${N.items.map(item => `<article class="shop-item">${itemIcon(item.id)}<div><b>${esc(item.name)}</b><small>${esc(item.text)}</small><small class="muted">Você tem ${state.items?.[item.id] || 0}</small></div>
      <button class="btn gold" type="button" data-act="buy" data-item="${item.id}" ${open && state.gold >= item.price ? '' : 'disabled'} aria-label="Comprar ${esc(item.name)} por ${item.price} de ouro">${COIN}${item.price}</button></article>`).join('')}</div></section>`;
}

// Escolha do item da próxima luta: toca no item e depois em quem vai usar.
function chosenItem() {
  const use = App.use;
  return use && App.state.items?.[use.id] > 0 && App.state.team.includes(use.instanceId) ? use : null;
}
function itemPickerHtml() {
  const owned = N.items.filter(item => App.state.items?.[item.id] > 0);
  if (!owned.length) return '';
  const use = chosenItem();
  const team = G.activeMonsters(App.state);
  return `<h3>Item <small>opcional, um por luta</small></h3><div class="item-row">${owned.map(item => `<button type="button" data-act="pick-item" data-item="${item.id}" aria-pressed="${use?.id === item.id}">${itemIcon(item.id)}<span><b>${esc(item.name)}</b><small>${esc(item.text)} · ×${App.state.items[item.id]}</small></span></button>`).join('')}</div>
    ${use && team.length > 1 ? `<div class="item-row" role="group" aria-label="Quem vai usar">${team.map(monster => `<button type="button" data-act="item-user" data-id="${esc(monster.instanceId)}" aria-pressed="${use.instanceId === monster.instanceId}">${esc(def(monster.id).name)}</button>`).join('')}</div>` : ''}
    ${use ? `<p class="item-note">${esc(def(team.find(monster => monster.instanceId === use.instanceId).id).name)} vai usar ${esc(G.itemById(use.id).name)}. O item é gasto mesmo se você perder.</p>` : ''}`;
}

function payButton(label, cost, action, extra = '') {
  const enough = G.energyOf(App.state) >= cost;
  return enough
    ? `<button class="btn gold big" type="button" data-act="${action}" ${extra}>${label}${cost ? costHtml(cost) : ''}</button>`
    : `<p class="need">${cost - G.energyOf(App.state) === 1 ? 'Falta 1' : `Faltam ${cost - G.energyOf(App.state)}`} de energia para isso.</p><button class="btn gold big" type="button" data-act="go-focus">Focar para ganhar energia</button>`;
}

function stopSheet({ id }) {
  const stop = G.stopById(C.region, id);
  const state = App.state;
  const progress = G.progressOf(state, id);
  const open = G.isOpen(state, stop);
  const boss = stop.kind === 'boss';
  const head = `${closeButton}<header class="sheet-head"><small>${id ? `Parada ${id}` : 'Antes da primeira luta'}${ROUTE_NAMES[stop.route] ? ` · ${ROUTE_NAMES[stop.route]}` : ''}</small><h2>${KIND_NAMES[stop.kind]}</h2></header>`;
  if (!open) return `${head}<div class="closed">${icon('lock')}<p>Esta parada abre quando você concluir ${stop.after[0] ? `a parada ${stop.after.join(' ou a ')}` : 'o treino'}.</p></div>`;
  if (stop.kind === 'training') {
    const [monster] = G.activeMonsters(state);
    return `${head}<div class="camp drill" id="drill" data-mode="${progress.done ? 'descanso' : 'espera'}"><div class="camper">${camperArt(monster)}<img class="camper-dummy" src="./Assets/UI/boneco-treino.webp" alt=""></div></div>
      ${progress.done ? '<p class="done-note">Treino concluído.</p>' : `<div class="drill-bar" id="drillBar" hidden><i style="animation-duration:${N.training.seconds}s"></i></div><p>Treine ${esc(def(monster.id).name)} antes da primeira luta. O treino leva ao nível 2.</p>
      <button class="btn gold big" type="button" data-act="train" data-id="${id}">Treinar</button>`}`;
  }
  if (stop.kind === 'tournament') return tournamentSheet(stop, progress);
  if (stop.kind === 'story') {
    return `${head}<div class="story">${icon('book')}<p>O caminho está livre por aqui.</p><p class="muted">Um trecho da história vai chegar a esta parada em breve.</p></div>
      ${progress.done ? '' : `<button class="btn gold big" type="button" data-act="story" data-id="${id}">Continuar</button>`}`;
  }
  if (stop.kind === 'chest' || stop.kind === 'egg') {
    const chest = stop.kind === 'chest';
    const picture = chest ? './Assets/Chests/basico.webp' : `./Assets/Eggs/basico${progress.done ? '-quebrado' : ''}.webp`;
    return `${head}<img class="prize-art" src="${picture}" alt="">
      ${progress.done ? `<p class="done-note">${chest ? 'Você já abriu este baú.' : 'Você já abriu este ovo.'}</p>` : `<p>${chest ? 'Traz ouro e uma carta de efeito. Com sorte, também um monstro.' : 'Traz um monstro novo para a sua coleção.'}</p>
      ${payButton(chest ? 'Abrir baú' : 'Abrir ovo', stop.cost, stop.kind, `data-id="${id}"`)}`}`;
  }
  const fights = stop.fights;
  const track = boss ? '' : `<ol class="track">${fights.map((_, index) => `<li class="${index < progress.wins ? 'is-won' : index === progress.wins ? 'is-now' : ''}">${index < progress.wins ? icon('check') : index + 1}<span>Luta ${index + 1}</span></li>`).join('')}
    <li class="is-gem ${progress.platinum ? 'is-won' : progress.done ? 'is-now' : ''}">${GEM}<span>Platina</span></li></ol>`;
  if (!progress.done) {
    const index = progress.wins;
    const seen = progress.seen.includes(index);
    return `${head}${track}<div class="foes ${boss ? 'is-boss' : ''}">${fights[index].foes.map(foe => foeHtml(foe, seen, boss)).join('')}</div>
      <h3>Sua equipe <small>o primeiro começa lutando</small></h3>${teamOrderHtml()}${itemPickerHtml()}
      ${payButton('Lutar', stop.cost, 'fight', `data-id="${id}"`)}
      <p class="muted">Se perder, a energia desta luta é gasta. As lutas vencidas ficam salvas.</p>`;
  }
  if (boss) return `${head}<div class="foes is-boss">${foeHtml(fights[0].foes[0], true, true)}</div><p class="done-note">Chefe derrotado!</p>`;
  if (progress.platinum) return `${head}${track}<p class="done-note">Platina conquistada! Não há mais nada para vencer aqui.</p>`;
  if (!G.unlocked(state, 'platinum')) return `${head}${track}<p class="done-note">Parada concluída.</p><p class="muted">A luta de platina abre quando você chegar ao nível ${N.player.unlocks.platinum}.</p>`;
  return `${head}${track}<p>Três monstros muito fortes. É opcional: volte quando sua equipe estiver pronta. O prêmio é uma carta de efeito Prata ou Ouro.</p>
    <div class="foes">${stop.platinum.foes.map(foe => foeHtml(foe, progress.platinumSeen)).join('')}</div>
    <h3>Sua equipe</h3>${teamOrderHtml()}${itemPickerHtml()}${payButton('Lutar pela platina', stop.platinum.cost, 'platinum', `data-id="${id}"`)}`;
}

// ---------- pessoas e conversas ----------

const npcOf = id => C.npcs.find(npc => npc.id === id);
const NPC_MYSTERY = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="M50 14c14 0 23 10 23 25 0 9-4 17-10 21 14 4 24 14 26 30H11c2-16 12-26 26-30-6-4-10-12-10-21 0-15 9-25 23-25Z"/><text x="50" y="50" text-anchor="middle">?</text></svg>';
const npcFace = npc => `<span class="npc-face">${npc.face ? `<img src="./Assets/${esc(npc.face)}" alt="">` : NPC_MYSTERY}</span>`;
const pickText = list => list[Math.floor(Math.random() * list.length)];
const fillText = text => text.replaceAll('{monstro}', def(G.activeMonsters(App.state)[0].id).name).replaceAll('{foco}', formatDuration(App.state.totalMinutes));

// Conversa curta, uma fala por vez. `then` roda no fim ou ao pular.
function openTalk(lines, label, then) {
  openSheet('fala', { lines: lines.filter(line => !line.needsFocus || App.state.totalMinutes >= N.focus.minMinutes), index: 0, label, then });
}
function talkSheet({ lines, index, label }) {
  const line = lines[index];
  const npc = npcOf(line.npc);
  const last = index === lines.length - 1;
  return `<div class="talk"><figure class="talk-art">${npc.image ? `<img src="./Assets/${esc(npc.image)}" alt="">` : NPC_MYSTERY}</figure>
    <div class="talk-box" aria-live="polite"><b>${esc(npc.name)}</b><p>${esc(fillText(line.text))}</p></div>
    <div class="row"><button class="btn gold big" type="button" data-act="talk-next">${last ? esc(label) : 'Continuar'}</button>${last ? '' : '<button class="btn alt" type="button" data-act="talk-skip">Pular</button>'}</div></div>`;
}

// ---------- torneio ----------

const ROUND_SHORT = ['1ª rodada', 'Oitavas', 'Quartas', 'Semi', 'Final'];
function openStopSheet(id) {
  const stop = G.stopById(C.region, id);
  const progress = G.progressOf(App.state, id);
  if (stop.kind === 'tournament' && G.isOpen(App.state, stop) && !progress.intro && !progress.done) {
    return openTalk(C.tournament.intro, 'Entrar no torneio', async () => { if (await act('stop.intro', { stop: id })) openSheet('parada', { id }); });
  }
  openSheet('parada', { id });
}

function tournamentSheet(stop, progress) {
  const index = progress.wins;
  const track = `<ol class="track track--cup">${stop.fights.map((fight, i) => `<li class="${i < index ? 'is-won' : i === index ? 'is-now' : ''}">${i <= index ? npcFace(npcOf(fight.npc)) : '<span class="npc-face is-next">?</span>'}${i < index ? `<i class="cup-check">${icon('check')}</i>` : ''}<span>${ROUND_SHORT[i]}</span></li>`).join('')}</ol>`;
  const head = `${closeButton}<header class="sheet-head"><small>Parada ${stop.id}</small><h2>${esc(stop.name)}</h2></header>${track}`;
  if (progress.done) return `${head}<div class="champion">${icon('trophy')}<p class="done-note">Você venceu o torneio!</p></div>`;
  const fight = stop.fights[index];
  const seen = progress.seen.includes(index);
  return `${head}<p class="cup-round"><b>${esc(fight.round)}</b> contra <b>${esc(npcOf(fight.npc).name)}</b><small>${stop.participants} participantes começaram, restam ${stop.participants / 2 ** index}</small></p>
    <div class="foes">${fight.foes.map(foe => foeHtml(foe, seen)).join('')}</div>
    <h3>Sua equipe <small>o primeiro começa lutando</small></h3>${teamOrderHtml()}${itemPickerHtml()}
    ${payButton('Lutar', stop.cost, 'fight', `data-id="${stop.id}"`)}
    <p class="muted">Se perder, a energia desta luta é gasta e você pode pedir revanche. As vitórias ficam salvas.</p>`;
}

const championSheet = ({ gold, xp, cards = [] }) => `<header class="sheet-head"><small>Torneio da cidade</small><h2>Você venceu!</h2></header><div class="champion">${icon('trophy')}</div>
    <p class="big-gain">${COIN}<b>+${gold}</b><span>de ouro</span></p>${cards.map(id => cardChip(cardDef(id))).join('')}<p>E mais <b>${xp} XP</b> de jogador.</p><button class="btn gold big" type="button" data-act="close">Continuar</button>`;

const levelUpsHtml = list => (list?.length ? `<ul class="gains">${list.map(item => `<li>${esc(def(item.id).name)} subiu para o <b>nível ${item.to}</b></li>`).join('')}</ul>` : '');

function trainedSheet({ xp, levelUps }) {
  const [monster] = G.activeMonsters(App.state);
  return `<header class="sheet-head"><h2>Treino concluído!</h2></header><img class="prize-art" src="${esc(art(monster.id, monster.variant))}" alt="">
    <p class="big-gain"><b>+${xp}</b><span>XP</span></p>${levelUpsHtml(levelUps)}<button class="btn gold big" type="button" data-act="close">Ir para a primeira luta</button>`;
}

function portalSheet() {
  const last = C.region.stops[C.region.stops.length - 1];
  const reached = G.progressOf(App.state, last.id).done;
  return `${closeButton}<header class="sheet-head"><h2>Próximo mundo</h2></header><div class="closed">${icon('lock')}
    <p>${reached ? 'Você venceu o último chefe! O próximo mundo ainda está sendo construído.' : 'Existe outro mundo depois deste. O último chefe guarda a passagem.'}</p></div>`;
}

function focusSheet(data) {
  return `<header class="sheet-head"><h2>${data.demo ? 'Muito bem!' : data.complete ? 'Foco concluído!' : 'Foco encerrado'}</h2></header>
    <p class="big-gain">${BOLT}<b>+${data.energy}</b><span>de energia</span></p>
    <p>${data.demo ? '' : `${formatDuration(data.minutes)} de foco. `}Cada monstro da equipe ganhou <b>${data.xp} XP</b>.</p>${levelUpsHtml(data.levelUps)}
    ${data.streakGrew ? `<p class="streak-line">${FLAME} Sequência: <b>${data.streak} ${data.streak === 1 ? 'dia' : 'dias'}</b></p>` : ''}
    ${data.duos?.length ? `<ul class="duo-gains">${data.duos.slice(0, 4).map(duo => `<li>${avatarHtml(duo.person.profile)}<span>Em dupla com ${nameHtml(duo.person)}</span>${FLAME}<b>${daysText(duo.count)}</b></li>`).join('')}</ul>` : ''}
    ${data.demo ? '<p>Agora, um treino antes da primeira luta!</p>' : ''}
    <button class="btn gold big" type="button" data-act="to-map">Ir para o mapa</button>`;
}

function stopFocusSheet() {
  return `<header class="sheet-head"><h2>Encerrar o foco agora?</h2></header><p>Você ganha energia e XP pelos minutos que já completou.</p>
    <div class="row"><button class="btn" type="button" data-act="close">Continuar focando</button><button class="btn alt" type="button" data-act="confirm-stop">Encerrar</button></div>`;
}

const UNLOCK_TEXT = {
  effectCards: 'Cartas de efeito para equipar nos monstros', secondSlot: '2º lugar na equipe', platinum: 'Lutas de platina nas paradas concluídas',
  thirdSlot: '3º lugar na equipe', shop: 'Loja, com itens de uso único para as lutas', shopEggs: 'Baús e ovos na loja (em breve)'
};
function levelSheet({ to, unlocks }) {
  return `<header class="sheet-head"><small>Você subiu de nível</small><h2>Nível ${to}</h2></header>
    <p>Você desbloqueou:</p><ul class="unlocks">${unlocks.map(name => `<li>${UNLOCK_TEXT[name]}</li>`).join('')}</ul>
    <button class="btn gold big" type="button" data-act="close">Continuar</button>`;
}

const RARITY_CLASS = { Bronze: 'bronze', Prata: 'prata', Ouro: 'ouro' };
const BONUS_NAMES = { attack: 'ATQ', defense: 'DEF', hp: 'HP', speed: 'VEL', elementDamage: 'Dano elemental', resistance: 'Resistência' };
const bonusText = card => Object.entries(card.bonus).map(([key, value]) => `+${value}${['elementDamage', 'resistance'].includes(key) ? '%' : ''} ${BONUS_NAMES[key]}`).join(' · ');
const cardChip = (card, inner = '') => `<div class="card-chip is-${RARITY_CLASS[card.rarity]}"><img src="./Assets/${esc(card.image)}" alt=""><div><b>${esc(card.name)}</b><small>${esc(bonusText(card))}</small></div>${inner}</div>`;

function rewardSheet({ title, gold, cards = [], monster, item }) {
  return `<header class="sheet-head"><h2>${esc(title)}</h2></header>
    ${gold ? `<p class="big-gain">${COIN}<b>+${gold}</b><span>de ouro</span></p>` : ''}
    ${cards.map(id => cardChip(cardDef(id))).join('')}
    ${item ? `<div class="card-chip">${itemIcon(item)}<div><b>${esc(G.itemById(item).name)}</b><small>${esc(G.itemById(item).text)}, em uma luta</small></div></div>` : ''}
    ${monster ? `<div class="reveal-card">${monsterCard(monster, 'medium')}</div>` : ''}
    ${cards.length && !G.unlocked(App.state, 'effectCards') ? `<p class="muted">Você poderá equipar cartas no nível ${N.player.unlocks.effectCards}.</p>` : ''}
    <button class="btn gold big" type="button" data-act="close">Continuar</button>`;
}

// O ovo abre com toques, como no MonCards.
const EGG_TAPS = 4;
function eggSheet({ monster, taps = 0, open = false }) {
  if (open) {
    return `<header class="sheet-head"><small>Monstro novo</small><h2>${esc(def(monster.id).name)}</h2></header><div class="reveal-card">${monsterCard(monster, 'medium')}</div>
      <p>${App.state.team.includes(monster.instanceId) ? 'Ele já entrou na sua equipe.' : 'Ele está na aba Monstros.'}</p><button class="btn gold big" type="button" data-act="close">Continuar</button>`;
  }
  return `<header class="sheet-head"><h2>Toque para abrir!</h2></header><button class="egg-tap" type="button" data-act="tap-egg" data-taps="${taps}" aria-label="Tocar no ovo"><img src="./Assets/Eggs/basico.webp" alt=""></button>`;
}

// ---------- monstros ----------

function monsterStats(monster) {
  return MC2Engine.statsWithCards({ ...def(monster.id) }, monster.level, monster.equipment.map(cardDef));
}
function monsterCard(monster, size, options) {
  const definition = def(monster.id);
  return MonCardsMonsterCard.render({ monster, stage: null, definition, ability: C.abilities.find(item => item.monsterId === monster.id) || definition.ability, stats: monsterStats(monster), description: '' }, size, options);
}

function xpHtml(monster) {
  const need = MC2Engine.xpForNext(monster.level);
  return `<div class="xp"><span class="hud-bar"><i style="width:${100 * monster.xp / need}%"></i></span><small>${monster.level >= N.maxMonsterLevel ? 'Nível máximo' : `${monster.xp}/${need} XP`}</small></div>`;
}

function monstersHtml() {
  const state = App.state;
  const slots = G.teamSlots(state);
  const reserve = state.monsters.filter(monster => !state.team.includes(monster.instanceId));
  const empty = Array.from({ length: 3 - state.team.length }, (_, index) => {
    const slot = state.team.length + index + 1;
    return `<div class="slot-empty">${slot > slots ? `${icon('lock')}<small>Abre no nível ${slot === 2 ? N.player.unlocks.secondSlot : N.player.unlocks.thirdSlot}</small>` : '<small>Lugar livre</small>'}</div>`;
  }).join('');
  const tile = monster => `<div class="tile">${monsterCard(monster, 'small', { selectionId: monster.instanceId })}${xpHtml(monster)}</div>`;
  return `<section class="collection"><h1>Sua equipe</h1><div class="tiles is-team">${G.activeMonsters(state).map(tile).join('')}${empty}</div>
    ${reserve.length ? `<h2>Na reserva</h2><div class="tiles">${reserve.map(tile).join('')}</div>` : ''}
    <h2>Cartas de efeito</h2>${Object.keys(state.cards).length ? `<div class="chips">${Object.entries(state.cards).map(([id, count]) => cardChip(cardDef(id), count > 1 ? `<span class="count">×${count}</span>` : '')).join('')}</div><p class="muted">Toque em um monstro para equipar.</p>` : '<p class="muted">Você ainda não tem cartas livres. Elas vêm dos baús e das platinas.</p>'}</section>`;
}

function monsterSheet({ id }) {
  const state = App.state;
  const monster = state.monsters.find(item => item.instanceId === id);
  const active = state.team.includes(id);
  const slots = G.cardSlots(monster.level);
  const free = slots - monster.equipment.length;
  const nextSlot = N.cardSlotLevels.find(level => level > monster.level);
  const canUse = G.unlocked(state, 'effectCards');
  return `${closeButton}<div class="monster-layout"><div class="reveal-card">${monsterCard(monster, 'large')}${xpHtml(monster)}</div><div>
    <button class="btn ${active ? 'alt' : 'gold'}" type="button" data-act="toggle-team" data-id="${esc(id)}">${active ? 'Tirar da equipe' : 'Pôr na equipe'}</button>
    <h3>Cartas de efeito <small>${monster.equipment.length}/${slots}</small></h3>
    ${monster.equipment.map((cardId, index) => cardChip(cardDef(cardId), `<button type="button" data-act="unequip" data-id="${esc(id)}" data-index="${index}">Tirar</button>`)).join('')}
    ${!canUse ? `<p class="muted">Abrem no seu nível ${N.player.unlocks.effectCards}.</p>` : free > 0
      ? (Object.keys(state.cards).length ? `<p class="muted">Toque em uma carta para equipar:</p>${Object.keys(state.cards).map(cardId => cardChip(cardDef(cardId), `<button type="button" data-act="equip" data-id="${esc(id)}" data-card="${esc(cardId)}">Equipar</button>`)).join('')}` : '<p class="muted">Você não tem cartas livres.</p>')
      : nextSlot ? `<p class="muted">Um espaço abre no nível ${nextSlot} deste monstro.</p>` : ''}
  </div></div>`;
}

// ---------- lutas ----------

async function fight(id, platinum = false) {
  const result = await act(platinum ? 'stop.platinum' : 'stop.fight', { stop: id, item: chosenItem() });
  if (!result) return;
  App.use = null;
  const draw = result.battle.winner === null;
  const stop = G.stopById(C.region, id);
  const { won, rewards, done } = result;
  if (result.levelUp) App.pending.push(['nivel', result.levelUp]);
  if (won && platinum) App.pending.push(['premio', { title: 'Platina conquistada!', gold: rewards.gold, cards: rewards.cards }]);
  const cup = stop.kind === 'tournament' ? { ...stop.fights[result.index], lines: C.tournament.fights[result.index] } : null;
  if (cup && done) {
    App.pending.unshift(['fala', { lines: C.tournament.champion, index: 0, label: 'Receber o prêmio', then: closeSheet }], ['campeao', rewards]);
  }
  const cupLine = cup ? `<div class="npc-line">${npcFace(npcOf(cup.npc))}<p><b>${esc(npcOf(cup.npc).name)}:</b> ${esc(fillText(pickText(won ? cup.lines.win : cup.lines.lose)))}</p></div>` : '';
  const again = G.energyOf(App.state) >= (platinum ? stop.platinum.cost : stop.cost);
  const resultHtml = cup ? `${cupLine}${won && !done ? `<p>Você avançou! Próxima luta: ${esc(stop.fights[result.index + 1].round.toLowerCase())}.</p>` : ''}` : won
    ? `<ul class="bf-rewards"><li>${COIN}<span>+${rewards.gold} de ouro</span></li><li><span>+${rewards.xp} XP de jogador</span></li></ul>`
    : draw ? '<p>Ninguém venceu a tempo. A luta não conta como vitória.</p>' : '<p>Agora você já sabe quem está do outro lado. Mude a ordem da equipe ou foque mais para ela ficar mais forte.</p>';
  const actionsHtml = won
    ? (platinum || done ? '<button class="btn gold" type="button" data-act="leave">Voltar ao mapa</button>'
      : `<button class="btn gold" type="button" data-act="next" data-id="${id}">Próxima luta</button><button class="btn alt" type="button" data-act="leave">Mapa</button>`)
    : `<button class="btn gold" type="button" data-act="next" data-id="${id}">${again ? 'Preparar de novo' : 'Ver a parada'}</button><button class="btn alt" type="button" data-act="leave">Mapa</button>`;
  $('#sheet').close();
  App.sheet = null;
  openBattle({ result: result.battle, title: `${cup ? `${cup.round} · ${npcOf(cup.npc).name}` : stop.kind === 'boss' ? 'Chefe' : `Parada ${id} · ${platinum ? 'Platina' : `Luta ${result.index + 1}`}`}`, resultHtml, actionsHtml });
}

function leaveBattle(nextStop) {
  closeReplay();
  render();
  if (App.view === 'mapa' && !nextStop) scrollToCurrent();
  if (nextStop) App.pending.push(['parada', { id: nextStop }]);
  if (App.pending.length) { const [kind, data] = App.pending.shift(); openSheet(kind, data); }
}

// ---------- conta ----------

function accountSheet() {
  const me = App.social?.me || {};
  return `${closeButton}<header class="sheet-head"><h2>Conta</h2>${me.username ? `<small translate="no">${esc(me.displayName)} · @${esc(me.username)}</small>` : ''}</header>
    <div class="account-links"><a class="btn gold" href="../MonCards/index.html">Ir para o MonCards</a>
    <p class="muted">A conta e os amigos são os mesmos nos dois. O progresso de cada um é separado.</p>
    <a class="btn alt" href="../MonCards/privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a>
    ${Net.mode === 'local' ? '<button class="btn alt" type="button" data-go="testes">Testes</button>' : '<button class="btn alt" type="button" data-act="sign-out">Sair desta conta</button>'}</div>`;
}

// ---------- ferramentas de teste (só no modo local) ----------

function devSheet() {
  return `${closeButton}<header class="sheet-head"><small>Só nesta versão</small><h2>Testes</h2></header>
    <div class="dev"><h3>Ganhar</h3><button class="btn" type="button" data-dev="energy">+10 de energia</button><button class="btn" type="button" data-dev="xp">+60 XP para a equipe</button><button class="btn" type="button" data-dev="gold">+150 de ouro</button><button class="btn" type="button" data-dev="card">Uma carta de efeito</button>
    <h3>Tempo</h3><button class="btn" type="button" data-dev="day">Avançar 1 dia</button><button class="btn" type="button" data-dev="focus">Fazer 20 minutos de foco</button>
    <h3>Ir para uma parada</h3><p class="muted">Monta uma equipe parecida com a de quem chega lá focando 45 minutos por dia. Troca o seu progresso atual.</p>
    <select id="devStop" aria-label="Parada">${C.region.stops.map(stop => `<option value="${stop.id}">${stop.id ? `Parada ${stop.id} · ` : ''}${KIND_NAMES[stop.kind]}${ROUTE_NAMES[stop.route] ? ` (${ROUTE_NAMES[stop.route].toLowerCase()})` : ''}</option>`).join('')}</select><button class="btn" type="button" data-dev="jump">Ir</button>
    <h3>Recomeçar</h3><button class="btn alt" type="button" data-dev="restart">Apagar tudo e recomeçar</button></div>`;
}
const restartSheet = () => `<header class="sheet-head"><h2>Recomeçar do zero?</h2></header><p>O progresso desta versão de teste será apagado. O MonCards normal não é afetado.</p>
  <div class="row"><button class="btn" type="button" data-act="close">Cancelar</button><button class="btn alt" type="button" data-dev="restart-yes">Recomeçar</button></div>`;

async function devAction(name) {
  if (Net.mode !== 'local') return;
  const state = App.state;
  if (name === 'energy') state.energyPoints += 10 * N.energy.pointsPerEnergy;
  if (name === 'gold') state.gold += 150;
  if (name === 'xp') for (const monster of G.activeMonsters(state)) { monster.xp += 60; while (monster.xp >= MC2Engine.xpForNext(monster.level)) { monster.xp -= MC2Engine.xpForNext(monster.level); monster.level++; } }
  if (name === 'card') { const pool = C.cards.filter(card => card.compatibility === 'universal'); const card = pool[Math.floor(Math.random() * pool.length)]; state.cards[card.id] = (state.cards[card.id] || 0) + 1; toast(`Você ganhou ${card.name}.`); }
  if (name === 'day') { Net.offset += 86400000; save(); await reload(); render(); return toast('Passou um dia.'); }
  if (name === 'focus') { if (!await act('focus.start', { minutes: 20 })) return; App.state.focus.startedAt -= 20 * 60000; save(); return finishFocus(); }
  if (name === 'restart') return openSheet('recomecar');
  if (name === 'restart-yes') { App.state = G.createState(context()); App.view = 'mapa'; App.person = null; }
  if (name === 'jump') jumpTo(Number($('#devStop').value));
  save();
  if (name === 'restart-yes' || name === 'jump') { App.pending = []; closeSheet(); if (name === 'jump') scrollToCurrent(false); } else { render(); if (name !== 'day') toast('Pronto.'); }
}

const save = () => Net.put(App.state);

// Conclui as paradas anteriores usando as regras de verdade para montar monstros e cartas.
function jumpTo(id) {
  const rules = (action, payload) => { App.state = G.applyAction(App.state, action, payload, { ...context(), data: C, uuid: () => crypto.randomUUID(), randomInt: max => Math.floor(Math.random() * max) }).state; };
  const starter = App.state.starter || N.starters[0];
  App.state = G.createState(context());
  rules('starter.choose', { id: starter });
  App.state.demoDone = true;
  const target = G.stopById(C.region, id);
  for (const stop of C.region.stops) {
    if (stop.id >= id) break;
    if (stop.route === 'atalho') continue;
    App.state.energyPoints += stop.cost * N.energy.pointsPerEnergy;
    if (['chest', 'egg', 'training'].includes(stop.kind)) rules(`stop.${stop.kind}`, { stop: stop.id });
    else {
      App.state.energyPoints -= stop.cost * N.energy.pointsPerEnergy;
      const fights = G.fightsOf(stop).length;
      App.state.stops[stop.id] = { wins: fights, seen: [...Array(fights).keys()], done: true, platinum: false, platinumSeen: false };
      const reward = stop.reward || N.rewards.fight;
      const times = stop.reward ? 1 : fights;
      App.state.xp += times * reward.xp;
      App.state.gold += times * reward.gold;
    }
    for (const monster of App.state.monsters) if (App.state.team.length < G.teamSlots(App.state) && !App.state.team.includes(monster.instanceId)) App.state.team.push(monster.instanceId);
  }
  for (const monster of App.state.monsters) monster.level = Math.max(monster.level, target.level);
  App.state.energyPoints = 10 * N.energy.pointsPerEnergy;
  App.view = 'mapa';
  painted = '';
}

// ---------- eventos ----------

const handlers = {
  close: closeSheet,
  ...friendHandlers,
  'sign-out'() { Net.signOut().catch(error => toast(error.message)); },
  async demo() { if (await act('demo.start')) render(); },
  async 'start-focus'() { if (await act('focus.start', { minutes: App.minutes })) render(); },
  'stop-focus'() { openSheet('encerrar'); },
  'confirm-stop'() { App.sheet = null; $('#sheet').close(); finishFocus(); },
  'to-map'() { App.view = 'mapa'; closeSheet(); },
  'go-focus'() { App.view = 'focar'; App.pending = []; closeSheet(); },
  fight(data) {
    const id = Number(data.id);
    const stop = G.stopById(C.region, id);
    if (stop.kind !== 'tournament') return fight(id);
    const progress = G.progressOf(App.state, id);
    const lines = C.tournament.fights[progress.wins];
    const seen = progress.seen.includes(progress.wins);
    openTalk(seen ? [{ npc: stop.fights[progress.wins].npc, text: pickText(lines.again) }] : lines.before, 'Lutar!', () => fight(id));
  },
  'talk-next'() { if (!App.sheet?.lines) return; if (App.sheet.index < App.sheet.lines.length - 1) { App.sheet.index++; drawSheet(); } else App.sheet.then(); },
  'talk-skip'() { App.sheet?.then?.(); },
  platinum: data => fight(Number(data.id), true),
  next: data => leaveBattle(Number(data.id)),
  leave: () => leaveBattle(),
  async story(data) { if (await act('stop.story', { stop: data.id })) { closeSheet(); scrollToCurrent(); } },
  train(data) {
    const button = document.querySelector('#sheet [data-act="train"]');
    button.disabled = true;
    button.textContent = 'Treinando…';
    $('#drill').dataset.mode = 'treino';
    $('#drillBar').hidden = false;
    const sheet = App.sheet;
    // Fechar a janela no meio cancela o treino; nada é perdido.
    setTimeout(async () => {
      if (App.sheet !== sheet) return;
      const result = await act('stop.training', { stop: data.id });
      if (result) openSheet('treinado', result); else closeSheet();
    }, N.training.seconds * 1000);
  },
  async chest(data) { const result = await act('stop.chest', { stop: data.id }); if (result) openSheet('premio', { title: 'Baú aberto!', ...result }); },
  async egg(data) { const result = await act('stop.egg', { stop: data.id }); if (result) openSheet('ovo', { monster: result.monster }); },
  'tap-egg'() {
    if (App.sheet?.kind !== 'ovo' || App.sheet.open) return;
    const taps = (App.sheet.taps || 0) + 1;
    App.sheet.taps = taps;
    if (taps >= EGG_TAPS) { App.sheet.open = true; return drawSheet(); }
    const egg = $('.egg-tap');
    egg.dataset.taps = String(taps);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) egg.firstElementChild.animate([0, -1, 1, -.7, .7, 0].map(turn => ({ transform: `rotate(${turn * (4 + taps * 3)}deg)` })), { duration: 380 });
  },
  async buy(data) { const result = await act('shop.buy', { item: data.item }); if (result) { render(); toast(`Você comprou: ${G.itemById(result.item).name}.`); } },
  'pick-item'(data) { App.use = chosenItem()?.id === data.item ? null : { id: data.item, instanceId: chosenItem()?.instanceId || App.state.team[0] }; drawSheet(); },
  'item-user'(data) { App.use = { ...App.use, instanceId: data.id }; drawSheet(); },
  async equip(data) { if (await act('card.equip', { instanceId: data.id, cardId: data.card })) drawSheet(); },
  async unequip(data) { if (await act('card.remove', { instanceId: data.id, index: Number(data.index) })) drawSheet(); },
  async 'toggle-team'(data) {
    const team = App.state.team;
    let ids = team.filter(id => id !== data.id);
    if (!team.includes(data.id)) {
      // Equipe cheia: entra no lugar do último.
      if (ids.length >= G.teamSlots(App.state)) ids = ids.slice(0, -1);
      ids.push(data.id);
    }
    if (!ids.length) return toast('A equipe precisa de pelo menos um monstro.');
    if (await act('team.set', { ids })) drawSheet();
  }
};

document.addEventListener('click', async event => {
  if (event.target.id === 'sheet' && App.sheet?.kind !== 'ovo') { const box = event.target.getBoundingClientRect(); if (event.clientY < box.top || event.clientY > box.bottom || event.clientX < box.left || event.clientX > box.right) return closeSheet(); }
  const target = event.target.closest('button, [data-monster-select]');
  if (!target || !App.state) return;
  const data = target.dataset;
  if (target.id === 'bfClose') return leaveBattle();
  if (data.act) return handlers[data.act]?.(data);
  if (data.person) return openPerson(data.person);
  if (data.view) { App.view = data.view; App.people = []; App.person = null; painted = ''; render(); if (data.view === 'amigos') refreshSocial(); return; }
  if (data.starter) { if (await act('starter.choose', { id: data.starter })) render(); return; }
  if (data.stop) return openStopSheet(Number(data.stop));
  if (data.skip && Net.mode === 'local') { Net.offset += Number(data.skip) * 60000; App.clockOffset = Net.offset; Net.persist(); return updateFocus(); }
  if (data.go) return openSheet(data.go);
  if (data.dev) return devAction(data.dev);
  if (data.monsterSelect) return openSheet('monstro', { id: data.monsterSelect });
  if (data.move) {
    const ids = [...App.state.team];
    const from = Number(data.move);
    const to = from + Number(data.by);
    [ids[from], ids[to]] = [ids[to], ids[from]];
    if (await act('team.set', { ids }) && App.sheet) drawSheet();
  }
});
document.addEventListener('keydown', event => { if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('[data-monster-select]:not(button)')) { event.preventDefault(); event.target.click(); } });
document.addEventListener('submit', event => { event.preventDefault(); if (event.target.id === 'addFriend') addFriend(new FormData(event.target).get('username')); });
document.addEventListener('input', event => { if (event.target.id === 'focusMinutes') setFocusMinutes(event.target.value); });
let dialPointer = null;
document.addEventListener('pointerdown', event => {
  if (dialPointer !== null || event.button || !event.target.closest?.('.dial-hit')) return;
  event.preventDefault();
  dialPointer = event.pointerId;
  dragFocusDial(event, true);
});
document.addEventListener('pointermove', event => { if (event.pointerId === dialPointer) dragFocusDial(event); });
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, event => { if (event.pointerId === dialPointer) dialPointer = null; });
$('#sheet').addEventListener('cancel', event => { event.preventDefault(); if (App.sheet?.kind === 'ovo' && !App.sheet.open) return; if (App.sheet?.kind === 'foco') App.view = App.sheet.demo ? 'mapa' : App.view; closeSheet(); });
setInterval(() => { if (App.state && (App.state.focus || App.state.demoStartedAt) && !App.sheet && !App.busy) updateFocus(); }, 250);

async function boot() {
  MonCardsMonsterCard.fitCardText(document);
  const names = ['monsters', 'abilities', 'cards', 'elements', 'combat_rules', 'battle_effects', 'region-1', 'npcs', 'torneio', ...(MC2Net.isLocal() ? ['pessoas-teste'] : [])];
  const [monsters, abilities, cards, elements, rules, battleEffects, region, npcs, tournament, social] = await Promise.all(names.map(async name => {
    const response = await fetch(`../MonCards2/data/${name}.json`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Não foi possível carregar ${name}.`);
    return response.json();
  }));
  C = { monsters: monsters.monsters, abilities: abilities.abilities, cards: cards.cards, elements, rules, battleEffects, region, npcs: npcs.npcs, tournament };
  try { App.minutes = clampMinutes(localStorage.getItem('moncards2-minutos')); } catch { /* fica em 30 */ }
  Net = MC2Net.create(C, social);
  if (!Net) throw new Error('o servidor não está configurado.');
  if (!await Net.start()) return location.replace(MC2Net.LOGIN);
  try { await reload(); } catch (error) {
    if (['unauthorized', 'no_profile'].includes(error.code)) return location.replace(MC2Net.LOGIN);
    throw error;
  }
  render();
  // Ao voltar para o app, busca o que mudou em outro aparelho, sem atrapalhar uma luta ou uma janela aberta.
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || App.busy || App.sheet || Battle.stage || Date.now() - App.loadedAt < 30000) return;
    try { await reload(); } catch { return; }
    if (!App.sheet && !Battle.stage) render();
  });
  // Recarrega sozinho durante a construção (scripts/mc2-dev.mjs), mas nunca no meio de uma luta.
  if (location.port === '8010') new EventSource('/mc2-recarregar').onmessage = function reload() { if (Battle.stage || App.sheet) return setTimeout(reload, 1500); location.reload(); };
}
boot().catch(error => { console.error(error); $('#app').innerHTML = `<div class="mc2-loading" role="alert"><p>Não foi possível abrir o MonCards2: ${esc(error.message)}</p><button class="btn gold" type="button" id="retry">Tentar de novo</button> <a class="btn alt" href="../MonCards/index.html">Ir para o MonCards</a></div>`; $('#retry').onclick = () => location.reload(); });
