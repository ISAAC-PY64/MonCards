'use strict';

// MonCards online. Todo o estado do jogo vem do servidor (MonCardsBackend);
// esta página só exibe os dados e pede ações. Nenhuma regra de economia é aplicada aqui.

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ECON = MonCardsEconomy.economy;

let C = null;
let Backend = null;

const App = {
  session: null,
  profile: null,
  state: null,
  version: null,
  decks: [],
  flashcards: [],
  challenges: [],
  activity: null,
  view: 'inicio',
  authView: 'login',
  authNotice: '',
  recovery: false,
  loadingUser: null,
  busy: false,
  cardFilter: { rarity: 'Todos', category: 'Todos', element: 'Todos' },
  review: { queue: [], current: null, revealed: false, active: false },
  selectedMonster: null,
  evolutions: [],
  // Ovo que acabou de ser aberto ({ type }): mostra a animação antes da carta.
  hatching: null,
  // Lista de cartões da aba Baralhos: busca, filtro por baralho e quantos mostrar.
  cardList: { query: '', deck: '', limit: 50 },
  // Baralho ou cartão sendo editado na própria lista: { type: 'deck' | 'card', id }.
  editing: null,
  lastRefresh: 0,
  timerTick: null
};

const VIEWS = {
  inicio: 'Início', estudar: 'Estudar', baralhos: 'Baralhos', monstros: 'Monstros', cartas: 'Loja',
  batalha: 'Batalha', ranking: 'Ranking', historico: 'Histórico', conta: 'Conta'
};
// Seções antigas que mudaram de lugar (links e estados salvos continuam funcionando).
const VIEW_ALIASES = { baus: 'cartas', loja: 'cartas' };

// ---------- utilidades ----------

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { element.style.display = 'none'; }, 3400);
}

// ---------- proteção contra erros ----------
// Um problema em um item (uma carta, um monstro, um desafio) nunca pode travar a seção inteira,
// e um problema em uma seção nunca pode travar o menu e as outras seções.
function reportError(where, error) {
  console.error(`MonCards: erro ao mostrar ${where}.`, error);
}

function safeHtml(where, build, fallback = '') {
  try {
    return build();
  } catch (error) {
    reportError(where, error);
    try { return typeof fallback === 'function' ? fallback(error) : fallback; } catch { return ''; }
  }
}

let lastErrorToast = 0;
function unexpectedError(error) {
  reportError('uma ação', error);
  if (Date.now() - lastErrorToast < 5000) return;
  lastErrorToast = Date.now();
  toast('Algo deu errado aqui. O resto do site continua funcionando; tente de novo.');
}
window.addEventListener('error', event => { if (event.error) unexpectedError(event.error); });
window.addEventListener('unhandledrejection', event => unexpectedError(event.reason));

// Converte ids antigos (formerIds do catálogo) em estados salvos antes de uma renomeação.
function upgradedState(state) {
  try {
    return MonCardsGame.upgradeState(state, C);
  } catch (error) {
    reportError('os dados salvos', error);
    return state;
  }
}

// Busca no catálogo aceitando também ids antigos (formerIds).
const findById = (list, id) => list.find(item => item.id === id) ||
  list.find(item => Array.isArray(item.formerIds) && item.formerIds.includes(id));
const def = id => findById(C.monsters, id);
const cardDef = id => findById(C.cards, id);
const speciesOf = monster => monster.monsterId || monster.id;
const slotsFor = level => MonCardsEconomy.slotsForLevel(level);
const brilhosNow = () => Math.max(0, Number(App.state?.profile?.brilhos) || 0);
const myId = () => App.session?.user?.id;
const stageOf = monster => MonCardsEngine.stageForLevel(monster.level);
const monsterImage = monster => MonCardsMonsterCard.battleImageFor(def(speciesOf(monster)), stageOf(monster).id, monster.variant);

// Guarda as evoluções que aconteceram entre o estado anterior e o novo, para mostrar a animação.
function setState(next) {
  const previous = App.state;
  next = upgradedState(next);
  App.state = next;
  if (!previous || !next || previous.profile?.username !== next.profile?.username) return;
  try {
    queueEvolutions(previous, next);
  } catch (error) {
    reportError('a animação de evolução', error);
  }
}

function queueEvolutions(previous, next) {
  for (const monster of next.monsters || []) {
    const before = previous.monsters?.find(item => item.instanceId === monster.instanceId);
    if (!before) continue;
    const from = stageOf(before);
    const to = stageOf(monster);
    if (to.minLevel <= from.minLevel) continue;
    const queued = App.evolutions.find(item => item.instanceId === monster.instanceId);
    if (queued) queued.to = to.id;
    else App.evolutions.push({ instanceId: monster.instanceId, from: from.id, to: to.id });
  }
}

function playerToday() {
  return MonCardsServer.localDate(Date.now(), App.state?.timeZone);
}

// O servidor só começa um dia novo quando a data avança (ver resetDaily): depois de mudar para um
// fuso a oeste, o dia registrado pode estar "à frente" e continua valendo.
function dailyView() {
  const daily = App.state.daily;
  return daily && typeof daily.date === 'string' && daily.date >= playerToday()
    ? daily
    : { generalMinutes: 0, generalXp: 0, languageWords: [], languageXp: 0, coins: 0, rankedUsed: 0 };
}

// Idioma da conta (usado nas notificações). A escolha feita neste aparelho vale mais; sem escolha
// aqui, usa a que a pessoa fez em outro aparelho.
async function syncLanguage() {
  const account = App.state?.settings?.language;
  const { lang, explicit } = MonCardsI18n;
  if (account === lang || (!account && lang === 'pt')) return;
  if (account && !explicit) {
    MonCardsI18n.save(account);
    location.reload();
    return;
  }
  await run('settings.language', { language: lang }, { quiet: true });
}

function languageSelect(id) {
  const options = [['pt', 'Português'], ['en', 'English']].map(([value, label]) => `<option value="${value}" ${value === MonCardsI18n.lang ? 'selected' : ''}>${label}</option>`).join('');
  return `<select id="${id}" data-language aria-label="Idioma do site"><optgroup translate="no" label="🌐">${options}</optgroup></select>`;
}

const privacyPage = () => (MonCardsI18n.lang === 'en' ? 'privacidade-en.html' : 'privacidade.html');

// A sequência só continua valendo se o último estudo foi hoje ou ontem (mesma regra do servidor).
function streakView() {
  const today = playerToday();
  const streak = App.state.streak || {};
  return MonCardsGame.streakAlive(streak, { today, yesterday: MonCardsServer.previousDate(today) }) ? streak.count : 0;
}

// O fuso do aparelho mudou (viagem, mudança): avisa o servidor. Ele aceita no máximo uma troca a
// cada 3 dias; aqui só evitamos pedir à toa.
async function syncTimeZone() {
  let zone = null;
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return; }
  if (!zone || !App.state || zone === App.state.timeZone) return;
  const last = Date.parse(App.state.timeZoneChangedAt || '');
  if (Number.isFinite(last) && Date.now() - last < 3 * 86400000) return;
  const result = await run('settings.timeZone', { timeZone: zone }, { quiet: true });
  if (result?.changed) toast(`Fuso horário atualizado (${zone}): seus dias de estudo seguem o horário deste aparelho.`);
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
}

// ---------- sessão de estudo em foco ----------
// Com uma sessão de estudo geral aberta, o site vira uma tela só com a contagem regressiva e os
// monstros ativos treinando: o menu e as outras seções voltam quando a sessão termina (sozinha, ao
// zerar, ou pelo botão). O tempo vem do servidor (startedAt), então vale em qualquer aparelho.
// A duração é escolhida num seletor circular: uma volta completa são 120 minutos, de 5 em 5.
const STUDY_DIAL = { min: 10, max: 120, step: 5, initial: 30 };
const studyFocusActive = () => Boolean(App.session && App.state?.activeStudySession && !App.recovery);

function chosenStudyMinutes() {
  let saved = App.studyMinutes;
  if (!saved) try { saved = Number(localStorage.getItem('moncards-study-minutes')); } catch { saved = 0; }
  return saved ? clampStudyMinutes(saved) : STUDY_DIAL.initial;
}

function clampStudyMinutes(value) {
  const { min, max, step, initial } = STUDY_DIAL;
  const minutes = Math.round(Number(value) / step) * step;
  return Number.isFinite(minutes) ? Math.min(max, Math.max(min, minutes)) : initial;
}

// O desenho é só visual: teclado e leitor de tela usam o <input type="range"> escondido nele.
function studyDialHtml() {
  const { min, max, step } = STUDY_DIAL;
  const minutes = chosenStudyMinutes();
  const ticks = Array.from({ length: 24 }, (_, index) => `<line class="${index % 6 ? '' : 'is-major'}" x1="60" y1="${index % 6 ? 15.5 : 14.5}" x2="60" y2="18" transform="rotate(${index * 15} 60 60)"/>`).join('');
  return `<div class="study-dial" id="studyDial" style="--dial-angle:${minutes / max * 360}deg">
      <input type="range" id="studyMinutes" min="${min}" max="${max}" step="${step}" value="${minutes}" aria-label="Tempo de estudo" aria-valuetext="${formatDuration(minutes)}">
      <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
        <g class="dial-ticks">${ticks}</g>
        <circle class="dial-track" cx="60" cy="60" r="52"/>
        <circle class="dial-fill" id="studyDialFill" cx="60" cy="60" r="52" pathLength="100" transform="rotate(-90 60 60)" style="stroke-dashoffset:${100 - minutes / max * 100}"/>
      </svg>
      <div class="dial-hit" aria-hidden="true"><span class="dial-arm"><span class="dial-knob"></span></span></div>
      <div class="dial-center" aria-hidden="true"><b id="studyDialValue">${minutes}</b><small>minutos</small></div>
    </div>`;
}

function setStudyMinutes(value) {
  const minutes = clampStudyMinutes(value);
  if (minutes === chosenStudyMinutes()) return;
  App.studyMinutes = minutes;
  try { localStorage.setItem('moncards-study-minutes', String(minutes)); } catch { /* navegação privada */ }
  const dial = $('#studyDial');
  if (!dial) return;
  const turn = minutes / STUDY_DIAL.max;
  dial.style.setProperty('--dial-angle', `${turn * 360}deg`);
  $('#studyDialFill').style.strokeDashoffset = 100 - turn * 100;
  $('#studyDialValue').textContent = minutes;
  const input = $('#studyMinutes');
  input.value = minutes;
  input.setAttribute('aria-valuetext', formatDuration(minutes));
}

// Minutos na posição do dedo (0 no alto, sentido horário).
function dragStudyDial(event, start = false) {
  const box = $('#studyDial')?.getBoundingClientRect();
  if (!box) return;
  const { min, max } = STUDY_DIAL;
  const angle = Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY);
  const position = (angle / (2 * Math.PI) + 1) % 1 * max;
  const current = chosenStudyMinutes();
  // Ao passar do alto arrastando, para no limite em vez de pular de 120 para 10 (ou o contrário).
  const crossed = Math.abs(position - current) > max / 2 && (!start || position < min / 2);
  setStudyMinutes(crossed ? (current > max / 2 ? max : min) : position);
}

// Segundos estudados e duração escolhida (total 0 = sessão antiga, sem contagem regressiva).
function studyClock(session = App.state?.activeStudySession) {
  const startedAt = Date.parse(session?.startedAt || '');
  const elapsed = Number.isFinite(startedAt) ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0;
  const target = Number(session?.targetMinutes);
  const total = Number.isSafeInteger(target) && target > 0 ? target * 60 : 0;
  return { elapsed, total, remaining: total ? Math.max(0, total - elapsed) : 0 };
}

function formatClock(seconds) {
  const pad = number => String(number).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${pad(minutes)}:${pad(seconds % 60)}`;
}

// O anel começa cheio e esvazia até o fim da sessão (pathLength 100).
const ringOffset = clock => (clock.total ? 100 * Math.min(1, clock.elapsed / clock.total) : 0).toFixed(2);

function focusHint(clock) {
  const study = ECON.study;
  const today = playerToday();
  const before = App.state.daily?.date === today ? Number(App.state.daily.generalMinutes) || 0 : 0;
  if (before >= study.dailyLimitMinutes) return `Você já fez os ${study.dailyLimitMinutes} minutos pontuáveis de hoje. Bom estudo mesmo assim!`;
  if (App.state.streak?.lastDate >= today) return 'A sequência de hoje já está garantida. Continue no seu ritmo.';
  const missing = study.streakMinutes - before - Math.floor(clock.elapsed / 60);
  return missing > 0 ? `Faltam ${missing} min para garantir a sequência de hoje.` : 'Ao terminar, a sequência de hoje fica garantida.';
}

// Boneco de treino de madeira (desenho próprio; só ele balança, a arte do monstro nunca é deformada).
const TRAINING_DUMMY = `<svg viewBox="0 0 60 100" aria-hidden="true" focusable="false">
  <ellipse cx="30" cy="96" rx="19" ry="3.5" fill="#3b2a1a22"/>
  <rect x="17" y="89" width="26" height="7" rx="2.5" fill="#6e4526"/>
  <rect x="26.5" y="40" width="7" height="52" rx="2" fill="#8a5a33"/>
  <rect x="5" y="45" width="50" height="7" rx="3.5" fill="#9c6a3e"/>
  <rect x="16" y="33" width="28" height="36" rx="10" fill="#b07a47"/>
  <rect x="16" y="42" width="28" height="3.5" fill="#dcc48d"/>
  <rect x="16" y="57" width="28" height="3.5" fill="#dcc48d"/>
  <circle cx="30" cy="21" r="12" fill="#bb8851"/>
  <path d="M22 17 h16" stroke="#8a5a33" stroke-width="2" stroke-linecap="round"/>
</svg>`;

function trainingHtml() {
  const active = App.state.monsters.filter(monster => monster.active);
  if (!active.length) return '<p class="training-empty">Ative monstros na aba Monstros: na próxima sessão, eles treinam aqui enquanto você estuda.</p>';
  const names = active.map(monster => def(speciesOf(monster))?.name).filter(Boolean);
  const label = `${names.join(', ')} ${names.length > 1 ? 'treinam' : 'treina'} com bonecos de madeira enquanto você estuda`;
  return `<div class="training" role="img" aria-label="${esc(label)}">${active.map((monster, index) => safeHtml('um monstro treinando', () =>
    `<div class="trainer" style="--train-delay:${(-1.4 * index).toFixed(1)}s">
      <img class="trainer-art" src="${esc(monsterImage(monster))}" alt="" draggable="false" decoding="async">
      <span class="trainer-dummy">${TRAINING_DUMMY}</span></div>`, '')).join('')}</div>`;
}

function studyFocusHtml() {
  const clock = studyClock();
  const timed = clock.total > 0;
  return `<section class="study-focus" aria-labelledby="focusTitle">
    <h1 class="focus-kicker" id="focusTitle">Sessão de estudo</h1>
    <div class="focus-ring${timed ? '' : ' is-open'}">
      <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
        <circle class="focus-ring-track" cx="60" cy="60" r="54"/>
        <circle class="focus-ring-fill" id="focusRing" cx="60" cy="60" r="54" pathLength="100" style="stroke-dashoffset:${ringOffset(clock)}"/>
      </svg>
      <div class="focus-ring-text"><b id="focusTime" role="timer">${formatClock(timed ? clock.remaining : clock.elapsed)}</b>
        <small>${timed ? `restantes de ${formatDuration(clock.total / 60)}` : 'estudados'}</small></div>
    </div>
    <p class="focus-hint" id="focusHint">${esc(focusHint(clock))}</p>
    ${safeHtml('o treino dos monstros', trainingHtml, '')}
    <button class="btn alt focus-stop" id="timerStop" type="button">Encerrar sessão</button>
    <p class="focus-note">As outras seções voltam quando a sessão terminar. Você pode fechar o site: o tempo continua contando.</p>
  </section>`;
}

// Se a tela da sessão falhar, o jogador ainda consegue encerrar e voltar ao resto do site.
function studyFocusErrorHtml() {
  return `<section class="panel notice section-error" role="alert"><h1>Sessão de estudo em andamento</h1>
    <p>Não foi possível mostrar o cronômetro agora. O tempo continua contando no servidor.</p>
    <button class="btn" id="timerStop" type="button">Encerrar sessão</button></section>`;
}

// Redesenhar reinicia as animações: a tela só é refeita quando a sessão ou a equipe mudam.
function paintStudyFocus(app) {
  const session = App.state.activeStudySession;
  const team = App.state.monsters.filter(monster => monster.active).map(monster => `${monster.id}:${stageOf(monster).id}:${monster.variant || ''}`).join(',');
  const key = `${session.id}|${session.targetMinutes || ''}|${team}`;
  if (paintedScreen === 'study-focus' && app.dataset.focusKey === key) { updateStudyFocus(); return; }
  paint(app, safeHtml('a sessão de estudo', studyFocusHtml, studyFocusErrorHtml), 'study-focus');
  app.dataset.focusKey = key;
}

function updateStudyFocus() {
  const session = App.state?.activeStudySession;
  if (!session) return;
  const clock = studyClock(session);
  const time = $('#focusTime');
  if (time) time.textContent = formatClock(clock.total ? clock.remaining : clock.elapsed);
  const ring = $('#focusRing');
  if (ring) ring.style.strokeDashoffset = ringOffset(clock);
  const hint = $('#focusHint');
  const text = focusHint(clock);
  if (hint && hint.textContent !== text) hint.textContent = text;
  // Chegou a zero: a sessão termina sozinha (o servidor pontua no máximo a duração escolhida).
  if (clock.total && !clock.remaining && Date.now() >= (App.studyRetryAt || 0)) finishStudy({ auto: true });
}

async function finishStudy({ auto = false } = {}) {
  const session = App.state?.activeStudySession;
  if (!session || App.finishingStudy || App.busy) return;
  const clock = studyClock(session);
  let payload = {};
  if (!clock.total) {
    // Sessão antiga, sem duração: se passou do limite do dia, pergunta o tempo real (só pode diminuir).
    const elapsed = Math.floor(clock.elapsed / 60);
    if (elapsed > ECON.study.dailyLimitMinutes) {
      const answer = prompt(`O cronômetro ficou ligado por ${formatDuration(elapsed)}. Quantos minutos você estudou de verdade?`, String(elapsed));
      if (answer === null) return;
      const minutes = Number(String(answer).trim().replace(',', '.'));
      if (!Number.isFinite(minutes) || minutes < 0) { toast('Informe o tempo em minutos, por exemplo 90.'); return; }
      if (Math.floor(minutes) < elapsed) payload = { minutes: Math.floor(minutes) };
    }
  } else if (!auto && clock.remaining > 0) {
    const ok = confirm(`Encerrar a sessão agora? Ainda faltam ${formatClock(clock.remaining)}.\n\nVocê recebe pelo tempo que já estudou: os prêmios saem a cada ${ECON.study.blockMinutes} minutos completos no dia.`);
    if (!ok) return;
  }
  App.finishingStudy = true;
  try {
    const result = await run('study.finish', payload);
    if (result) {
      App.studyRetryAt = 0;
      App.studySummary = { ...result.reward, milestone: result.milestone, complete: Boolean(clock.total) && (auto || !clock.remaining) };
      App.view = 'estudar';
      render();
      window.scrollTo({ top: 0 });
    } else {
      // Sem rede ou sessão já encerrada em outro aparelho: tenta de novo daqui a pouco, sem insistir.
      App.studyRetryAt = Date.now() + 15000;
      refreshPlayer({ force: true });
    }
  } finally {
    App.finishingStudy = false;
  }
}

function studySummaryHtml() {
  const summary = App.studySummary;
  if (!summary) return '';
  const study = ECON.study;
  const gains = [summary.xp ? `+${summary.xp} XP` : '', summary.coins ? `+${summary.coins} moedas` : '', summary.brilhos ? `+${summary.brilhos} ✨` : ''].filter(Boolean).join(' · ');
  const trained = summary.xp && App.state.monsters.some(monster => monster.active);
  let note = '';
  if (!summary.blocks) {
    note = summary.elapsedMinutes && !summary.creditedMinutes
      ? `O limite de ${study.dailyLimitMinutes} minutos pontuáveis de hoje já tinha sido alcançado.`
      : `Os minutos de hoje se somam: o prêmio sai a cada ${study.blockMinutes} minutos completos.`;
  }
  return `<section class="panel study-summary" role="status">
    <h2>${summary.complete ? 'Sessão concluída!' : 'Sessão encerrada'}</h2>
    <p><b>${formatDuration(summary.elapsedMinutes)} de estudo</b>${gains ? ` · ${gains}` : ''}</p>
    ${trained ? '<p class="muted">Seus monstros ativos treinaram junto e ganharam XP.</p>' : ''}
    ${note ? `<p class="muted">${note}</p>` : ''}
    ${summary.milestone ? `<p><b>Marco de ${summary.milestone.days} dias de sequência alcançado!</b></p>` : ''}
    <button class="btn alt" type="button" data-dismiss-summary>OK</button></section>`;
}

// Mantém a tela acesa durante a sessão (quando o navegador permite).
const StudyWakeLock = {
  lock: null,
  pending: false,
  async sync() {
    const want = studyFocusActive() && document.visibilityState === 'visible';
    if (this.pending || !('wakeLock' in navigator) || want === Boolean(this.lock)) return;
    this.pending = true;
    try {
      if (want) {
        this.lock = await navigator.wakeLock.request('screen');
        this.lock.addEventListener?.('release', () => { this.lock = null; });
      } else {
        const lock = this.lock;
        this.lock = null;
        await lock.release();
      }
    } catch {
      this.lock = null;
    } finally {
      this.pending = false;
    }
  }
};

// Por que a equipe ativa não pode batalhar agora (null quando pode). O servidor confere de novo.
function teamProblem(state = App.state) {
  const active = (state?.monsters || []).filter(monster => monster.active);
  if (active.length !== ECON.maxActiveMonsters) return `Ative exatamente três monstros na aba Monstros para desafiar ou aceitar desafios.`;
  if (new Set(active.map(speciesOf)).size !== active.length) return 'Sua equipe ativa tem dois monstros da mesma espécie. Desative um deles na aba Monstros e ative um de outra espécie.';
  return null;
}

function monsterStats(monster) {
  const definition = def(speciesOf(monster));
  const cards = (monster.equipment || []).map(cardDef).filter(Boolean);
  return MonCardsEngine.statsWithCards({ ...definition, individualModifiers: monster.individualModifiers }, monster.level, cards);
}

// Carta no lugar de uma que não pôde ser desenhada (ex.: espécie fora do catálogo).
function unavailableCardHtml(monster, size = 'medium') {
  const sizeClass = ['mini', 'small', 'medium', 'large'].includes(size) ? size : 'medium';
  return `<article class="monster-card-design monster-card-design--${sizeClass} monster-card-unavailable" role="note">
    <span aria-hidden="true">❔</span><b>Carta indisponível</b><small>${esc(speciesOf(monster || {}) || 'Monstro')}</small></article>`;
}

function monsterCardHtml(monster, size = 'medium', options = {}) {
  return safeHtml(`a carta de ${speciesOf(monster || {})}`, () => {
    const definition = def(speciesOf(monster));
    if (!definition) throw new Error(`Espécie fora do catálogo: ${speciesOf(monster)}`);
    const ability = C.abilities.find(item => item.monsterId === definition.id) || definition.ability;
    return MonCardsMonsterCard.render({
      monster,
      stage: stageOf(monster),
      definition,
      ability,
      stats: monsterStats(monster),
      description: `${definition.name} é uma espécie do elemento ${definition.element}, com função ${String(definition.role || '').toLowerCase()}.`
    }, size, options);
  }, () => unavailableCardHtml(monster, size));
}

function bonusText(card) {
  const labels = { attack: 'ATQ', defense: 'DEF', hp: 'HP', speed: 'VEL', elementDamage: 'Dano elemental', resistance: 'Resistência' };
  return Object.entries(card.bonus || {}).map(([key, value]) => `+${value} ${labels[key] || key}`).join(' · ');
}

// Carta de efeito (coleção e equipamento). Moldura pela raridade, cor pela categoria ou pelo elemento.
const EFFECT_THEMES = {
  Ataque: 'attack', Defesa: 'defense', HP: 'hp', Velocidade: 'speed', 'Dano elemental': 'elemental', 'Resistência': 'resistance',
  Fogo: 'fire', 'Água': 'water', Natureza: 'nature', 'Elétrico': 'electric', Terra: 'earth', Gelo: 'ice', Normal: 'normal'
};
const EFFECT_GEMS = { Bronze: 1, Prata: 2, Ouro: 3 };

function effectCardHtml(card, { count = 0, action = '' } = {}) {
  const universal = card.compatibility === 'universal';
  const theme = EFFECT_THEMES[universal ? card.category : card.compatibility] || 'elemental';
  // O nome do catálogo termina com a raridade, que já aparece na faixa.
  const title = card.name.replace(new RegExp(`\\s+${card.rarity}$`), '');
  return `<article class="effect-card effect-card--${theme} effect-card--${esc(card.rarity.toLowerCase())}">
    <div class="effect-card-face">
      <div class="effect-card-head"><h3>${esc(title)}</h3><span class="effect-card-gems" aria-hidden="true">${'<i></i>'.repeat(EFFECT_GEMS[card.rarity] || 1)}</span></div>
      <div class="effect-card-art"><img src="./Assets/${esc(card.image)}" alt="" width="800" height="640" loading="lazy" decoding="async">${count > 1 ? `<b class="effect-card-count" aria-label="${count} cópias">×${count}</b>` : ''}</div>
      <span class="effect-card-rarity">${esc(card.rarity)}</span>
      <div class="effect-card-bonus">${esc(bonusText(card))}</div>
      <p>${universal ? 'Serve em qualquer monstro' : `Só para monstros de ${esc(card.compatibility)}`}</p>
    </div>
    ${action}</article>`;
}

// ---------- ações no servidor ----------

async function run(action, payload = {}, { quiet = false } = {}) {
  if (App.busy) return null;
  App.busy = true;
  document.body.classList.add('busy');
  try {
    const response = await Backend.act(action, payload);
    if (response.state) {
      setState(response.state);
      App.version = response.version;
    }
    return response.result;
  } catch (error) {
    if (error.code === 'unauthorized') {
      toast(error.message);
      await Backend.auth.signOut();
      return null;
    }
    if (error.code === 'no_profile') {
      App.profile = null;
      App.state = null;
      render();
      return null;
    }
    if (!quiet) toast(error.message);
    if (error.code === 'conflict') await refreshPlayer({ force: true });
    return null;
  } finally {
    App.busy = false;
    document.body.classList.remove('busy');
    render();
  }
}

async function refreshPlayer({ force = false } = {}) {
  if (!App.session || (!force && Date.now() - App.lastRefresh < 20000)) return;
  App.lastRefresh = Date.now();
  try {
    const player = await Backend.loadPlayer();
    if (!player) return;
    App.profile = player.profile;
    setState(player.state);
    App.version = player.version;
    App.challenges = await Backend.challenges.list();
    // Não interrompe um replay de batalha em andamento.
    if (!(App.view === 'batalha' && typeof Battle !== 'undefined' && Battle.replay)) render();
  } catch (error) {
    console.warn('MonCards: não foi possível atualizar os dados.', error);
  }
}

// Quem já tinha a sequência viva acima de um marco com ovo antes de o ovo existir recebe agora.
// O servidor decide (rewards.sync); aqui só evitamos chamá-lo sem necessidade.
async function claimStreakEggs() {
  const state = App.state;
  if (!state?.streak) return;
  const ctx = MonCardsServer.makeContext({ now: Date.now() }, state.timeZone);
  if (!MonCardsGame.pendingStreakEggs(state, ctx).length) return;
  const result = await run('rewards.sync', {});
  if (result?.eggs?.length) toast(`Você recebeu: ${result.eggs.map(type => C.discovery.eggs[type]?.name || 'ovo').join(', ')}!`);
}

async function enterGame(session) {
  if (App.loadingUser === session.user.id) return;
  App.loadingUser = session.user.id;
  App.session = session;
  renderMessage('Carregando seu perfil…');
  try {
    const player = await Backend.loadPlayer();
    if (player) {
      App.profile = player.profile;
      App.state = upgradedState(player.state);
      App.version = player.version;
      const [decks, flashcards, challenges] = await Promise.all([
        Backend.decks.list(), Backend.flashcards.list(), Backend.challenges.list()
      ]);
      App.decks = decks;
      App.flashcards = flashcards;
      App.challenges = challenges;
      App.lastRefresh = Date.now();
      Notices.reset(challenges);
      Ranking.data = {};
      if (App.view === 'ranking') rankingOpened();
      await syncTimeZone();
      await syncLanguage();
      await claimStreakEggs();
      await PushNotices.sync();
    } else {
      App.profile = null;
      App.state = null;
    }
    render();
    startTimerTick();
    Notices.start();
  } catch (error) {
    App.loadingUser = null;
    renderMessage(`Não foi possível carregar seu perfil: ${error.message}`, true);
  }
}

function leaveGame() {
  if (typeof Battle !== 'undefined' && Battle.replay) closeReplay();
  Object.assign(App, {
    session: null, profile: null, state: null, version: null, decks: [], flashcards: [], challenges: [],
    activity: null, view: 'inicio', authView: 'login', loadingUser: null, selectedMonster: null, evolutions: [],
    review: { queue: [], current: null, revealed: false, active: false },
    cardList: { query: '', deck: '', limit: 50 }, editing: null
  });
  clearInterval(App.timerTick);
  Notices.stop();
  render();
}

// ---------- telas de acesso ----------

function authScreen() {
  const resend = App.pendingEmail ? `<br><button class="link" type="button" data-resend-confirmation>Reenviar e-mail de confirmação</button>` : '';
  const notice = App.authNotice ? `<p class="panel notice" role="status">${esc(App.authNotice)}${resend}</p>` : '';
  const local = Backend.mode === 'local' ? '<p class="muted">Modo local de desenvolvimento: as contas ficam só neste navegador.</p>' : '';
  const views = {
    login: `<h1>Entrar</h1>${local}
      <form id="loginForm" class="auth-form">
        <label for="loginEmail">E-mail</label><input id="loginEmail" name="email" type="email" autocomplete="email" required>
        <label for="loginPassword">Senha</label><input id="loginPassword" name="password" type="password" autocomplete="current-password" required>
        <button class="btn">Entrar</button>
      </form>
      <div class="row auth-links"><button class="link" type="button" data-auth-view="signup">Criar conta</button><button class="link" type="button" data-auth-view="forgot">Esqueci minha senha</button></div>`,
    signup: `<h1>Criar conta</h1>${local}
      <form id="signupForm" class="auth-form">
        <label for="signupEmail">E-mail</label><input id="signupEmail" name="email" type="email" autocomplete="email" required>
        <label for="signupPassword">Senha (mínimo 8 caracteres)</label><input id="signupPassword" name="password" type="password" minlength="8" autocomplete="new-password" required>
        <label for="signupPassword2">Repita a senha</label><input id="signupPassword2" name="password2" type="password" minlength="8" autocomplete="new-password" required>
        <label class="check"><input type="checkbox" name="privacy" required> Li e aceito a <a href="${privacyPage()}" target="_blank" rel="noopener">Política de Privacidade</a>.</label>
        <label class="check"><input type="checkbox" name="age" required> Tenho 14 anos ou mais, ou meu responsável autorizou a criação da conta.</label>
        <button class="btn">Criar conta</button>
      </form>
      <div class="row auth-links"><button class="link" type="button" data-auth-view="login">Já tenho conta</button></div>`,
    forgot: `<h1>Recuperar senha</h1><p>Enviaremos um link para você criar uma nova senha.</p>
      <form id="forgotForm" class="auth-form">
        <label for="forgotEmail">E-mail</label><input id="forgotEmail" name="email" type="email" autocomplete="email" required>
        <button class="btn">Enviar link</button>
      </form>
      <div class="row auth-links"><button class="link" type="button" data-auth-view="login">Voltar</button></div>`
  };
  return `<section class="auth-card panel">${notice}${views[App.authView] || views.login}<div class="auth-language">${languageSelect('authLanguage')}</div></section>`;
}

function recoveryScreen() {
  return `<section class="auth-card panel"><h1>Nova senha</h1>
    <form id="newPasswordForm" class="auth-form">
      <label for="newPassword">Nova senha (mínimo 8 caracteres)</label><input id="newPassword" name="password" type="password" minlength="8" autocomplete="new-password" required>
      <button class="btn">Salvar nova senha</button>
    </form></section>`;
}

function onboardingScreen() {
  const suggestion = (App.session.user.email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
  return `<section class="auth-card panel"><h1>Crie seu perfil de treinador</h1>
    <p>O nome de usuário identifica você nas batalhas e não pode ser alterado depois.</p>
    <form id="onboardingForm" class="auth-form">
      <label for="username">Nome de usuário</label>
      <input id="username" name="username" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" title="De 3 a 20 letras sem acento, números ou _" value="${esc(suggestion)}" autocapitalize="none" autocomplete="username" spellcheck="false">
      <small>Letras sem acento, números e _ (de 3 a 20). Maiúsculas viram minúsculas.</small>
      <label for="displayName">Nome de exibição</label>
      <input id="displayName" name="displayName" required maxlength="30" value="${esc(suggestion)}">
      <button class="btn">Começar a jogar</button>
    </form>
    <button class="link" type="button" data-sign-out>Sair</button><div class="auth-language">${languageSelect('authLanguage')}</div></section>`;
}

// ---------- telas do jogo ----------

// ---------- missões e sequência (Início) ----------

const PERIOD_TITLES = { daily: ['Missão diária', 'Missões diárias'], weekly: ['Missão semanal', 'Missões semanais'], monthly: ['Missão mensal', 'Missões mensais'] };
const shortDate = date => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function missionContext() {
  const today = playerToday();
  return {
    today,
    yesterday: MonCardsServer.previousDate(today),
    userId: myId(),
    challenges: App.challenges,
    dateOf: iso => MonCardsServer.localDate(Date.parse(iso), App.state?.timeZone)
  };
}

function missionProgressText(mission, progress) {
  const { value, target } = progress;
  switch (mission.metric) {
    case 'studyMinutes': return `${formatDuration(value)} de ${formatDuration(target)}`;
    case 'studyDays': return `${value} de ${plural(target, 'dia', 'dias')}`;
    case 'reviews': return `${value} de ${plural(target, 'flashcard', 'flashcards')}`;
    case 'languageWords': return `${value} de ${plural(target, 'palavra', 'palavras')}`;
    case 'battles': return `${value} de ${plural(target, 'batalha', 'batalhas')}`;
    case 'streak': return `${value} de ${plural(target, 'dia', 'dias')} de sequência`;
    default: return `${value}/${target}`;
  }
}

function missionHtml(mission, ctx) {
  const progress = MonCardsMissions.progress(mission, App.state, ctx);
  const percent = Math.round(progress.value / progress.target * 100);
  const until = mission.period === 'daily' ? '' : ` · até ${shortDate(mission.end)}`;
  return `<li class="mission${progress.done ? ' is-done' : ''}">
    <span class="mission-check" aria-hidden="true">${progress.done ? '✓' : ''}</span>
    <div class="mission-body"><b>${esc(mission.title)}</b>
      <div class="bar" role="progressbar" aria-label="${esc(mission.title)}" aria-valuemin="0" aria-valuemax="${progress.target}" aria-valuenow="${progress.value}" aria-valuetext="${progress.done ? 'Concluída' : esc(missionProgressText(mission, progress))}"><i style="width:${percent}%"></i></div>
      <small>${progress.done ? 'Concluída!' : esc(missionProgressText(mission, progress))} · ${ECON.brilhos.missions[mission.period]} ✨${until}</small></div></li>`;
}

// Só aparecem os grupos que têm missão valendo (sem "Missões semanais" vazio).
function missionsHtml() {
  const ctx = missionContext();
  const groups = MonCardsMissions.activeMissions(C.missions, ctx.today);
  const periods = Object.keys(groups);
  const ready = MonCardsMissions.claimable(C.missions, App.state, ctx, ECON.brilhos).reduce((sum, item) => sum + item.brilhos, 0);
  if (!periods.length && !ready) return '';
  return `<section class="missions" aria-labelledby="missionsTitle"><h2 id="missionsTitle">Missões</h2>
    ${ready ? `<button class="btn gold mission-claim" type="button" id="claimMissions">Receber ${ready} ✨ Brilhos</button>` : ''}
    ${periods.map(period => safeHtml(`as missões (${period})`, () => {
      const list = groups[period];
      const title = PERIOD_TITLES[period][list.length === 1 ? 0 : 1];
      return `<div class="mission-group"><h3>${title}</h3><ul class="mission-list">${list.map(mission => missionHtml(mission, ctx)).join('')}</ul></div>`;
    }, '')).join('')}</section>`;
}

// Sequência: dias seguidos e os próximos marcos (o próximo primeiro). O marco com ovo que o
// jogador ainda não ganhou aparece como "Recompensa misteriosa".
function streakHtml() {
  const today = playerToday();
  const timeline = MonCardsMissions.streakTimeline(App.state, ECON, { today, yesterday: MonCardsServer.previousDate(today), count: 5 });
  const minutes = ECON.study.streakMinutes;
  const status = timeline.studiedToday
    ? '✓ Hoje já conta para a sequência.'
    : `Estude ${minutes} minutos hoje (cronômetro de estudo geral) para ${timeline.current ? 'manter' : 'começar'} a sequência.`;
  return `<section class="streak-box" aria-labelledby="streakTitle"><h2 id="streakTitle">Sequência</h2>
    <div class="streak-count"><span aria-hidden="true">🔥</span><b>${timeline.current}</b> ${timeline.current === 1 ? 'dia seguido' : 'dias seguidos'}</div>
    <p class="streak-status${timeline.studiedToday ? ' is-done' : ''}">${status}</p>
    <h3>Próximas recompensas</h3>
    <ol class="streak-timeline">${timeline.upcoming.map((milestone, index) => `<li class="${index === 0 ? 'is-next' : ''}${milestone.mystery ? ' is-mystery' : ''}">
      <span class="streak-dot" aria-hidden="true">${milestone.mystery ? '🎁' : ''}</span>
      <div><b>${milestone.days} dias</b> · ${esc(milestone.label)}${index === 0 ? `<br><small>${milestone.remaining === 1 ? 'falta 1 dia' : `faltam ${milestone.remaining} dias`}</small>` : ''}</div></li>`).join('')}</ol></section>`;
}

function homeView() {
  const daily = dailyView();
  const active = App.state.monsters.filter(monster => monster.active);
  const incoming = App.challenges.filter(c => c.status === 'pending' && c.opponent_id === myId()).length;
  const study = ECON.study;
  const side = safeHtml('as missões', missionsHtml, '') + safeHtml('a sequência', streakHtml, '');
  return `${incoming ? `<div class="panel notice"><b>Você tem ${incoming} desafio(s) de batalha aguardando.</b> <button class="btn" data-view="batalha">Ver desafios</button></div>` : ''}
  <div class="home-layout">
    <div class="home-main">
    <section class="hero"><h1>Aprenda. Evolua. Colecione.</h1><p>Estude para ganhar moedas e experiência e fortalecer sua equipe.</p>
      <div class="row"><button class="btn" data-view="estudar">Começar a estudar</button><button class="btn alt" data-view="monstros">Ver monstros</button></div></section>
    <div class="grid">
      <div class="panel"><small>XP de hoje</small><div class="metric">${daily.generalXp + daily.languageXp}</div><small>limite diário: ${study.dailyLimitMinutes / study.blockMinutes * study.xpPerBlock + ECON.language.dailyWords * ECON.language.xpPerWord} XP</small></div>
      <div class="panel"><small>Tempo geral hoje</small><div class="metric">${daily.generalMinutes} min</div><small>limite diário: ${study.dailyLimitMinutes} min</small></div>
      <div class="panel"><small>Palavras pontuadas</small><div class="metric">${daily.languageWords.length}/${ECON.language.dailyWords}</div><small>${ECON.language.coinsPerWord} moedas por palavra</small></div>
    </div>
    <h2>Equipe ativa</h2>
    <div class="monster-active-team-grid">${active.map(monster => monsterCardHtml(monster, 'small', { selectionId: monster.instanceId })).join('') || '<p class="panel">Ative monstros na aba Monstros.</p>'}</div>
    <div class="panel"><h2>Resumo</h2><div class="row">
      <div><b>${App.decks.length}</b><small> baralhos</small></div>
      <div><b>${App.flashcards.length}</b><small> cartões</small></div>
      <div><b>${App.state.collection.length}</b><small> cartas</small></div>
      <div><b>${App.state.profile.medals}</b><small> medalhas</small></div>
    </div></div>
    </div>
    ${side ? `<aside class="home-side panel" aria-label="Missões e sequência">${side}</aside>` : ''}
  </div>`;
}

function reviewPanel() {
  const review = App.review;
  let content;
  if (!review.active) content = '<p class="muted">Escolha um baralho e inicie a revisão.</p>';
  else if (!review.current) content = '<p>Sessão concluída. Nenhum cartão pendente.</p>';
  else {
    content = `<button class="flash" type="button" id="flashCard" aria-live="polite" translate="no">${esc(review.revealed ? review.current.back : review.current.front)}</button>
      <p class="muted">${review.revealed ? 'Como foi? "Novamente" mostra o cartão de novo no fim desta revisão.' : 'Toque no cartão para ver a resposta.'} Restam ${review.queue.length} cartão(ões).</p>
      <div class="tabs ${review.revealed ? '' : 'hidden'}">
        <button class="btn warn" data-rate="again">Novamente</button><button class="btn alt" data-rate="hard">Difícil</button>
        <button class="btn" data-rate="good">Bom</button><button class="btn" data-rate="easy">Fácil</button>
      </div>`;
  }
  return `<div class="panel"><h2>Flashcards</h2>
    <label for="reviewDeck">Baralho</label>
    <select id="reviewDeck"><option value="">Todos os baralhos</option>${deckOptions()}</select>
    <button class="btn" id="startReview">Iniciar revisão</button>
    <div class="review-area">${content}</div></div>`;
}

function studyView() {
  const study = ECON.study;
  return `<h1>Estudar</h1>${safeHtml('o resumo da sessão', studySummaryHtml, '')}<div class="two">${reviewPanel()}
    <div class="panel study-start"><h2>Estudo geral</h2>
      <p class="muted">Ganhe ${study.xpPerBlock} XP e ${study.coinsPerBlock} moedas a cada ${study.blockMinutes} minutos de estudo. Até ${study.dailyLimitMinutes} minutos por dia.</p>
      <p class="dial-title">Arraste o botão para escolher o tempo</p>
      ${studyDialHtml()}
      <button class="btn study-go" id="timerStart" type="button">Começar a estudar</button>
      <p class="muted">Durante a sessão, a tela mostra só a contagem regressiva e seus monstros treinando; as outras seções voltam quando ela terminar. O tempo é medido pelo servidor: você pode fechar o site e voltar depois, inclusive em outro aparelho.</p>
    </div></div>`;
}

const DECK_CATEGORIES = ['Idioma', 'Estudo geral', 'Ciências', 'História', 'Matemática', 'Outro'];

// Categoria digitada à mão (edição do baralho): "idioma", " IDIOMA " etc. viram a categoria certa,
// porque só "Idioma" rende XP e moedas por palavra.
function normalizeCategory(value) {
  const text = String(value || '').trim();
  const plain = item => item.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return DECK_CATEGORIES.find(item => plain(item) === plain(text)) || text;
}

const CARD_PAGE = 50;

function categoryOptions(current) {
  const list = DECK_CATEGORIES.includes(current) || !current ? DECK_CATEGORIES : [...DECK_CATEGORIES, current];
  return list.map(item => `<option value="${esc(item)}" ${item === current ? 'selected' : ''}>${esc(item)}</option>`).join('');
}

function deckOptions(current) {
  return App.decks.map(deck => `<option value="${esc(deck.id)}" translate="no" ${deck.id === current ? 'selected' : ''}>${esc(deck.name)}</option>`).join('');
}

const isEditing = (type, id) => App.editing?.type === type && App.editing.id === id;

function deckHtml(deck, counts) {
  if (isEditing('deck', deck.id)) {
    return `<form class="panel edit-form" id="editDeckForm" data-id="${esc(deck.id)}"><h3>Editar baralho</h3>
      <label for="editDeckName">Nome</label><input id="editDeckName" name="name" required maxlength="60" value="${esc(deck.name)}">
      <label for="editDeckCategory">Categoria</label><select id="editDeckCategory" name="category">${categoryOptions(deck.category)}</select>
      <small>Só a categoria Idioma rende XP e moedas por palavra.</small>
      <div class="row"><button class="btn">Salvar</button><button class="btn alt" type="button" data-cancel-edit>Cancelar</button></div></form>`;
  }
  return `<article class="panel"><h3 translate="no">${esc(deck.name)}</h3>
    <small>${esc(deck.category)} · ${counts.get(deck.id) || 0} cartões</small>
    <div class="row"><button class="btn alt" data-study-deck="${esc(deck.id)}">Estudar</button><button class="btn alt" data-edit-deck="${esc(deck.id)}">Editar</button><button class="btn danger" data-delete-deck="${esc(deck.id)}">Excluir</button></div>
  </article>`;
}

function cardRowHtml(card, deckNames) {
  if (isEditing('card', card.id)) {
    return `<form class="card-row edit-form" id="editCardForm" data-id="${esc(card.id)}">
      <label for="editCardDeck">Baralho</label><select id="editCardDeck" name="deckId">${deckOptions(card.deck_id)}</select>
      <label for="editCardFront">Frente / termo</label><textarea id="editCardFront" name="front" required maxlength="500">${esc(card.front)}</textarea>
      <label for="editCardBack">Verso / resposta</label><textarea id="editCardBack" name="back" required maxlength="2000">${esc(card.back)}</textarea>
      <div class="row"><button class="btn">Salvar</button><button class="btn alt" type="button" data-cancel-edit>Cancelar</button></div></form>`;
  }
  return `<div class="row card-row"><div translate="no"><b>${esc(card.front)}</b><small> — ${esc(card.back)}</small><br><small class="card-row-deck">${esc(deckNames.get(card.deck_id) || '')}</small></div>
    <button class="btn alt" data-edit-card="${esc(card.id)}">Editar</button><button class="btn danger" data-delete-card="${esc(card.id)}">Excluir</button></div>`;
}

// Só a lista (busca e "mostrar mais" redesenham apenas este pedaço, sem tirar o foco da busca).
function cardListHtml() {
  const { query, deck, limit } = App.cardList;
  const needle = query.trim().toLocaleLowerCase('pt-BR');
  const matches = App.flashcards.filter(card => (!deck || card.deck_id === deck) &&
    (!needle || `${card.front}\n${card.back}`.toLocaleLowerCase('pt-BR').includes(needle)));
  // O cartão em edição sempre aparece, mesmo fora da página atual.
  const shown = matches.slice(0, limit);
  const editingCard = App.editing?.type === 'card' && !shown.some(card => card.id === App.editing.id)
    ? matches.find(card => card.id === App.editing.id) : null;
  if (editingCard) shown.unshift(editingCard);
  const deckNames = new Map(App.decks.map(item => [item.id, item.name]));
  const total = App.flashcards.length;
  const summary = matches.length === total ? `${total} cartão(ões)` : `${matches.length} de ${total} cartão(ões)`;
  const rest = matches.length - Math.min(matches.length, limit);
  return `<p class="muted" role="status">${summary}</p>
    ${shown.map(card => safeHtml('um cartão', () => cardRowHtml(card, deckNames), '')).join('') || `<small>${total ? 'Nenhum cartão encontrado.' : 'Nenhum cartão cadastrado.'}</small>`}
    ${rest > 0 ? `<button class="btn alt" type="button" data-more-cards>Mostrar mais ${Math.min(rest, CARD_PAGE)} (${rest} restantes)</button>` : ''}`;
}

function updateCardList() {
  const box = $('#cardList');
  if (box) box.innerHTML = safeHtml('a lista de cartões', cardListHtml, '<small>Não foi possível mostrar os cartões agora.</small>');
}

function decksView() {
  const categories = DECK_CATEGORIES;
  const counts = new Map();
  for (const card of App.flashcards) counts.set(card.deck_id, (counts.get(card.deck_id) || 0) + 1);
  if (App.cardList.deck && !App.decks.some(deck => deck.id === App.cardList.deck)) App.cardList.deck = '';
  return `<h1>Baralhos e cartões</h1><div class="two">
    <form class="panel" id="deckForm"><h2>Novo baralho</h2>
      <label for="deckName">Nome</label><input id="deckName" name="name" required maxlength="60">
      <label for="deckCategory">Categoria</label><select id="deckCategory" name="category">${categories.map(c => `<option value="${c}">${c}</option>`).join('')}</select>
      <small>Baralhos de Idioma rendem ${ECON.language.xpPerWord} XP e ${ECON.language.coinsPerWord} moedas por palavra revisada (até ${ECON.language.dailyWords} por dia).</small>
      <button class="btn">Criar baralho</button></form>
    <form class="panel" id="cardForm"><h2>Novo cartão</h2>
      <label for="cardDeck">Baralho</label><select id="cardDeck" name="deckId" required>${deckOptions()}</select>
      <label for="cardFront">Frente / termo</label><textarea id="cardFront" name="front" required maxlength="500"></textarea>
      <label for="cardBack">Verso / resposta</label><textarea id="cardBack" name="back" required maxlength="2000"></textarea>
      <button class="btn" ${App.decks.length ? '' : 'disabled'}>Adicionar cartão</button></form>
  </div>
  <div class="grid">${App.decks.map(deck => safeHtml('um baralho', () => deckHtml(deck, counts), '')).join('') || '<p class="panel">Nenhum baralho cadastrado.</p>'}</div>
  <div class="panel"><h2>Gerenciar cartões</h2>
    <div class="row card-search">
      <div><label for="cardSearch">Buscar</label><input id="cardSearch" type="search" value="${esc(App.cardList.query)}" placeholder="Frente ou verso" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <div><label for="cardListDeck">Baralho</label><select id="cardListDeck"><option value="">Todos</option>${deckOptions(App.cardList.deck)}</select></div>
    </div>
    <div id="cardList">${cardListHtml()}</div></div>`;
}

function evolutionHint(monster) {
  const next = MonCardsEngine.nextStage(monster.level);
  const current = stageOf(monster);
  return next
    ? `Estágio ${esc(current.name)} · evolui para ${esc(next.name)} no nível ${next.minLevel}`
    : `Estágio ${esc(current.name)} · evolução completa`;
}

function monsterEntry(monster) {
  const slots = slotsFor(monster.level);
  const need = MonCardsEngine.xpForNext(monster.level);
  const progress = monster.level >= ECON.maxLevel ? 100 : Math.max(0, Math.min(100, monster.xp / need * 100));
  return `<div class="monster-collection-entry${monster.active ? ' is-in-team' : ''}">
    <div class="collection-monster-card">${monster.active ? '<span class="team-badge">Na equipe</span>' : ''}${monsterCardHtml(monster, 'small', { selectionId: monster.instanceId })}
      <span class="equipped-card-count">Cartas equipadas: ${(monster.equipment || []).length}/${slots}</span></div>
    <div class="panel monster-entry-actions">
      <label class="check"><input type="checkbox" data-active="${esc(monster.instanceId)}" ${monster.active ? 'checked' : ''}> Equipe ativa</label>
      <div class="monster-progression"><div class="bar" role="progressbar" aria-label="Progresso para o próximo nível" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress)}"><i style="width:${progress}%"></i></div>
      <small>${monster.level >= ECON.maxLevel ? 'Nível máximo' : `${monster.xp}/${need} XP`}</small></div>
      <small>${slots} espaço(s) para cartas</small>
      <small class="evolution-hint">${evolutionHint(monster)}</small>
    </div></div>`;
}

// Ovos que não são vendidos (recompensas, como o do marco de 7 dias de sequência).
function specialEggsHtml(state) {
  const owned = Object.entries(C.discovery.eggs).filter(([type, egg]) => egg.purchasable === false && (state.eggs?.[type] || 0) > 0);
  if (!owned.length) return '';
  return `<div class="panel special-eggs"><h2>Ovos especiais</h2>${owned.map(([type, egg]) => {
    const species = Object.keys(egg.weights).map(id => def(id)?.name || id).join(', ');
    return `<div class="row"><img class="egg-shop-art" src="${esc(eggImage(type))}" alt="" decoding="async"><p><b>${esc(egg.name || 'Ovo especial')}</b> ×${state.eggs[type]} · contém ${esc(species)}</p>
      <button class="btn gold" data-open-egg="${esc(type)}" ${state.pendingDiscovery ? 'disabled' : ''}>Abrir ovo</button></div>`;
  }).join('')}</div>`;
}

// Ovos à venda e preferência para espécies repetidas (na Loja).
function eggShopHtml() {
  const state = App.state;
  const egg = C.discovery.eggs.basic;
  const policy = state.settings?.duplicatePolicy || egg.duplicatePolicy;
  return `<div class="panel"><h2>Ovos</h2><img class="egg-shop-art" src="${esc(eggImage('basic'))}" alt="" width="96" height="112" decoding="async"><p>Ovo básico: ${egg.price} moedas. Você tem <b>${state.eggs.basic || 0}</b> ovo(s).</p>
      <div class="row"><button class="btn" data-buy-egg="basic" ${state.profile.coins < egg.price ? 'disabled' : ''}>Comprar ovo</button>
      <button class="btn alt" data-open-egg="basic" ${!state.eggs.basic || state.pendingDiscovery ? 'disabled' : ''}>Abrir ovo</button></div>
      <label for="duplicatePolicy">Quando sair uma espécie repetida</label>
      <select id="duplicatePolicy"><option value="keep" ${policy === 'keep' ? 'selected' : ''}>Manter outro exemplar</option><option value="coins" ${policy === 'coins' ? 'selected' : ''}>Converter em ${egg.duplicateCoins} moedas</option></select></div>
    ${specialEggsHtml(state)}`;
}

function monstersView() {
  const state = App.state;
  const active = state.monsters.filter(monster => monster.active);
  const problem = teamProblem(state);
  const repeated = active.length === ECON.maxActiveMonsters && problem;
  return `<h1>Monstros</h1>
    <div class="panel sanctuary-panel"><h2>Santuário (${active.length}/${ECON.maxActiveMonsters})</h2>
      <p>Aqui vive a sua equipe ativa: até três monstros de espécies diferentes, que recebem o XP dos estudos e lutam nas batalhas. Toque em um deles para ver a carta.</p>
      ${repeated ? `<p class="notice" role="status">${esc(problem)}</p>` : ''}
      ${safeHtml('o santuário', sanctuaryHtml, '<p class="muted">Não foi possível mostrar o santuário agora.</p>')}
      <button class="btn gold" data-view="batalha" ${problem ? 'disabled' : ''}>Batalhar com esta equipe</button>
      <button class="btn alt" data-view="cartas">Enfeites e ovos na Loja</button></div>
    <h2>Minha coleção de monstros</h2>
    <p class="muted">Toque em um monstro para ver a carta completa e equipar cartas de efeito.</p>
    <div class="monster-collection-grid">${state.monsters.map(monster => safeHtml('um monstro da coleção', () => monsterEntry(monster),
      () => `<div class="monster-collection-entry"><div class="collection-monster-card">${unavailableCardHtml(monster, 'small')}</div></div>`)).join('')}</div>
    <div class="panel"><h2>Histórico de descobertas</h2>${(state.discoveryHistory || []).slice(0, 50).map(item => `<p><b>${esc(def(item.speciesId)?.name || item.speciesId)}</b> · ${esc(new Date(item.createdAt).toLocaleString(MonCardsI18n.locale))} · ${item.duplicateConverted ? 'duplicata convertida' : 'exemplar recebido'}</p>`).join('') || '<small>Nenhuma descoberta ainda.</small>'}</div>`;
}

function cardsView() {
  const filter = App.cardFilter;
  const rarities = ['Todos', 'Bronze', 'Prata', 'Ouro'];
  const categories = ['Todos', ...new Set(C.cards.map(card => card.category))];
  const elements = ['Todos', 'Universal', ...new Set(C.cards.filter(card => card.compatibility !== 'universal').map(card => card.compatibility))];
  const counts = new Map();
  for (const id of App.state.collection) counts.set(id, (counts.get(id) || 0) + 1);
  const entries = [...counts.entries()].map(([id, count]) => ({ card: cardDef(id), count })).filter(entry => entry.card &&
    (filter.rarity === 'Todos' || entry.card.rarity === filter.rarity) &&
    (filter.category === 'Todos' || entry.card.category === filter.category) &&
    (filter.element === 'Todos' || (filter.element === 'Universal' ? entry.card.compatibility === 'universal' : entry.card.compatibility === filter.element)));
  const select = (id, label, values, current) => `<div><label for="${id}">${label}</label><select id="${id}">${values.map(v => `<option value="${esc(v)}" ${current === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>`;
  return `<h1>Loja</h1>
    ${chestsSection()}
    ${safeHtml('os ovos', eggShopHtml, '')}
    ${safeHtml('os enfeites do santuário', ornamentShopHtml, '')}
    <h2>Suas cartas de efeito</h2>
    <p class="muted">Equipe cartas pelos monstros (aba Monstros). Três cartas iguais podem ser fundidas em uma de raridade maior por ${ECON.fusionCost} moedas.</p>
    <div class="panel"><h2>Filtros</h2><div class="row">
      ${select('cardRarity', 'Raridade', rarities, filter.rarity)}${select('cardCategory', 'Categoria', categories, filter.category)}${select('cardElement', 'Elemento', elements, filter.element)}
    </div></div>
    <div class="effect-card-collection-grid">${entries.map(({ card, count }) => safeHtml('uma carta de efeito', () => effectCardHtml(card, {
      count,
      action: `<button class="btn alt" data-fuse="${esc(card.id)}" ${count >= 3 && card.rarity !== 'Ouro' ? '' : 'disabled'}>${card.rarity === 'Ouro' ? 'Raridade máxima' : 'Fundir 3 iguais'}</button>`
    }), '')).join('') || '<p class="panel">Nenhuma carta corresponde aos filtros. Abra baús para conseguir cartas.</p>'}</div>`;
}

// Os baús ficam no topo da Loja (id da seção: cartas).
function chestsSection() {
  const prices = ECON.chests.prices;
  const chests = [
    ['basico', 'Básico', '1 carta Bronze garantida', 'Baú de madeira'],
    ['intermediario', 'Intermediário', '3 cartas e chance de Prata', 'Baú de prata'],
    ['avancado', 'Avançado', '5 cartas e chance de Prata ou Ouro', 'Baú real']
  ];
  return `<section class="chests-section" aria-labelledby="chestsTitle"><h2 id="chestsTitle">Baús de cartas</h2><div class="chest-grid">${chests.map(([id, title, description, name]) => `<article class="chest-card chest-card--${id}">
    <div class="chest-art" aria-hidden="true"><img src="./Assets/Chests/${id}.webp" alt="" width="512" height="512" decoding="async"></div><span class="chest-ribbon">${name}</span><h3>${title}</h3><p>${description}</p>
    <div class="chest-price">${prices[id]} 🪙</div><button class="btn" data-chest="${id}" ${App.state.profile.coins < prices[id] ? 'disabled' : ''}>Abrir baú</button>
  </article>`).join('')}</div></section>`;
}

function historyView() {
  if (App.activity === null) {
    Backend.activity(200).then(rows => { App.activity = rows; if (App.view === 'historico') render(); })
      .catch(error => toast(error.message));
  }
  return `<h1>Histórico</h1><div class="grid">
    <div class="panel"><small>XP total</small><div class="metric">${App.state.totalXp}</div></div>
    <div class="panel"><small>Tempo total de estudo</small><div class="metric">${App.state.totalMinutes} min</div></div>
    <div class="panel"><small>Medalhas</small><div class="metric">${App.state.profile.medals}</div></div>
  </div>
  <div class="panel log">${App.activity === null ? '<p>Carregando…</p>' : App.activity.map(entry => `<p><b>${esc(entry.title)}</b><br><small>${esc(new Date(entry.created_at).toLocaleString(MonCardsI18n.locale))} · ${esc(entry.detail)}</small></p>`).join('') || '<p>Nenhuma atividade registrada.</p>'}</div>`;
}

// ---------- progresso do app antigo (somente leitura) ----------
// O app offline anterior guardava o progresso neste navegador (IndexedDB "MonCardsDB" e
// localStorage "moncards-*"). Nada disso é apagado: a Conta oferece baixar uma cópia.

const NEW_SITE_KEYS = /^(moncards-(dev-|lang|push|study-minutes)|sb-)/;

function readLegacyIndexedDB() {
  return new Promise(resolve => {
    if (!('indexedDB' in window)) { resolve(null); return; }
    let request;
    try { request = indexedDB.open('MonCardsDB'); } catch { resolve(null); return; }
    // Banco inexistente: cancela a criação para não deixar um banco vazio para trás.
    request.onupgradeneeded = () => request.transaction.abort();
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      try {
        if (!db.objectStoreNames.contains('save')) { db.close(); resolve(null); return; }
        const store = db.transaction('save', 'readonly').objectStore('save');
        const out = {};
        const cursor = store.openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (item) { out[String(item.key)] = item.value; item.continue(); return; }
          db.close();
          resolve(Object.keys(out).length ? out : null);
        };
        cursor.onerror = () => { db.close(); resolve(null); };
      } catch { db.close(); resolve(null); }
    };
  });
}

async function detectLegacySave() {
  const localStorageCopy = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (/moncards/i.test(key) && !NEW_SITE_KEYS.test(key)) localStorageCopy[key] = localStorage.getItem(key);
    }
  } catch { /* armazenamento bloqueado */ }
  const indexedDBCopy = await readLegacyIndexedDB();
  if (!Object.keys(localStorageCopy).length && !indexedDBCopy) return null;
  return { format: 'moncards-legacy-export-1', exportedAt: new Date().toISOString(), origin: location.origin, localStorage: localStorageCopy, indexedDB: indexedDBCopy };
}

function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Baixa um JSON; no iPhone/iPad abre a folha de compartilhamento ("Salvar em Arquivos").
function downloadJson(name, value) {
  const text = JSON.stringify(value, null, 2);
  const viaLink = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: name, rel: 'noopener' });
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  };
  if (isAppleMobile() && typeof File === 'function' && typeof navigator.canShare === 'function') {
    try {
      const file = new File([text], name, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: name }).then(() => true, error => error?.name === 'AbortError' ? false : viaLink());
    } catch { /* cai no download comum */ }
  }
  return Promise.resolve(viaLink());
}

function accountView() {
  return `<h1>Conta</h1><div class="two">
    <div class="panel"><h2>Perfil</h2>
      <p>Usuário: <b>@${esc(App.profile.username)}</b><br>E-mail: ${esc(App.session.user.email || '—')}</p>
      <form id="renameForm"><label for="profileName">Nome de exibição</label><input id="profileName" name="displayName" maxlength="30" required value="${esc(App.profile.display_name)}"><button class="btn">Salvar nome</button></form>
    </div>
    <div class="panel"><h2>Senha</h2>
      <form id="passwordForm"><label for="accountPassword">Nova senha (mínimo 8 caracteres)</label><input id="accountPassword" name="password" type="password" minlength="8" autocomplete="new-password" required><button class="btn alt">Alterar senha</button></form>
    </div>
    <div class="panel"><h2>Idioma</h2>${languageSelect('accountLanguage')}
      <p class="muted">Escolha o idioma dos textos do site e das notificações. Seus baralhos e cartões não são traduzidos.</p></div>
    <div class="panel"><h2>Sessão</h2><button class="btn alt" data-sign-out>Sair desta conta</button>
      <p class="muted">Seu progresso fica salvo na conta e pode ser usado em qualquer aparelho.</p></div>
    <div class="panel"><h2>Privacidade</h2><p><a href="${privacyPage()}" target="_blank" rel="noopener">Política de Privacidade</a></p>
      <button class="btn danger" id="deleteAccount">Excluir minha conta</button>
      <p class="muted">Apaga definitivamente seu perfil, monstros, cartas, baralhos e histórico. Apostas pendentes de outros jogadores são devolvidas.</p></div>
    ${safeHtml('as notificações', () => PushNotices.panelHtml(), '')}
    ${App.legacy ? `<div class="panel"><h2>Progresso do app antigo</h2>
      <p>Este navegador ainda guarda o progresso da versão offline anterior do MonCards. Ele não foi apagado nem passado para a conta online.</p>
      <button class="btn alt" id="downloadLegacy">Baixar cópia do progresso antigo</button></div>` : ''}
  </div>`;
}

// ---------- overlays (descoberta e carta do monstro) ----------

let renderedOverlayKey = null;

function equipmentOptions(monster) {
  const slots = slotsFor(monster.level);
  const equipped = monster.equipment || [];
  const element = def(speciesOf(monster)).element;
  const seen = new Set();
  const available = App.state.collection.filter(id => {
    const card = cardDef(id);
    if (!card || seen.has(id) || (card.compatibility !== 'universal' && card.compatibility !== element)) return false;
    seen.add(id);
    return true;
  });
  const choice = (card, attributes, label) => safeHtml('uma carta de efeito', () => effectCardHtml(card, {
    action: `<button class="btn alt" type="button" ${attributes}>${label}</button>`
  }), '');
  return `<section class="monster-equipment-options" aria-label="Cartas de efeito"><h2>Cartas de efeito</h2>
    <p>Cartas equipadas: ${equipped.length}/${slots}</p>${!slots ? `<p class="muted">O primeiro espaço é liberado no nível ${ECON.slotLevels[0]}.</p>` : ''}
    <div class="equipment-card-grid">${available.map(id => choice(cardDef(id), `data-equip="${esc(id)}" data-monster="${esc(monster.instanceId)}" ${equipped.length < slots ? '' : 'disabled'}`, 'Equipar')).join('') || '<p class="panel">Não há cartas compatíveis disponíveis.</p>'}</div>
    ${equipped.length ? `<h3>Equipadas</h3><div class="equipment-card-grid">${equipped.map((id, slot) => cardDef(id) ? choice(cardDef(id), `data-unequip="${slot}" data-monster="${esc(monster.instanceId)}"`, 'Desequipar') : '').join('')}</div>` : ''}
  </section>`;
}

// Outras cartas do mesmo monstro que podem virar XP para esta (opcional).
function feedOptions(monster) {
  const others = App.state.monsters.filter(item => speciesOf(item) === speciesOf(monster) && item.instanceId !== monster.instanceId);
  if (!others.length) return '';
  const name = def(speciesOf(monster)).name;
  const maxed = monster.level >= ECON.maxLevel;
  return `<section class="monster-feed-options" aria-label="Usar outra carta como XP"><h2>Dar XP com outra carta</h2>
    <p class="muted">${others.length > 1 ? `Você tem outras ${others.length} cartas de ${esc(name)}. Se quiser, pode usar uma delas` : `Você tem outra carta de ${esc(name)}. Se quiser, pode usá-la`} para dar XP a esta. A carta usada some, e as cartas de efeito equipadas nela voltam para a sua coleção.</p>
    ${maxed ? '<p class="muted">Esta carta já está no nível máximo.</p>' : ''}
    <div class="monster-feed-grid">${others.map(item => `<div class="monster-feed-choice">${monsterCardHtml(item, 'small')}
      <button class="btn alt" type="button" data-feed-source="${esc(item.instanceId)}" data-feed-target="${esc(monster.instanceId)}" ${maxed ? 'disabled' : ''}>Usar e dar ${MonCardsGame.feedXpOf(item)} XP</button></div>`).join('')}</div>
  </section>`;
}

// Brilho holográfico, comprado com Brilhos (só aparência).
function shineOption(monster) {
  if (monster.shine) return '';
  const cost = ECON.brilhos.shineCost;
  return `<section class="monster-shine-option" aria-label="Carta brilhante"><h2>Carta brilhante</h2>
    <p class="muted">Dá um brilho holográfico a esta carta para sempre. É só enfeite: não muda as batalhas. Você tem ${brilhosNow()} ✨.</p>
    <button class="btn alt" type="button" data-shine="${esc(monster.instanceId)}" ${brilhosNow() < cost ? 'disabled' : ''}>Deixar brilhante (${cost} ✨)</button></section>`;
}

// ---------- ovo chocando ----------
// O servidor já sorteou o monstro; isto é só a apresentação: o ovo balança, racha, a carta sai e,
// no fim, aparece a carta de verdade. As artes vêm de data/discovery.json (image e imageOpen).
const HATCH_MS = 4200;
let hatchTimer = null;
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const eggImage = (type, open = false) => {
  const key = open ? 'imageOpen' : 'image';
  return `./Assets/${C.discovery.eggs[type]?.[key] || C.discovery.eggs.basic[key]}`;
};

function hatchDialog(type) {
  return `<div class="monster-reveal-backdrop"><section class="monster-reveal-dialog hatch-dialog" role="dialog" aria-modal="true" aria-labelledby="hatchTitle">
    <h2 class="monster-reveal-heading" id="hatchTitle">O OVO ESTÁ CHOCANDO!</h2>
    <div class="hatch-scene" aria-hidden="true"><span class="hatch-rays"></span>
      <img class="hatch-open" src="${esc(eggImage(type, true))}" alt=""><img class="hatch-egg" src="${esc(eggImage(type))}" alt="">
      ${Array.from({ length: 10 }, (_, index) => `<i class="hatch-spark" style="--angle:${index * 36}deg"></i>`).join('')}<span class="hatch-flash"></span></div>
    <button class="btn alt" type="button" data-skip-hatch>Pular</button></section></div>`;
}

function finishHatch() {
  clearTimeout(hatchTimer);
  App.hatching = null;
  render();
}

function currentEvolution() {
  while (App.evolutions.length) {
    const evolution = App.evolutions[0];
    const monster = App.state?.monsters.find(item => item.instanceId === evolution.instanceId);
    if (monster) return { ...evolution, monster };
    App.evolutions.shift();
  }
  return null;
}

// Na revelação do ovo: avisa quando saiu uma variação de carta que o jogador ainda não tinha
// de uma espécie que ele já tinha.
function variantRevealHtml(monster) {
  const definition = def(speciesOf(monster));
  const variant = MonCardsMonsterCard.variantFor(definition, monster.variant);
  if (variant.total < 2) return '';
  const others = App.state.monsters.filter(item => speciesOf(item) === definition.id && item.instanceId !== monster.instanceId);
  if (!others.length) return '';
  const fresh = !others.some(item => MonCardsMonsterCard.variantFor(definition, item.variant).id === variant.id);
  return fresh ? `<p class="monster-reveal-message">Você obteve uma variação nova da carta de <b>${esc(definition.name)}</b>!</p>` : '';
}

function evolutionDialog(evolution) {
  const definition = def(speciesOf(evolution.monster));
  const stages = MonCardsEngine.evolutionStages;
  const to = stages.find(stage => stage.id === evolution.to);
  const from = stages.find(stage => stage.id === evolution.from);
  const bonus = Math.round((to.statMultiplier - 1) * 100);
  const image = id => esc(MonCardsMonsterCard.battleImageFor(definition, id, evolution.monster.variant));
  return `<div class="monster-reveal-backdrop"><section class="monster-reveal-dialog evolution-dialog" role="dialog" aria-modal="true" aria-labelledby="evolutionTitle" aria-describedby="evolutionText">
    <h2 class="monster-reveal-heading" id="evolutionTitle">EVOLUÇÃO!</h2>
    <div class="evolution-scene element-${esc(definition.element)}" aria-hidden="true">
      <span class="evolution-rays"></span>
      <img class="evolution-from" src="${image(from.id)}" alt="">
      <img class="evolution-to" src="${image(to.id)}" alt="">
      <span class="evolution-flash"></span>
    </div>
    <p class="monster-reveal-message" id="evolutionText">${esc(definition.name)} evoluiu do estágio ${esc(from.name)} para o estágio <b>${esc(to.name)}</b>!</p>
    <p class="evolution-bonus">HP, ATQ, DEF e VEL ${bonus}% maiores que no estágio inicial.</p>
    <button class="btn" type="button" data-dismiss-evolution>CONTINUAR</button></section></div>`;
}

function renderOverlay() {
  const root = $('#monster-reveal-root');
  const discovery = App.state?.pendingDiscovery;
  const evolution = !discovery ? currentEvolution() : null;
  const monster = !discovery && !evolution && App.selectedMonster ? App.state?.monsters.find(item => item.instanceId === App.selectedMonster) : null;
  if (!discovery && !evolution && !monster) {
    App.selectedMonster = null;
    if (renderedOverlayKey !== null) {
      root.innerHTML = '';
      document.body.classList.remove('monster-reveal-open');
      renderedOverlayKey = null;
      if (App.overlayOpener) document.querySelector(`[data-monster-select="${CSS.escape(App.overlayOpener)}"]`)?.focus({ preventScroll: true });
      App.overlayOpener = null;
    }
    return;
  }
  document.body.classList.add('monster-reveal-open');
  if (!discovery && App.hatching && !App.busy) App.hatching = null;
  const key = discovery && App.hatching ? `hatch:${discovery.instanceId}`
    : discovery
    ? `discovery:${discovery.instanceId}:${discovery.createdAt}`
    : evolution ? `evolution:${evolution.instanceId}:${evolution.to}`
    : `card:${monster.instanceId}:${JSON.stringify([monster.shine, brilhosNow(), monster.equipment, App.state.collection, monster.level, monster.xp, App.state.monsters.length])}`;
  if (key === renderedOverlayKey) return;
  const isNew = !renderedOverlayKey || renderedOverlayKey.split(':')[0] !== key.split(':')[0];
  renderedOverlayKey = key;
  if (discovery && App.hatching) {
    root.innerHTML = hatchDialog(App.hatching.type);
    clearTimeout(hatchTimer);
    hatchTimer = setTimeout(finishHatch, HATCH_MS);
    requestAnimationFrame(() => root.querySelector('[data-skip-hatch]')?.focus());
    return;
  }
  if (discovery) {
    const found = discovery.duplicateConverted ? null : App.state.monsters.find(item => item.instanceId === discovery.instanceId);
    const content = discovery.duplicateConverted
      ? `<p class="monster-reveal-message">Espécie repetida convertida em ${C.discovery.eggs.basic.duplicateCoins} moedas.</p>`
      : found ? `<div class="monster-reveal-card">${monsterCardHtml(found, 'large')}</div>${variantRevealHtml(found)}` : '<p class="monster-reveal-message">Descoberta registrada.</p>';
    root.innerHTML = `<div class="monster-reveal-backdrop"><section class="monster-reveal-dialog" role="dialog" aria-modal="true" aria-labelledby="revealTitle">
      <h2 class="monster-reveal-heading" id="revealTitle">${discovery.duplicateConverted ? 'RECOMPENSA DO OVO' : 'NOVO MONSTRO OBTIDO!'}</h2>${content}
      <button class="btn" type="button" data-dismiss-discovery>CONTINUAR</button></section></div>`;
    if (isNew) requestAnimationFrame(() => root.querySelector('[data-dismiss-discovery]')?.focus());
    return;
  }
  if (evolution) {
    root.innerHTML = evolutionDialog(evolution);
    requestAnimationFrame(() => root.querySelector('[data-dismiss-evolution]')?.focus());
    return;
  }
  const name = def(speciesOf(monster))?.name || speciesOf(monster);
  root.innerHTML = `<div class="monster-reveal-backdrop monster-card-backdrop" data-close-backdrop>
    <section class="monster-card-modal-dialog equipment-modal-dialog" role="dialog" tabindex="-1" aria-modal="true" aria-label="Carta e equipamentos de ${esc(name)}">
      <div class="equipment-modal-heading"><h2>${esc(name)}</h2><button class="btn alt" type="button" data-close-monster>Fechar</button></div>
      <div class="monster-reveal-card">${monsterCardHtml(monster, 'large')}</div>${equipmentOptions(monster)}${shineOption(monster)}${feedOptions(monster)}
    </section></div>`;
  if (isNew) requestAnimationFrame(() => root.querySelector('.monster-card-modal-dialog')?.focus());
}

// Mantém o foco do teclado dentro do diálogo aberto.
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && App.evolutions.length && !App.state?.pendingDiscovery) {
    App.evolutions.shift();
    render();
    return;
  }
  if (event.key === 'Escape' && App.selectedMonster && !App.state?.pendingDiscovery) {
    App.selectedMonster = null;
    render();
    return;
  }
  if (event.key !== 'Tab') return;
  const dialog = $('#monster-reveal-root [role="dialog"]');
  if (!dialog) return;
  const focusable = [...dialog.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});

// ---------- render ----------

function renderMessage(message, retry = false) {
  $('#nav').innerHTML = '';
  $('#app').innerHTML = `<section class="panel notice" role="status"><p>${esc(message)}</p>${retry ? '<button class="btn" id="retryBoot">Tentar novamente</button>' : ''}</section>`;
}

function renderHeader() {
  const wallet = $('#wallet');
  if (!App.state) { wallet.innerHTML = ''; return; }
  wallet.innerHTML = `<span title="Moedas">🪙 <b>${App.state.profile.coins}</b></span><span title="Brilhos">✨ <b>${brilhosNow()}</b></span><span title="Medalhas">🏅 <b>${App.state.profile.medals}</b></span>`;
}

// O que foi digitado e ainda não enviado sobrevive a um novo desenho da tela (por exemplo,
// quando os dados são atualizados ao voltar para o app depois de copiar algo em outro app).
// Só campos com id, dentro de um <form> e com valor diferente do inicial; senhas nunca são
// guardadas. Seletores de configuração fora de formulário (ex.: duplicatas) seguem o servidor.
// Um formulário enviado com sucesso deve ser limpo (reset()) para o texto não voltar.
function captureDrafts(container) {
  const drafts = new Map();
  for (const field of container.querySelectorAll('form input[id], form textarea[id], form select[id]')) {
    if (['checkbox', 'radio', 'file', 'hidden', 'password'].includes(field.type)) continue;
    const initial = field.tagName === 'SELECT'
      ? ([...field.options].find(option => option.defaultSelected) || field.options[0])?.value
      : field.defaultValue;
    if (field.value !== initial) drafts.set(field.id, field.value);
  }
  return drafts;
}

function restoreDrafts(container, drafts) {
  for (const [id, value] of drafts) {
    const field = container.querySelector(`#${CSS.escape(id)}`);
    if (!field || (field.tagName === 'SELECT' && ![...field.options].some(option => option.value === value))) continue;
    field.value = value;
  }
}

let paintedScreen = null;
function paint(app, html, screen) {
  // Rascunhos só voltam na mesma tela: um id repetido em outra seção não herda o texto.
  const drafts = screen === paintedScreen ? captureDrafts(app) : new Map();
  paintedScreen = screen;
  app.innerHTML = html;
  if (drafts.size) restoreDrafts(app, drafts);
}

function render() {
  renderHeader();
  const app = $('#app');
  const nav = $('#nav');
  if (!Backend) return;
  const focus = studyFocusActive();
  document.documentElement.classList.toggle('study-focus-on', focus);
  StudyWakeLock.sync();
  if (focus) {
    // Sessão de estudo aberta: só o cronômetro e o treino. O menu volta quando ela terminar.
    nav.innerHTML = '';
    paintStudyFocus(app);
    renderOverlaySafely();
    return;
  }
  delete app.dataset.focusKey;
  if (App.recovery) { nav.innerHTML = ''; paint(app, recoveryScreen(), 'recovery'); return; }
  if (!App.session) { nav.innerHTML = ''; paint(app, authScreen(), `auth:${App.authView}`); renderOverlaySafely(); return; }
  if (!App.state) { nav.innerHTML = ''; paint(app, onboardingScreen(), 'onboarding'); return; }
  const incoming = App.challenges.filter(c => c.status === 'pending' && c.opponent_id === myId()).length;
  // A aba "Testes" só existe no modo local (Backend.devTools).
  const views = Backend.devTools ? { ...VIEWS, testes: 'Testes' } : VIEWS;
  if (App.view in VIEW_ALIASES) App.view = VIEW_ALIASES[App.view];
  if (!(App.view in views)) App.view = 'inicio';
  nav.innerHTML = Object.entries(views).map(([id, label]) => `<button data-view="${id}" class="${App.view === id ? 'active' : ''}" ${App.view === id ? 'aria-current="page"' : ''}>${label}${id === 'batalha' && incoming ? `<span class="badge" aria-label="${incoming} desafios pendentes">${incoming}</span>` : ''}</button>`).join('') +
    // Moedas no menu, para o celular (o cabeçalho rola para fora da tela); o leitor de tela usa o do cabeçalho.
    `<span class="nav-wallet" aria-hidden="true">🪙 ${Number(App.state.profile.coins) || 0} ✨ ${brilhosNow()}</span>`;
  const pages = { inicio: homeView, estudar: studyView, baralhos: decksView, monstros: monstersView, cartas: cardsView, batalha: battleView, ranking: rankingView, historico: historyView, conta: accountView, testes: devToolsView };
  const focusedId = document.activeElement?.id;
  let selection = null;
  try {
    const focused = document.activeElement;
    if (focused && typeof focused.selectionStart === 'number') selection = [focused.selectionStart, focused.selectionEnd];
  } catch { /* campo sem seleção de texto (ex.: número) */ }
  paint(app, safeHtml(`a seção ${views[App.view]}`, () => (pages[App.view] || homeView)(), sectionErrorHtml), `view:${App.view}`);
  const refocus = focusedId && document.getElementById(focusedId);
  if (refocus) {
    refocus.focus({ preventScroll: true });
    if (selection) try { refocus.setSelectionRange(...selection); } catch { /* sem cursor */ }
  }
  renderOverlaySafely();
}

function sectionErrorHtml() {
  return `<section class="panel notice section-error" role="alert">
    <h2>Não foi possível mostrar esta seção agora</h2>
    <p>Algum dado não pôde ser exibido. Seus dados continuam salvos e as outras seções funcionam normalmente.</p>
    <div class="row"><button class="btn" data-view="${esc(App.view)}">Tentar de novo</button>
    ${App.view === 'inicio' ? '' : '<button class="btn alt" data-view="inicio">Ir para o Início</button>'}</div></section>`;
}

// Se um diálogo falhar, o site continua usável: a descoberta do ovo ainda pode ser fechada
// e a carta ampliada simplesmente não abre.
function renderOverlaySafely() {
  try {
    renderOverlay();
  } catch (error) {
    reportError('o diálogo', error);
    const root = $('#monster-reveal-root');
    if (App.state?.pendingDiscovery) {
      renderedOverlayKey = 'discovery:erro';
      document.body.classList.add('monster-reveal-open');
      root.innerHTML = `<div class="monster-reveal-backdrop"><section class="monster-reveal-dialog" role="dialog" aria-modal="true" aria-labelledby="revealTitle">
        <h2 class="monster-reveal-heading" id="revealTitle">NOVO MONSTRO OBTIDO!</h2>
        <p class="monster-reveal-message">A descoberta foi registrada, mas a carta não pôde ser mostrada agora.</p>
        <button class="btn" type="button" data-dismiss-discovery>CONTINUAR</button></section></div>`;
      requestAnimationFrame(() => root.querySelector('[data-dismiss-discovery]')?.focus());
      return;
    }
    const wasCard = Boolean(App.selectedMonster);
    App.hatching = null;
    App.evolutions = [];
    App.selectedMonster = null;
    renderedOverlayKey = null;
    root.innerHTML = '';
    document.body.classList.remove('monster-reveal-open');
    if (wasCard) toast('Não foi possível abrir esta carta agora.');
  }
}

function startTimerTick() {
  clearInterval(App.timerTick);
  App.timerTick = setInterval(() => {
    if (studyFocusActive() && paintedScreen === 'study-focus') updateStudyFocus();
  }, 500);
}

// ---------- flashcards ----------

function startReview(deckId) {
  const now = Date.now();
  const queue = App.flashcards.filter(card => (!deckId || card.deck_id === deckId) && (!card.due || Date.parse(card.due) <= now));
  App.review = { queue, current: queue.shift() || null, revealed: false, active: true };
  render();
}

async function rateCurrent(rating) {
  const card = App.review.current;
  if (!card) return;
  const result = await run('flashcard.review', { cardId: card.id, rating });
  if (!result) return;
  Object.assign(card, result.schedule);
  const messages = {
    rewarded: `+${result.reward.xp} XP · +${result.reward.coins} moedas${result.reward.monstersGotXp === false ? ' (nenhum monstro ativo pode evoluir agora)' : ''}`,
    already: 'Esta palavra já recebeu recompensa hoje.',
    limit: `Limite diário de ${ECON.language.dailyWords} palavras atingido.`,
    'no-eligible-monster': 'Nenhum monstro ativo pode evoluir; nenhuma recompensa foi concedida.'
  };
  if (messages[result.reward.status]) toast(messages[result.reward.status]);
  // "Novamente": o cartão volta no fim desta revisão, até a pessoa acertar (como nos apps de flashcards).
  if (rating === 'again') App.review.queue.push(card);
  App.review.current = App.review.queue.shift() || null;
  App.review.revealed = false;
  render();
}

// ---------- eventos ----------

document.addEventListener('click', async event => {
  const target = event.target.closest('button, [data-monster-select], [data-close-backdrop]');
  if (!target) return;
  if (target.id === 'retryBoot') { location.reload(); return; }
  if (target.matches('[data-close-backdrop]') && event.target !== target) return;
  if (App.busy && target.tagName === 'BUTTON' && !target.matches('[data-view], [data-auth-view]')) return;
  const data = target.dataset;

  if (data.authView) { App.authView = data.authView; App.authNotice = ''; App.pendingEmail = null; render(); return; }
  if (target.hasAttribute('data-resend-confirmation')) {
    target.disabled = true;
    try { await Backend.auth.resendConfirmation(App.pendingEmail); toast('E-mail de confirmação reenviado. Veja também o spam.'); }
    catch (error) { toast(error.message); target.disabled = false; }
    return;
  }
  if (target.hasAttribute('data-sign-out')) { if (App.state && PushNotices.subscribed) await PushNotices.disable({ quiet: true }); await Backend.auth.signOut(); return; }
  if (data.view) { App.view = data.view; App.selectedMonster = null; App.editing = null; if (data.view === 'historico') App.activity = null; if (data.view === 'batalha') battleOpened(); if (data.view === 'ranking') rankingOpened(); render(); window.scrollTo({ top: 0 }); return; }
  if (data.monsterSelect) { App.selectedMonster = App.overlayOpener = data.monsterSelect; render(); return; }
  if (target.matches('[data-close-backdrop]') || target.hasAttribute('data-close-monster')) { App.selectedMonster = null; render(); return; }
  if (target.hasAttribute('data-dismiss-discovery')) { await run('discovery.dismiss'); return; }
  if (target.hasAttribute('data-dismiss-evolution')) { App.evolutions.shift(); render(); return; }

  if (target.id === 'flashCard') { App.review.revealed = true; render(); return; }
  if (target.id === 'startReview') { startReview($('#reviewDeck').value); return; }
  if (data.rate) { await rateCurrent(data.rate); return; }
  if (data.studyDeck) { App.view = 'estudar'; startReview(data.studyDeck); return; }
  if (target.id === 'timerStart') {
    App.studySummary = null;
    const result = await run('study.start', { minutes: chosenStudyMinutes() });
    if (result) window.scrollTo({ top: 0 });
    return;
  }
  if (target.id === 'timerStop') { await finishStudy(); return; }
  if (target.hasAttribute('data-dismiss-summary')) { App.studySummary = null; render(); return; }

  if (data.chest) {
    const result = await run('chest.open', { type: data.chest });
    if (result) toast(`Cartas recebidas: ${result.cards.map(id => cardDef(id)?.name || id).join(', ')}`);
    return;
  }
  if (data.fuse) {
    const result = await run('card.fuse', { cardId: data.fuse });
    if (result) toast(`Fusão concluída: ${cardDef(result.cardId)?.name}`);
    return;
  }
  if (data.equip) { await run('card.equip', { instanceId: data.monster, cardId: data.equip }); return; }
  if (data.unequip !== undefined) { await run('card.unequip', { instanceId: data.monster, slot: Number(data.unequip) }); return; }
  if (data.feedSource) {
    const source = App.state.monsters.find(item => item.instanceId === data.feedSource);
    if (!source) return;
    const xp = MonCardsGame.feedXpOf(source);
    if (!confirm(`Usar esta carta de ${def(speciesOf(source))?.name || speciesOf(source)} (nível ${source.level}) para dar ${xp} XP? Ela vai sumir da sua coleção.`)) return;
    const result = await run('monster.feed', { targetId: data.feedTarget, sourceId: data.feedSource });
    if (result) toast(`+${result.xp} XP!`);
    return;
  }
  if (data.buyEgg) { if (await run('egg.buy', { type: data.buyEgg })) toast('Ovo adicionado.'); return; }
  if (data.openEgg) {
    // Marcado antes do pedido: a carta não pode aparecer antes da animação.
    App.hatching = prefersReducedMotion() ? null : { type: data.openEgg };
    if (!await run('egg.open', { type: data.openEgg })) App.hatching = null;
    return;
  }
  if (target.hasAttribute('data-skip-hatch')) { finishHatch(); return; }
  if (target.id === 'claimMissions') {
    const result = await run('missions.claim');
    if (result?.brilhos) toast(`+${result.brilhos} ✨ Brilhos!`);
    return;
  }
  if (data.buyOrnament) { if (await run('ornament.buy', { id: data.buyOrnament })) toast('Enfeite colocado no santuário!'); return; }
  if (data.showOrnament) { await run('ornament.show', { id: data.showOrnament, shown: data.shown !== 'true' }); return; }
  if (data.shine) {
    if (!confirm(`Deixar esta carta brilhante por ${ECON.brilhos.shineCost} Brilhos?`)) return;
    if (await run('monster.shine', { instanceId: data.shine })) toast('Sua carta agora é brilhante!');
    return;
  }

  if (data.editDeck || data.editCard) {
    App.editing = data.editDeck ? { type: 'deck', id: data.editDeck } : { type: 'card', id: data.editCard };
    render();
    $(data.editDeck ? '#editDeckName' : '#editCardFront')?.focus();
    return;
  }
  if (target.hasAttribute('data-cancel-edit')) { App.editing = null; render(); return; }
  if (target.hasAttribute('data-more-cards')) { App.cardList.limit += CARD_PAGE; updateCardList(); return; }
  if (data.deleteDeck) {
    if (!confirm('Excluir este baralho e todos os seus cartões?')) return;
    try {
      await Backend.decks.remove(data.deleteDeck);
      App.decks = App.decks.filter(deck => deck.id !== data.deleteDeck);
      App.flashcards = App.flashcards.filter(card => card.deck_id !== data.deleteDeck);
      render();
    } catch (error) { toast(error.message); }
    return;
  }
  if (data.deleteCard) {
    if (!confirm('Excluir este cartão?')) return;
    try { await Backend.flashcards.remove(data.deleteCard); App.flashcards = App.flashcards.filter(card => card.id !== data.deleteCard); render(); } catch (error) { toast(error.message); }
    return;
  }

  if (target.id === 'downloadLegacy') {
    const legacy = await detectLegacySave();
    if (!legacy) { toast('Nenhum progresso antigo encontrado neste navegador.'); return; }
    const saved = await downloadJson(`moncards-progresso-antigo-${new Date().toISOString().slice(0, 10)}.json`, legacy);
    if (saved) toast('Cópia do progresso antigo gerada.');
    return;
  }

  if (await pushClick(target)) return;
  if (await rankingClick(target, data)) return;

  if (target.id === 'deleteAccount') {
    const answer = prompt('Isto apaga sua conta e todo o progresso, sem volta. Para confirmar, digite EXCLUIR:');
    if (!['EXCLUIR', MonCardsI18n.tr('EXCLUIR')].includes(answer?.trim().toUpperCase())) { if (answer !== null) toast('Exclusão cancelada.'); return; }
    const result = await run('account.delete', { confirm: 'EXCLUIR' });
    if (result?.deleted) { await PushNotices.disable({ quiet: true }); await Backend.auth.signOut(); toast('Sua conta foi excluída.'); }
    return;
  }

  if (data.dev) { devToolsClick(data.dev); return; }
  battleClick(target, data);
});

document.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('[data-monster-select]')) {
    event.preventDefault();
    App.selectedMonster = App.overlayOpener = event.target.dataset.monsterSelect;
    render();
  }
});

document.addEventListener('change', async event => {
  const target = event.target;
  if (target.hasAttribute('data-language')) {
    MonCardsI18n.save(target.value);
    if (App.state) await run('settings.language', { language: target.value }, { quiet: true });
    location.reload();
    return;
  }
  if (target.id === 'cardListDeck') { App.cardList.deck = target.value; App.cardList.limit = CARD_PAGE; updateCardList(); }
  if (target.id === 'cardRarity') { App.cardFilter.rarity = target.value; render(); }
  if (target.id === 'cardCategory') { App.cardFilter.category = target.value; render(); }
  if (target.id === 'cardElement') { App.cardFilter.element = target.value; render(); }
  // Com outra ação em andamento, run() ignora o pedido: redesenha para a caixa não ficar marcada à toa.
  if ((target.dataset.active || target.id === 'duplicatePolicy') && App.busy) { render(); return; }
  if (target.dataset.active) { await run('monster.setActive', { instanceId: target.dataset.active, active: target.checked }); }
  if (target.id === 'duplicatePolicy') { if (await run('settings.duplicatePolicy', { policy: target.value })) toast('Preferência salva.'); }
});

// Seletor de tempo: os eventos ficam no document para o arraste sobreviver a um render().
let dialPointer = null;
document.addEventListener('pointerdown', event => {
  if (dialPointer !== null || event.button || !event.target.closest?.('.dial-hit')) return;
  event.preventDefault();
  dialPointer = event.pointerId;
  dragStudyDial(event, true);
});
document.addEventListener('pointermove', event => { if (event.pointerId === dialPointer) dragStudyDial(event); });
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, event => { if (event.pointerId === dialPointer) dialPointer = null; });
}

document.addEventListener('input', event => {
  const input = event.target;
  if (input.id === 'studyMinutes') { setStudyMinutes(input.value); return; }
  if (input.id === 'username' && input.value !== input.value.toLowerCase()) {
    // O nome de usuário é sempre minúsculo; mostra isso enquanto a pessoa digita, sem mover o cursor.
    const { selectionStart, selectionEnd } = input;
    input.value = input.value.toLowerCase();
    try { input.setSelectionRange(selectionStart, selectionEnd); } catch {}
    return;
  }
  if (event.target.id !== 'cardSearch') return;
  App.cardList.query = event.target.value;
  App.cardList.limit = CARD_PAGE;
  updateCardList();
});

document.addEventListener('submit', async event => {
  const form = event.target;
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(form));
  const submit = form.querySelector('button:not([type="button"])');
  const withButton = async task => {
    if (submit) submit.disabled = true;
    try { await task(); } catch (error) { toast(error.message); } finally { if (submit && document.body.contains(submit)) submit.disabled = false; }
  };

  if (form.id === 'loginForm') {
    if (submit) submit.disabled = true;
    try {
      await Backend.auth.signIn(fields.email.trim(), fields.password);
      App.pendingEmail = null;
    } catch (error) {
      if (error.code === 'email_not_confirmed') { App.pendingEmail = fields.email.trim(); App.authNotice = error.message; render(); }
      else toast(error.message);
    } finally {
      if (submit && document.body.contains(submit)) submit.disabled = false;
    }
    return;
  }
  if (form.id === 'signupForm') {
    if (fields.password !== fields.password2) return toast('As senhas não são iguais.');
    return withButton(async () => {
      const { needsConfirmation } = await Backend.auth.signUp(fields.email.trim(), fields.password);
      if (needsConfirmation) {
        App.authView = 'login';
        App.pendingEmail = fields.email.trim();
        App.authNotice = 'Conta criada! Enviamos um e-mail de confirmação: toque no link (pode ser em qualquer aparelho). Não chegou em alguns minutos? Veja o spam.';
        render();
      }
    });
  }
  if (form.id === 'forgotForm') {
    return withButton(async () => {
      await Backend.auth.requestPasswordReset(fields.email.trim());
      App.authView = 'login';
      App.authNotice = 'Se houver uma conta com este e-mail, você receberá um link para criar uma nova senha.';
      render();
    });
  }
  if (form.id === 'newPasswordForm' || form.id === 'passwordForm') {
    return withButton(async () => {
      await Backend.auth.updatePassword(fields.password);
      const wasRecovery = App.recovery;
      App.recovery = false;
      toast('Senha atualizada.');
      if (wasRecovery && App.session && !App.state) await enterGame(App.session);
      else render();
    });
  }
  if (form.id === 'onboardingForm') {
    await run('player.bootstrap', {
      username: fields.username.trim().toLowerCase(),
      displayName: fields.displayName.trim(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
    });
    if (App.state) {
      App.loadingUser = null;
      await enterGame(App.session);
      toast('Perfil criado! Bem-vindo ao MonCards.');
    }
    return;
  }
  if (form.id === 'renameForm') {
    const result = await run('player.rename', { displayName: fields.displayName });
    if (result) { App.profile.display_name = result.displayName; toast('Nome atualizado.'); render(); }
    return;
  }
  if (form.id === 'editDeckForm' || form.id === 'editCardForm') {
    const id = form.dataset.id;
    return withButton(async () => {
      if (form.id === 'editDeckForm') {
        const deck = App.decks.find(item => item.id === id);
        if (!deck) throw new Error('Este baralho não existe mais.');
        Object.assign(deck, await Backend.decks.update(id, { name: fields.name.trim(), category: normalizeCategory(fields.category) }));
      } else {
        const card = App.flashcards.find(item => item.id === id);
        if (!card) throw new Error('Este cartão não existe mais.');
        Object.assign(card, await Backend.flashcards.update(id, { deck_id: fields.deckId, front: fields.front.trim(), back: fields.back.trim() }));
      }
      App.editing = null;
      toast('Alterações salvas.');
      render();
    });
  }
  if (form.id === 'deckForm') {
    return withButton(async () => {
      App.decks.push(await Backend.decks.create({ name: fields.name.trim(), category: fields.category }));
      toast('Baralho criado.');
      $('#deckForm')?.reset();
      render();
    });
  }
  if (form.id === 'cardForm') {
    return withButton(async () => {
      App.flashcards.push(await Backend.flashcards.create({ deck_id: fields.deckId, front: fields.front.trim(), back: fields.back.trim() }));
      toast('Cartão adicionado.');
      // Limpa só o texto: o baralho escolhido continua, para adicionar vários cartões seguidos.
      for (const id of ['#cardFront', '#cardBack']) { const field = $(id); if (field) field.value = ''; }
      render();
      $('#cardFront')?.focus();
    });
  }
  battleSubmit(form, fields);
  devToolsSubmit(form, fields);
});

document.addEventListener('visibilitychange', () => {
  StudyWakeLock.sync();
  if (document.visibilityState === 'visible') {
    refreshPlayer();
    Notices.check({ force: true }).catch(() => {});
  }
});
window.addEventListener('focus', () => refreshPlayer());
// Imagens do jogo (monstros, cartas, elementos) que falharem tentam de novo sozinhas: uma falha
// passageira de rede ou da atualização do site não pode deixar a arena ou a carta sem a arte.
const IMAGE_RETRY_DELAYS = [500, 1500, 4000];
document.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  if (image.matches('[data-monster-illustration]')) image.closest('.monster-card-illustration')?.classList.add('image-missing');
  const source = image.dataset.retrySource || image.getAttribute('src') || '';
  if (!source.includes('/Assets/')) return;
  const attempt = Number(image.dataset.retryCount || 0);
  if (attempt >= IMAGE_RETRY_DELAYS.length) return;
  image.dataset.retrySource = source;
  image.dataset.retryCount = String(attempt + 1);
  setTimeout(() => {
    if (image.isConnected) image.src = `${source}${source.includes('?') ? '&' : '?'}tentativa=${attempt + 1}`;
  }, IMAGE_RETRY_DELAYS[attempt]);
}, true);
document.addEventListener('load', event => {
  const image = event.target;
  if (image instanceof HTMLImageElement && image.matches('[data-monster-illustration]')) {
    image.closest('.monster-card-illustration')?.classList.remove('image-missing');
  }
}, true);

// ---------- cabeçalho ----------
// Em telas largas o cabeçalho fica preso no topo e o menu logo abaixo dele (--header-h é a altura
// real, que muda com a área segura do iPhone e com a quebra de linha). No celular só o menu fica
// preso, e as moedas aparecem nele quando o cabeçalho sai da tela.
function setupHeader() {
  const header = document.querySelector('body > header');
  if (!header) return;
  const measure = () => document.documentElement.style.setProperty('--header-h', `${Math.round(header.getBoundingClientRect().height)}px`);
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(header);
  else window.addEventListener('resize', measure);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => document.body.classList.toggle('header-away', !entry.isIntersecting)).observe(header);
  }
}

// ---------- avisos de desafios ----------
// Os avisos com o site fechado ficam em push.js. Aqui, o site confere os desafios de tempos em tempos enquanto está aberto: avisa desafios
// novos e resultados, mostra o número de desafios recebidos no ícone do app (onde o aparelho
// permitir) e, com permissão, mostra uma notificação do sistema quando o site está em segundo plano.
const Notices = {
  seen: new Map(), // id do desafio -> último status visto
  timer: null,
  lastCheck: 0,
  reset(challenges) {
    this.seen = new Map((challenges || []).map(challenge => [challenge.id, challenge.status]));
    this.lastCheck = Date.now();
    this.updateBadge(challenges || []);
  },
  start() {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.check().catch(error => console.warn('MonCards: avisos', error)), 15000);
  },
  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.seen = new Map();
    this.updateBadge([]);
  },
  async check({ force = false } = {}) {
    if (!App.session || !App.state || !Backend) return;
    const interval = document.visibilityState === 'visible' ? 45000 : 180000;
    if (!force && Date.now() - this.lastCheck < interval) return;
    this.lastCheck = Date.now();
    let list;
    try { list = await Backend.challenges.list(); } catch { return; }
    if (!App.session) return;
    const me = myId();
    const news = [];
    for (const challenge of list) {
      const before = this.seen.get(challenge.id);
      if (before === challenge.status) continue;
      if (challenge.status === 'pending' && challenge.opponent_id === me && before === undefined) news.push({ kind: 'incoming', challenge });
      else if (before === 'pending' && challenge.challenger_id === me && challenge.status === 'completed') news.push({ kind: 'result', challenge });
      else if (before === 'pending' && challenge.challenger_id === me && challenge.status === 'declined') news.push({ kind: 'declined', challenge });
    }
    this.seen = new Map(list.map(challenge => [challenge.id, challenge.status]));
    this.updateBadge(list);
    const changed = list.length !== App.challenges.length ||
      list.some((challenge, index) => App.challenges[index]?.id !== challenge.id || App.challenges[index]?.status !== challenge.status);
    App.challenges = list;
    const replaying = typeof Battle !== 'undefined' && Battle.replay;
    // Resultado ou recusa mudam moedas e medalhas: recarrega o jogador (que também redesenha).
    if (news.some(item => item.kind !== 'incoming')) await refreshPlayer({ force: true });
    else if (changed && !replaying) render();
    for (const item of news) this.announce(item);
  },
  message({ kind, challenge }) {
    if (kind === 'incoming') return { title: 'Novo desafio de batalha', body: `${challenge.challenger_name} desafiou você${challenge.bet ? ` (aposta de ${challenge.bet} moedas)` : ''}.` };
    if (kind === 'declined') return { title: 'Desafio recusado', body: `${challenge.opponent_name} recusou seu desafio. A aposta voltou para você.` };
    const outcome = typeof outcomeFor === 'function' ? outcomeFor(challenge).toLowerCase() : 'batalha concluída';
    return { title: 'Resultado de batalha', body: `${challenge.opponent_name} aceitou seu desafio: ${outcome}! Veja o replay na aba Batalha.` };
  },
  announce(item) {
    const { title, body } = this.message(item);
    // Durante a sessão de estudo nada aparece na tela; o desafio fica esperando na aba Batalha.
    if (!studyFocusActive()) toast(body);
    if (document.visibilityState === 'visible' || !('Notification' in window) || Notification.permission !== 'granted') return;
    navigator.serviceWorker?.ready
      .then(registration => registration.showNotification(MonCardsI18n.tr(title), { body: MonCardsI18n.tr(body), tag: item.challenge.id, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: './index.html?secao=batalha' } }))
      .catch(() => {});
  },
  updateBadge(list) {
    const count = list.filter(challenge => challenge.status === 'pending' && challenge.opponent_id === myId() && Date.parse(challenge.expires_at) > Date.now()).length;
    try {
      if (count && navigator.setAppBadge) navigator.setAppBadge(count).catch(() => {});
      else if (!count && navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
    } catch { /* sem suporte a selo no ícone */ }
  }
};

// ---------- atualização do site (service worker) ----------

function initializeServiceWorker() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  navigator.serviceWorker.register('./sw.js').catch(error => console.error('MonCards: service worker não registrado.', error));
  let reloadPending = false;
  const reloadWhenSafe = () => {
    if (!reloadPending) return;
    if (document.activeElement?.matches?.('input:not([readonly]), textarea:not([readonly]), select') || App.busy || App.review.current) return;
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { reloadPending = true; reloadWhenSafe(); });
  // Toque numa notificação com o site já aberto: vai para a seção indicada.
  navigator.serviceWorker.addEventListener('message', event => {
    const { type, section } = event.data || {};
    if (type !== 'moncards-open-section' || !(section in VIEWS) || !App.state) return;
    if (typeof Battle !== 'undefined' && Battle.replay) return;
    App.view = section;
    App.selectedMonster = null;
    if (section === 'batalha') battleOpened();
    if (section === 'ranking') rankingOpened();
    render();
  });
  document.addEventListener('focusout', () => requestAnimationFrame(reloadWhenSafe));
  let lastCheck = 0;
  navigator.serviceWorker.ready.then(registration => {
    const check = () => {
      reloadWhenSafe();
      if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      registration.update().catch(() => {});
    };
    check();
    document.addEventListener('visibilitychange', check);
  });
}

// ---------- início ----------

// O navegador pode juntar uma página antiga guardada com arquivos novos, perder um arquivo na rede ou
// ter uma extensão que bloqueia um deles. Sem esta conferência, o site quebraria no meio, com algo como
// "Ranking is not defined". Módulo → [arquivo, já carregou?], na ordem do index.html.
const MODULES = {
  MonCardsEnglish: ['js/i18n-en.js', () => typeof MonCardsEnglish !== 'undefined'],
  MonCardsI18n: ['js/i18n.js', () => typeof MonCardsI18n !== 'undefined'],
  MonCardsRanking: ['shared/ranking.js', () => typeof MonCardsRanking !== 'undefined'],
  MonCardsNotifications: ['shared/notifications.js', () => typeof MonCardsNotifications !== 'undefined'],
  MonCardsServer: ['shared/game-server.js', () => typeof MonCardsServer !== 'undefined'],
  MonCardsMissions: ['shared/missions.js', () => typeof MonCardsMissions !== 'undefined'],
  MonCardsBackend: ['js/backend.js', () => typeof MonCardsBackend !== 'undefined'],
  PushNotices: ['js/avisos.js', () => typeof PushNotices !== 'undefined'],
  sanctuaryHtml: ['js/sanctuary.js', () => typeof sanctuaryHtml !== 'undefined'],
  Ranking: ['js/ligas.js', () => typeof Ranking !== 'undefined'],
  Battle: ['js/battle.js', () => typeof Battle !== 'undefined'],
  devToolsView: ['js/dev-tools.js', () => typeof devToolsView !== 'undefined']
};
const missingModules = () => Object.keys(MODULES).filter(name => !MODULES[name][1]());

// Substitutos do que não é essencial: o site abre sem essa parte.
const unavailable = name => () => `<section class="panel notice"><p>${esc(name)} não carregou neste navegador. Uma extensão, como um bloqueador de anúncios, pode ter bloqueado o arquivo.</p></section>`;
const FALLBACKS = {
  MonCardsI18n: () => Object.assign(globalThis, { MonCardsI18n: { lang: 'pt', explicit: false, locale: 'pt-BR', tr: String, start: () => {}, save: () => {} } }),
  MonCardsRanking: () => {},
  MonCardsNotifications: () => {},
  PushNotices: () => Object.assign(globalThis, {
    PushNotices: { subscribed: false, sync: async () => {}, disable: async () => {}, panelHtml: unavailable('A parte de notificações') },
    pushClick: async () => false
  }),
  sanctuaryHtml: () => Object.assign(globalThis, { sanctuaryHtml: unavailable('O santuário'), ornamentShopHtml: () => '' }),
  Ranking: () => Object.assign(globalThis, {
    Ranking: { data: {} }, rankingView: unavailable('O ranking'), rankingOpened: () => {}, rankingClick: async () => false
  }),
  devToolsView: () => Object.assign(globalThis, { devToolsView: unavailable('A aba Testes'), devToolsClick: () => {} })
};

// Busca de novo cada arquivo que faltou, por um endereço que nenhum cache conhece, e o executa.
// Devolve os motivos dos que continuam faltando.
async function loadMissingModules() {
  const problems = [];
  for (const name of missingModules()) {
    const file = MODULES[name][0];
    let reason = '';
    try {
      const response = await fetch(`./${file}?novo=${Date.now()}`, { cache: 'reload' });
      if (!response.ok) throw new Error(`resposta ${response.status}`);
      const script = document.createElement('script');
      const onError = event => { reason = event.message; };
      window.addEventListener('error', onError);
      script.textContent = await response.text();
      document.head.append(script);
      window.removeEventListener('error', onError);
    } catch (error) {
      reason = error.message;
    }
    if (MODULES[name][1]()) continue;
    problems.push(`${file} (${reason || 'não executou'})`);
    FALLBACKS[name]?.();
  }
  if (problems.length) console.warn(`MonCards: arquivos que não carregaram: ${problems.join(', ')}`);
  return problems;
}

async function loadCatalogs() {
  const names = ['monsters', 'cards', 'elements', 'combat_rules', 'abilities', 'battle_effects', 'discovery', 'card_layout', 'missions'];
  const [monsters, cards, elements, rules, abilities, battleEffects, discovery, layout, missions] = await Promise.all(names.map(async name => {
    const response = await fetch(`./data/${name}.json`);
    if (!response.ok) throw Error(`Falha ao carregar data/${name}.json`);
    return response.json();
  }));
  const root = document.documentElement.style;
  root.setProperty('--monster-art-size', `${layout.monsterCard.imageSize}px`);
  root.setProperty('--monster-image-fit', layout.monsterCard.imageFit);
  root.setProperty('--monster-image-position', layout.monsterCard.imagePosition);
  return { monsters: monsters.monsters, cards: cards.cards, elements, rules, abilities: abilities.abilities, battleEffects, discovery, missions };
}

(async function boot() {
  if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  // Antes de tudo: mesmo se algo falhar abaixo, a versão nova do site consegue se instalar.
  initializeServiceWorker();
  const problems = await loadMissingModules();
  MonCardsI18n.start();
  if (['MonCardsServer', 'MonCardsMissions', 'MonCardsBackend', 'Battle'].some(name => !MODULES[name][1]())) {
    renderMessage(`Não foi possível carregar todos os arquivos do MonCards: ${problems.join(', ')}. Verifique sua conexão e se alguma extensão do navegador está bloqueando o site.`, true);
    return;
  }
  setupHeader();
  MonCardsMonsterCard.fitCardText(document);
  try {
    C = await loadCatalogs();
  } catch (error) {
    renderMessage('Não foi possível carregar o MonCards. Verifique sua conexão e tente novamente.', true);
    return;
  }
  Backend = MonCardsBackend.create(C);
  if (!Backend) {
    renderMessage('O MonCards online está sendo configurado. Volte em breve!');
    return;
  }
  if (Backend.mode === 'local') document.body.dataset.backend = 'local';
  detectLegacySave().then(legacy => { App.legacy = Boolean(legacy); if (legacy && App.view === 'conta' && App.state) render(); }).catch(() => {});

  const params = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  const urlError = params.get('error_description') || hash.get('error_description');
  const cameFromEmail = params.has('code') || hash.has('access_token');
  const tokenHash = params.get('token_hash');
  const linkType = params.get('type');
  // ?secao=batalha (por exemplo, ao tocar numa notificação de desafio) abre direto nessa seção.
  const section = params.get('secao');
  if (section && (section in VIEWS || section in VIEW_ALIASES)) App.view = VIEW_ALIASES[section] || section;

  Backend.auth.onChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { App.recovery = true; App.session = session; render(); return; }
    if (event === 'SIGNED_OUT' || !session) { leaveGame(); return; }
    if (App.recovery) { App.session = session; render(); return; }
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') enterGame(session);
  });

  // Link do e-mail de confirmação ou de nova senha: vale em qualquer aparelho e já entra na conta.
  if (tokenHash && ['email', 'signup', 'recovery'].includes(linkType)) {
    if (linkType === 'recovery') App.recovery = true;
    renderMessage(linkType === 'recovery' ? 'Verificando o link…' : 'Confirmando seu e-mail…');
    try {
      await Backend.auth.verifyEmailLink(tokenHash, linkType);
      if (linkType !== 'recovery') toast('E-mail confirmado. Bem-vindo ao MonCards!');
    } catch (error) {
      App.recovery = false;
      App.authNotice = error.message;
    }
  }

  let session = null;
  try {
    session = await Backend.auth.session();
  } catch (error) {
    App.authNotice = error.message;
  }
  if (urlError) App.authNotice = `O link não pôde ser usado: ${urlError}`;
  else if (cameFromEmail && !session) App.authNotice = 'Seu e-mail foi confirmado. Entre com seu e-mail e senha.';
  if (params.has('code') || tokenHash || params.has('error_description') || section || location.hash) {
    // Tira da barra de endereço só o que veio do link (e-mail ou notificação); o resto fica.
    const clean = new URLSearchParams(location.search);
    for (const key of ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description', 'secao']) clean.delete(key);
    history.replaceState(null, '', location.pathname + (clean.toString() ? `?${clean}` : ''));
  }

  if (session && !App.recovery) await enterGame(session);
  else render();
})();
