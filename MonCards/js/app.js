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
  // Escolha entre MonCards e MonCards2 depois de entrar; toApp2: veio do MonCards2 para fazer login.
  chooseApp: false, toApp2: false,
  authNotice: '',
  recovery: false,
  loadingUser: null,
  busy: false,
  cardFilter: { rarity: 'Todos', category: 'Todos', element: 'Todos' },
  review: { queue: [], current: null, revealed: false, active: false, done: 0 },
  // Baralho escolhido para revisar e o último usado ao criar cartões.
  reviewDeck: '',
  lastDeck: '',
  // Cartas repetidas marcadas para trocar por moedas (instanceId).
  repeatedPicks: new Set(),
  // Parte aberta da Loja (SHOP_TABS) e trechos recolhíveis que a pessoa abriu ou fechou (foldHtml).
  shopTab: 'baus',
  folds: {},
  // Cartas de efeito que acabaram de sair de um baú ou de uma fusão: { title, cards, back }.
  cardReveal: null,
  // Prêmio de sequência recém-ganho, para o aviso na tela: { days, coins, cards, cosmetic, egg }.
  streakReward: null,
  // Convite para o MonCards2, mostrado uma vez por aparelho ao abrir o MonCards.
  app2Notice: false,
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
  batalha: 'Batalha', amigos: 'Amigos', ranking: 'Ranking', historico: 'Histórico', conta: 'Conta'
};
// Seções antigas que mudaram de lugar (links e estados salvos continuam funcionando).
const VIEW_ALIASES = { baus: 'cartas', loja: 'cartas' };

// No celular e no iPad em pé, o menu vira uma barra embaixo com estes grupos; as seções do mesmo grupo
// aparecem num seletor no alto da página, e a Conta abre pelo botão do cabeçalho.
const NAV_GROUPS = [
  { id: 'inicio', icon: 'home', views: ['inicio'] },
  { id: 'estudar', icon: 'book', views: ['estudar', 'baralhos'] },
  { id: 'monstros', icon: 'paw', views: ['monstros'] },
  { id: 'cartas', icon: 'shop', views: ['cartas'] },
  { id: 'batalha', icon: 'swords', views: ['batalha', 'amigos', 'ranking'] }
];
const navGroup = view => NAV_GROUPS.find(group => group.views.includes(view)) || { id: 'conta', views: ['historico', 'conta', 'testes'] };

// ---------- utilidades ----------

// Ícones de traço (24×24), na cor do texto.
const ICONS = {
  home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1Z"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Zm0 0V20"/>',
  paw: '<ellipse cx="7" cy="10" rx="1.7" ry="2.3"/><ellipse cx="10.3" cy="6.3" rx="1.7" ry="2.3"/><ellipse cx="14.7" cy="6.3" rx="1.7" ry="2.3"/><ellipse cx="18" cy="10" rx="1.7" ry="2.3"/><path d="M12.5 11.5c-3 0-5.5 3.2-5.5 5.6 0 1.7 1.3 2.4 2.7 2.1 1-.2 1.8-.6 2.8-.6s1.8.4 2.8.6c1.4.3 2.7-.4 2.7-2.1 0-2.4-2.5-5.6-5.5-5.6Z"/>',
  shop: '<path d="M4 9h16l-1 11H5ZM8.5 9V7.5a3.5 3.5 0 0 1 7 0V9"/>',
  swords: '<path d="M4.5 4.5 15 15M19.5 4.5 9 15M12.5 17.5l5-5M6.5 12.5l5 5M16 16l3.5 3.5M8 16l-3.5 3.5"/>',
  edit: '<path d="M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3"/>',
  trash: '<path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  clock: '<circle cx="12" cy="12.5" r="8"/><path d="M12 8v4.8l3 1.8"/>',
  cards: '<rect x="8" y="4" width="11.5" height="15" rx="2"/><path d="M5 7.5v11A2.5 2.5 0 0 0 7.5 21H15"/>',
  streak: '<path d="M12 3c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.500 2-4.500.3 1.500 1 2.300 2 2.500C10 9 10.500 6 12 3Z"/>',
  check: '<path d="m5.500 12.500 4.200 4.200 8.800-9.400"/>',
  remove: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16.5 10h5"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
// Símbolos do jogo, iguais em todo aparelho: moeda, Brilhos e medalha são artes do dono; a chama e o
// presente, desenhos próprios.
const GAME_ICON_ART = { coin: 'moeda', sparkle: 'brilhos', medal: 'medalha' };
const GAME_ICONS = {
  flame: '<path d="M12.500 1.500c.5 4.500 6.500 7 6.500 13a7 7 0 0 1-14 0c0-3 1.500-5 3-6.500.2 2 .9 3 2 3.500-.3-4 .5-7.500 2.500-10Z" fill="#e4622a"/><path d="M12.300 11c.4 2.200 3 3.200 3 6a3.300 3.300 0 0 1-6.600 0c0-1.400.6-2.300 1.400-3 .2.800.6 1.200 1.100 1.300 0-1.600.3-3 1.100-4.300Z" fill="#ffd15a"/>',
  gift: '<rect x="4" y="11" width="16" height="10.500" rx="1.500" fill="#8a62c9"/><rect x="3" y="7.500" width="18" height="4.500" rx="1.200" fill="#a581de"/><path d="M10.500 7.500h3v14h-3Z" fill="#f7c948"/><path d="M12 7.500C9 7.500 6.500 6.500 7 4.500s4-1.500 5 3c1-4.500 4.500-5 5-3s-2 3-5 3Z" fill="none" stroke="#dca21f" stroke-width="1.700"/>'
};
const gameIcon = name => (GAME_ICON_ART[name]
  ? `<img class="game-icon" src="./Assets/UI/${GAME_ICON_ART[name]}.webp" alt="" width="96" height="96" draggable="false">`
  : `<svg class="game-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${GAME_ICONS[name]}</svg>`);
const iconButton = (name, label, attributes) => `<button class="btn alt icon-button${name === 'trash' ? ' is-danger' : ''}" type="button" title="${label}" aria-label="${label}" ${attributes}>${icon(name)}</button>`;
// O que cada número do cabeçalho significa (aparece ao tocar nele).
const WALLET_HELP = {
  coin: 'Moedas: vêm do estudo e das missões e compram baús e ovos.',
  sparkle: 'Brilhos: vêm do estudo e das missões. Compram enfeites, que dão um pouco mais de XP aos seus monstros.',
  medal: 'Medalhas: você ganha ao disputar desafios com outros jogadores.'
};
const initialOf = name => ([...String(name || '').trim()][0] || '?').toLocaleUpperCase('pt-BR');

// Trecho recolhível. O estado fica em App.folds, porque o render() refaz a tela.
function foldHtml(id, title, body, { kind = '', open = false } = {}) {
  return `<details class="fold ${kind}" data-fold="${id}" ${App.folds[id] ?? open ? 'open' : ''}><summary>${title}</summary><div class="fold-body">${body}</div></details>`;
}

// Data curta, sem segundos; o ano só aparece quando não é o atual.
function shortDateTime(value) {
  const date = new Date(value);
  const year = date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
  return date.toLocaleString(MonCardsI18n.locale, { day: '2-digit', month: '2-digit', ...year, hour: '2-digit', minute: '2-digit' });
}

// Janela de confirmação do próprio site. A primeira frase (até o "?") vira o título.
function askConfirm(message, { ok = 'Confirmar', danger = false } = {}) {
  if (typeof HTMLDialogElement !== 'function' || !HTMLDialogElement.prototype.showModal) return Promise.resolve(confirm(message));
  const text = message.split('\n').filter(Boolean).map(MonCardsI18n.tr).join('\n');
  const cut = text.indexOf('?') + 1 || text.length;
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ask-dialog';
    dialog.setAttribute('aria-labelledby', 'askTitle');
    dialog.innerHTML = `<h2 id="askTitle" translate="no">${esc(text.slice(0, cut))}</h2>
      ${text.slice(cut).split('\n').map(line => line.trim()).filter(Boolean).map(line => `<p translate="no">${esc(line)}</p>`).join('')}
      <div class="row"><button class="btn alt" type="button" data-ask="no">Cancelar</button><button class="btn ${danger ? 'danger' : ''}" type="button" data-ask="yes">${ok}</button></div>`;
    let answer = false;
    // O clique e as teclas não chegam ao resto da página (Esc fecharia também a carta aberta atrás).
    dialog.addEventListener('click', event => {
      event.stopPropagation();
      const choice = event.target.closest('[data-ask]')?.dataset.ask;
      if (!choice && event.target !== dialog) return;
      answer = choice === 'yes';
      dialog.close();
    });
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => { dialog.remove(); resolve(answer); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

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
  // Sessão já encerrada neste aparelho, ainda sem a resposta do servidor (EndedStudy).
  if (EndedStudy.saved && state?.activeStudySession?.id === EndedStudy.saved.sessionId) state = { ...state, activeStudySession: null };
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
// Os estágios de evolução estão desligados (engine.js): com um só, o nome dele não aparece.
const hasStages = () => MonCardsEngine.evolutionStages.length > 1;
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
const studyFocusActive = () => Boolean(App.session && App.profile && App.state?.activeStudySession && !App.recovery);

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

// Boneco de treino de madeira (arte do dono). Só ele balança: a arte do monstro nunca é deformada.
const TRAINING_DUMMY = '<img src="./Assets/UI/boneco-treino.webp" alt="" draggable="false" decoding="async">';

function trainingHtml() {
  const active = App.state.monsters.filter(monster => monster.active);
  if (!active.length) return '<p class="training-empty">Ative monstros na aba Monstros: na próxima sessão, eles treinam aqui enquanto você estuda.</p>';
  const names = active.map(monster => def(speciesOf(monster))?.name).filter(Boolean);
  const label = `${names.join(', ')} ${names.length > 1 ? 'treinam' : 'treina'} com bonecos de madeira enquanto você estuda`;
  return `<div class="training" role="img" aria-label="${esc(label)}">${active.map((monster, index) => safeHtml('um monstro treinando', () =>
    `<div class="trainer" style="--train-delay:${(-1.4 * index).toFixed(1)}s">
      <span class="trainer-art"><img class="${def(monster.id)?.facing === 'right' ? '' : 'is-mirrored'}" src="${esc(monsterImage(monster))}" alt="" draggable="false" decoding="async"></span>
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
  if (clock.total && !clock.remaining) finishStudy({ auto: true });
}

// Sessão encerrada neste aparelho e ainda não confirmada pelo servidor (sem conexão). Fica guardada, com os minutos
// estudados, até a conexão voltar, mesmo que o site seja fechado.
const EndedStudy = {
  KEY: 'moncards-estudo-encerrado', saved: null, sending: false, result: null, error: null,
  load() {
    this.saved = null;
    try {
      const item = JSON.parse(localStorage.getItem(this.KEY));
      if (item && item.user === myId() && typeof item.sessionId === 'string' && Number.isSafeInteger(item.minutes)) this.saved = item;
    } catch { /* sem armazenamento: vale só enquanto a página estiver aberta */ }
  },
  save(item) {
    this.saved = item;
    try { localStorage.setItem(this.KEY, JSON.stringify(item)); } catch { /* navegação privada */ }
  },
  // Devolve true quando não há mais nada guardado; `result` traz os prêmios.
  // Na primeira tentativa, na hora de encerrar, quem mede o tempo é o servidor; depois, valem os minutos guardados.
  async send({ now = false } = {}) {
    if (!this.saved || this.sending) return !this.saved;
    this.sending = true;
    this.result = null;
    this.error = null;
    const { sessionId, minutes, informed } = this.saved;
    try {
      const response = await Backend.act('study.finish', now ? { sessionId, ...(informed ? { minutes } : {}) } : { sessionId, minutes, late: true });
      this.save(null);
      this.result = response.result;
      receiveState(response);
    } catch (error) {
      this.error = error;
      if (['network', 'server', 'conflict', 'unauthorized', 'no_profile'].includes(error.code)) return false;
      // Já tinha terminado (a resposta se perdeu ou foi em outro aparelho): busca como ficou.
      this.save(null);
      await refreshPlayer({ force: true });
    } finally {
      this.sending = false;
    }
    return true;
  },
  // A conexão voltou: guarda o tempo e mostra os prêmios, sem tirar a pessoa da seção em que está.
  async retry() {
    if (!this.saved || this.sending || App.busy || !App.state || navigator.onLine === false) return;
    const complete = this.saved.complete;
    if (!await this.send()) return;
    if (this.result) {
      showStudyResult(this.result, complete);
      toast('Seu tempo de estudo foi registrado.');
    } else App.studySummary = null;
    if (!(typeof Battle !== 'undefined' && Battle.replay)) render();
  }
};

function showStudyResult(result, complete) {
  App.studySummary = { ...result.reward, milestone: result.milestone, complete };
  App.streakReward = result.milestone || null;
}

// Pedido que ficou sem resposta: quando a conexão volta, busca como o jogo ficou no servidor.
async function reconnect() {
  if (!App.state || App.busy || navigator.onLine === false) return;
  if (EndedStudy.saved) await EndedStudy.retry();
  else if (App.stale) await refreshPlayer({ force: true });
}
window.addEventListener('online', () => {
  // A página nem chegou a abrir por falta de conexão: tenta de novo sozinha.
  if (App.offlineScreen) { location.reload(); return; }
  App.stale = true;
  reconnect();
});
setInterval(reconnect, 10000);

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
    const ok = await askConfirm(`Encerrar a sessão agora? Ainda faltam ${formatClock(clock.remaining)}.\n\nVocê recebe pelo tempo que já estudou: os prêmios saem a cada ${ECON.study.blockMinutes} minutos completos no dia.`, { ok: 'Encerrar sessão' });
    // A contagem pode ter chegado a zero com a pergunta aberta: nesse caso a sessão já terminou.
    if (!ok || App.finishingStudy || App.state?.activeStudySession?.id !== session.id) return;
  }
  if (App.busy) return;
  App.finishingStudy = true;
  App.busy = true;
  document.body.classList.add('busy');
  try {
    // Encerrar funciona mesmo sem conexão: o tempo fica guardado no aparelho e entra depois.
    const end = studyClock(session);
    const complete = Boolean(end.total) && !end.remaining;
    const minutes = payload.minutes ?? Math.floor((end.total ? Math.min(end.elapsed, end.total) : end.elapsed) / 60);
    EndedStudy.save({ user: myId(), sessionId: session.id, minutes, informed: payload.minutes !== undefined, complete });
    const sent = await EndedStudy.send({ now: true });
    if (EndedStudy.error?.code === 'unauthorized') { toast(EndedStudy.error.message); await Backend.auth.signOut(); return; }
    if (App.state?.activeStudySession?.id === session.id) App.state = { ...App.state, activeStudySession: null };
    if (!sent) App.studySummary = { saved: true, elapsedMinutes: minutes, complete };
    else if (EndedStudy.result) showStudyResult(EndedStudy.result, complete);
    App.view = 'estudar';
  } finally {
    App.finishingStudy = false;
    App.busy = false;
    document.body.classList.remove('busy');
    render();
  }
  window.scrollTo({ top: 0 });
}

function studySummaryHtml() {
  const summary = App.studySummary;
  if (!summary) return '';
  if (summary.saved) {
    return `<section class="panel study-summary" role="status"><h2>${summary.complete ? 'Sessão concluída!' : 'Sessão encerrada'}</h2>
    <p><b>${formatDuration(summary.elapsedMinutes)} de estudo</b></p>
    <p>Você está sem conexão. Este tempo ficou guardado neste aparelho, e os prêmios entram assim que a internet voltar.</p>
    <button class="btn" type="button" data-dismiss-summary>OK</button></section>`;
  }
  const study = ECON.study;
  const gains = [summary.xp ? `+${summary.xp} XP` : '', summary.coins ? `+${summary.coins} moedas` : '', summary.brilhos ? `+${summary.brilhos} Brilhos` : ''].filter(Boolean).join(' · ');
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
    ${summary.sanctuaryXp ? `<p class="muted">Bônus do santuário: +${summary.sanctuaryXp} XP para cada monstro ativo.</p>` : ''}
    ${note ? `<p class="muted">${note}</p>` : ''}
    ${summary.milestone ? `<p><b>Marco de ${summary.milestone.days} dias de sequência alcançado!</b></p>` : ''}
    <button class="btn" type="button" data-dismiss-summary>OK</button></section>`;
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
  if (active.length < ECON.battle.minTeam || active.length > ECON.maxActiveMonsters) {
    return ECON.battle.minTeam < ECON.maxActiveMonsters
      ? 'Ative pelo menos dois monstros na aba Monstros para desafiar ou aceitar desafios.'
      : 'Ative exatamente três monstros na aba Monstros para desafiar ou aceitar desafios.';
  }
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
      stage: hasStages() ? stageOf(monster) : null,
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
      <span class="effect-card-backdrop" aria-hidden="true"><img src="./Assets/${esc(card.image)}" alt="" loading="lazy" decoding="async"></span>
      <div class="effect-card-head"><h3>${esc(title)}</h3><span class="effect-card-gems" aria-hidden="true">${'<i></i>'.repeat(EFFECT_GEMS[card.rarity] || 1)}</span></div>
      <div class="effect-card-art"><img src="./Assets/${esc(card.image)}" alt="" width="800" height="640" loading="lazy" decoding="async">${count > 1 ? `<b class="effect-card-count" aria-label="${count} cópias">×${count}</b>` : ''}</div>
      <span class="effect-card-rarity">${esc(card.rarity)}</span>
      <div class="effect-card-bonus">${esc(bonusText(card))}</div>
      <p>${universal ? 'Serve em qualquer monstro' : `Só para monstros de ${esc(card.compatibility)}`}</p>
    </div>
    ${action}</article>`;
}

// ---------- ações no servidor ----------

// Uma resposta atrasada não pode apagar uma mudança mais nova.
function receiveState({ state, version }) {
  if (!state || (App.version && version < App.version)) return;
  setState(state);
  App.version = version;
}

async function run(action, payload = {}, { quiet = false } = {}) {
  if (App.busy) return null;
  App.busy = true;
  document.body.classList.add('busy');
  try {
    // Um estudo encerrado sem conexão entra antes de qualquer outra ação.
    if (EndedStudy.saved) {
      const { complete } = EndedStudy.saved;
      if (!await EndedStudy.send()) throw EndedStudy.error || Object.assign(new Error('Aguarde um instante e tente de novo.'), { code: 'wait' });
      if (EndedStudy.result) showStudyResult(EndedStudy.result, complete);
      else if (App.studySummary?.saved) App.studySummary = null;
    }
    const response = await Backend.act(action, payload);
    receiveState(response);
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
    // Sem resposta, o servidor pode ter feito o pedido: a tela é atualizada quando a conexão voltar.
    if (error.code === 'network') App.stale = true;
    else if (error.code !== 'wait') await refreshPlayer({ force: true });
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
    if (App.session?.user.id !== player.profile.user_id) return;
    App.profile = player.profile;
    receiveState(player);
    App.stale = false;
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
  const ctx = MonCardsServer.makeContext({ now: Date.now(), catalogs: C }, state.timeZone);
  if (!MonCardsGame.pendingStreakEggs(state, ctx).length) return;
  const result = await run('rewards.sync', {});
  if (result?.eggs?.length) { App.streakReward = { egg: result.eggs[0] }; render(); }
}

const APP2_URL = '../MonCards2/index.html';

async function enterGame(session) {
  if (App.loadingUser === session.user.id) return;
  App.loadingUser = session.user.id;
  App.session = session;
  EndedStudy.load();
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
      resetFriends();
      loadFriends();
      openFriendLink();
      Ranking.data = {};
      if (App.view === 'ranking') rankingOpened();
      // Ajustes de entrada: se um falhar, o jogador entra do mesmo jeito.
      for (const step of [syncTimeZone, syncLanguage, claimStreakEggs, () => PushNotices.sync()]) {
        try { await step(); } catch (error) { console.error('MonCards: um ajuste de entrada falhou.', error); }
      }
    } else {
      App.profile = null;
      App.state = null;
    }
    if (App.toApp2 && App.chooseApp && App.state) { location.replace(APP2_URL); return; }
    // Quem está na tela de escolha já vê o MonCards2 ali.
    if (App.chooseApp) app2NoticeSeen();
    else if (App.state && !wasApp2NoticeSeen()) App.app2Notice = true;
    if (EndedStudy.saved && App.state && !App.studySummary) App.studySummary = { saved: true, elapsedMinutes: EndedStudy.saved.minutes, complete: EndedStudy.saved.complete };
    render();
    startTimerTick();
    Notices.start();
    EndedStudy.retry();
  } catch (error) {
    App.loadingUser = null;
    App.offlineScreen = error.code === 'network';
    renderMessage(`Não foi possível carregar seu perfil: ${error.message}`, true);
  }
}

function leaveGame() {
  if (typeof Battle !== 'undefined' && Battle.replay) closeReplay();
  Object.assign(App, {
    session: null, profile: null, state: null, version: null, stale: false, decks: [], flashcards: [], challenges: [],
    activity: null, view: 'inicio', authView: 'login', loadingUser: null, selectedMonster: null, evolutions: [],
    review: { queue: [], current: null, revealed: false, active: false, done: 0 },
    studySummary: null, activityLimit: 0, reviewDeck: '', lastDeck: '', shopTab: 'baus', folds: {}, cardReveal: null, streakReward: null, app2Notice: false,
    cardList: { query: '', deck: '', limit: 50 }, editing: null
  });
  clearInterval(App.timerTick);
  Notices.stop();
  resetFriends();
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
        <label class="check"><input type="checkbox" name="privacy" required> <span>Li e aceito a <a href="${privacyPage()}" target="_blank" rel="noopener">Política de Privacidade</a>.</span></label>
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
  return `<section class="auth-card panel">${friendLinkNotice()}${notice}${views[App.authView] || views.login}<div class="auth-language">${languageSelect('authLanguage')}</div></section>`;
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

// Mesma conta e mesmos amigos nos dois apps; o progresso de cada um é separado.
function chooseAppScreen() {
  return `<section class="choose-app"><h1>Por onde você quer começar?</h1><div class="choose-app-grid">
    <button class="choose-app-card" type="button" data-app="1"><img src="./Assets/Backgrounds/santuario.webp" alt=""><span><b translate="no">MonCards</b><small>Estude com cronômetro e flashcards, cuide do santuário e batalhe com outros jogadores.</small></span></button>
    <a class="choose-app-card" href="${APP2_URL}"><img src="../MonCards2/art/capa.webp" alt=""><span><b translate="no">MonCards2</b><small>Foque para ganhar energia e avance por um mapa de lutas, baús e ovos.</small></span></a></div>
    <p>A conta e os amigos são os mesmos. O progresso de cada um é separado, e você pode trocar quando quiser.</p></section>`;
}
// O convite só conta como visto quando a pessoa responde: se o site recarregar sozinho antes, ele volta.
const APP2_NOTICE_KEY = 'moncards-app2-aviso';
function wasApp2NoticeSeen() {
  try { return localStorage.getItem(APP2_NOTICE_KEY) === '1'; } catch { return true; }
}
function app2NoticeSeen() {
  App.app2Notice = false;
  try { localStorage.setItem(APP2_NOTICE_KEY, '1'); } catch { /* sem armazenamento, o convite não aparece */ }
}
function app2NoticeDialog() {
  return `<div class="monster-reveal-backdrop"><section class="monster-reveal-dialog app2-notice" role="dialog" aria-modal="true" aria-labelledby="app2NoticeTitle" aria-describedby="app2NoticeText">
    <img src="../MonCards2/art/capa.webp" alt="">
    <h2 class="monster-reveal-heading" id="app2NoticeTitle">Conheça o MonCards2!</h2>
    <div id="app2NoticeText"><p>Foque para ganhar energia e avance por um mapa de lutas, baús e ovos.</p>
    <p class="muted">A conta e os amigos são os mesmos. O progresso de cada um é separado, e você pode trocar quando quiser.</p></div>
    <a class="btn gold btn-block" href="${APP2_URL}" data-app2-open>Abrir o MonCards2</a>
    <button class="btn alt btn-block" type="button" data-dismiss-app2>Continuar no MonCards</button></section></div>`;
}
const app2CardHtml = () => `<a class="app2-card" href="${APP2_URL}"><img src="../MonCards2/art/capa.webp" alt=""><span><b translate="no">MonCards2</b><small>Um mapa de aventuras movido pelo seu foco</small></span><strong>Jogar</strong></a>`;

// ---------- telas do jogo ----------

// ---------- missões e sequência (Início) ----------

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

const MISSION_ICONS = { studyMinutes: 'clock', studyDays: 'clock', reviews: 'cards', languageWords: 'cards', battles: 'swords', streak: 'streak' };

// Para onde a missão leva ao ser tocada.
function missionTarget(metric) {
  if (metric === 'battles') return 'batalha';
  if (!['reviews', 'languageWords'].includes(metric)) return 'estudar';
  return App.flashcards.length ? 'estudar' : 'baralhos';
}

const missionChestImage = type => `<img class="mission-chest" src="./Assets/Chests/${esc(type)}.webp" alt="" decoding="async">`;

function missionHtml(mission, ctx) {
  const prize = MonCardsMissions.rewardOf(mission, ECON);
  const progress = MonCardsMissions.progress(mission, App.state, ctx);
  const percent = Math.round(progress.value / progress.target * 100);
  const until = mission.period === 'daily' ? 'só hoje' : `até ${shortDate(mission.end)}`;
  return `<li><button class="mission${progress.done ? ' is-done' : ''}" type="button" data-view="${missionTarget(mission.metric)}">
    <span class="mission-icon">${icon(progress.done ? 'check' : MISSION_ICONS[mission.metric] || 'clock')}</span>
    <span class="mission-body"><b>${esc(mission.title)}</b>
      <span class="bar" aria-hidden="true"><i style="width:${percent}%"></i></span>
      <span class="mission-facts"><small>${progress.done ? 'Concluída!' : esc(missionProgressText(mission, progress))}</small><small>${until}</small></span></span>
    <span class="mission-prize" role="img" aria-label="${prize.chest ? `${prize.coins} moedas, ${prize.brilhos} Brilhos e um baú` : `${prize.coins} moedas e ${prize.brilhos} Brilhos`}"><span>+${prize.coins} ${gameIcon('coin')}</span><span>+${prize.brilhos} ${gameIcon('sparkle')}</span>${prize.chest ? missionChestImage(prize.chest) : ''}</span></button></li>`;
}

// À vista ficam as missões do dia e a mais perto do fim; as outras ficam recolhidas.
function missionsHtml() {
  const ctx = missionContext();
  const list = Object.values(MonCardsMissions.activeMissions(C.missions, ctx.today)).flat();
  const claims = MonCardsMissions.claimable(C.missions, App.state, ctx, ECON);
  const ready = claims.length;
  const sum = key => claims.reduce((total, item) => total + item[key], 0);
  const chests = claims.filter(item => item.chest);
  if (!list.length && !ready) return '';
  const share = mission => {
    const { value, target, done } = MonCardsMissions.progress(mission, App.state, ctx);
    return done ? -1 : value / target;
  };
  const longer = list.filter(mission => mission.period !== 'daily').sort((a, b) => share(b) - share(a));
  const shown = [...list.filter(mission => mission.period === 'daily'), ...longer.slice(0, 1)];
  const rest = longer.slice(1);
  const rows = missions => `<ul class="mission-list">${missions.map(mission => safeHtml('uma missão', () => missionHtml(mission, ctx), '')).join('')}</ul>`;
  return `<section class="missions" aria-labelledby="missionsTitle"><h2 id="missionsTitle">Missões</h2>
    ${ready ? `<div class="mission-ready"><p>${claims.length === 1 ? 'Missão concluída:' : 'Missões concluídas:'}</p><ul>${claims.map(({ mission }) => `<li>${esc(mission.title)}</li>`).join('')}</ul>
      <button class="btn gold mission-claim" type="button" id="claimMissions"><span>Receber</span><span class="price">+${sum('coins')} ${gameIcon('coin')}</span><span class="price">+${sum('brilhos')} ${gameIcon('sparkle')}</span>${chests.map(item => missionChestImage(item.chest)).join('')}</button></div>` : ''}
    ${shown.length ? rows(shown) : ''}
    ${rest.length ? foldHtml('missions-more', rest.length === 1 ? 'Mais 1 missão' : `Mais ${rest.length} missões`, rows(rest)) : ''}</section>`;
}

// Próximos marcos da sequência. O marco com ovo que o jogador ainda não ganhou aparece como
// "Recompensa misteriosa". A contagem de dias e o que falta hoje ficam só na cena do topo.
function streakHtml() {
  const today = playerToday();
  const timeline = MonCardsMissions.streakTimeline(App.state, ECON, { today, yesterday: MonCardsServer.previousDate(today), count: 3 });
  return `<section class="streak-box" aria-labelledby="streakTitle"><h2 id="streakTitle">Prêmios da sequência</h2>
    <ol class="streak-timeline">${timeline.upcoming.map((milestone, index) => `<li class="${index === 0 ? 'is-next' : ''}${milestone.mystery ? ' is-mystery' : ''}">
      <span class="streak-dot" aria-hidden="true">${milestone.mystery ? gameIcon('gift') : ''}</span>
      <div><b>${milestone.days} dias</b> · ${esc(milestone.label)}${index === 0 ? `<br><small>${milestone.remaining === 1 ? 'falta 1 dia' : `faltam ${milestone.remaining} dias`}</small>` : ''}</div></li>`).join('')}</ol></section>`;
}

// ---------- cena da equipe (topo do Início) ----------

const xpToLevel = monster => Math.max(0, MonCardsEngine.xpForNext(monster.level) - monster.xp);

// Quem aparece maior na frente da cena (só neste aparelho e enquanto o site está aberto).
function homeTeam() {
  const active = App.state.monsters.filter(monster => monster.active && def(speciesOf(monster)));
  const lead = Math.max(0, active.findIndex(monster => monster.instanceId === App.homeLead));
  return { active, lead };
}

const monsterName = monster => def(speciesOf(monster)).name;
const leadLabel = (monster, front) => front ? `${monsterName(monster)}: ver a carta` : `${monsterName(monster)}: pôr na frente`;

function leadTitleHtml(monster) {
  const top = monster.level >= ECON.maxLevel;
  const percent = top ? 100 : Math.max(0, Math.min(100, monster.xp / MonCardsEngine.xpForNext(monster.level) * 100));
  return `<div class="hm-title"><h1>${esc(monsterName(monster))}</h1><p><span>Nível ${Number(monster.level)}</span><br><span>${top ? 'Nível máximo' : `Faltam ${xpToLevel(monster)} XP`}</span></p></div>
    <div class="hm-xp" aria-hidden="true"><i style="width:${percent}%"></i></div>`;
}

// Troca o monstro da frente sem refazer a tela, para eles deslizarem até o novo lugar.
function setHomeLead(id) {
  App.homeLead = id;
  const { active, lead } = homeTeam();
  if (!active.length) return;
  active.forEach((monster, index) => {
    for (const button of document.querySelectorAll(`[data-home-monster][data-monster-select="${CSS.escape(monster.instanceId)}"]`)) {
      button.setAttribute('aria-label', leadLabel(monster, index === lead));
      if (button.matches('.hm-mon')) button.dataset.p = (index - lead + active.length) % active.length;
      else button.setAttribute('aria-pressed', index === lead);
    }
  });
  $('#homeLead').innerHTML = leadTitleHtml(active[lead]);
}

// Minutos de hoje numa barra só, com a marca de onde a sequência fica garantida.
function sceneDayHtml(daily) {
  const { dailyLimitMinutes, streakMinutes } = ECON.study;
  const minutes = Number(daily.generalMinutes) || 0;
  const today = playerToday();
  const { current, studiedToday } = MonCardsMissions.streakTimeline(App.state, ECON, { today, yesterday: MonCardsServer.previousDate(today), count: 1 });
  const missing = Math.max(0, streakMinutes - minutes);
  const status = studiedToday || !missing ? 'Hoje já está garantido.'
    : current ? `Faltam ${missing} min hoje para manter.` : `Faltam ${missing} min hoje para começar.`;
  const words = App.decks.some(deck => normalizeCategory(deck.category) === 'Idioma');
  const facts = [`${minutes} de ${dailyLimitMinutes} min`, `${daily.generalXp + daily.languageXp} XP`,
    words ? `${daily.languageWords.length} de ${ECON.language.dailyWords} palavras` : ''].filter(Boolean);
  return `<div class="scene-day">
    <p class="scene-streak">${gameIcon('flame')}<b>${current ? plural(current, 'dia seguido', 'dias seguidos') : 'Sequência'}</b> <span>${status}</span></p>
    <div class="bar scene-day-bar" aria-hidden="true" style="--mark:${streakMinutes / dailyLimitMinutes * 100}%"><i style="width:${Math.min(100, minutes / dailyLimitMinutes * 100)}%"></i></div>
    <p class="scene-facts"><span>Hoje:</span> ${facts.map(fact => `<span>${fact}</span>`).join(' ')}</p></div>`;
}

// A equipe ativa: um monstro maior na frente e os outros atrás. Um toque troca quem está na frente;
// tocar de novo em quem já está na frente abre a carta dele.
function teamSceneHtml() {
  const { active, lead } = homeTeam();
  if (!active.length) return '<section class="hm-stage is-empty" aria-label="Sua equipe"></section><div class="hm-title"><h1>Sua equipe está vazia</h1></div>';
  return `<section class="hm-stage" aria-label="Sua equipe" data-count="${active.length}">${active.map((monster, index) => safeHtml('um monstro da equipe', () => {
    // O atraso sai do relógio: um novo desenho da tela não reinicia o movimento.
    const elapsed = ((Date.now() / 1000 + index * 1.1) % 3.2).toFixed(2);
    return `<button class="hm-mon" type="button" data-home-monster data-monster-select="${esc(monster.instanceId)}" data-p="${(index - lead + active.length) % active.length}" style="--elapsed:-${elapsed}s" aria-label="${esc(leadLabel(monster, index === lead))}"><img src="${esc(monsterImage(monster))}" alt="" draggable="false" decoding="async"></button>`;
  }, '')).join('')}</section>
    <div id="homeLead">${leadTitleHtml(active[lead])}</div>
    ${active.length > 1 ? `<div class="hm-squad">${active.map((monster, index) => safeHtml('um monstro da equipe', () => `<button class="hm-card" type="button" data-home-monster data-monster-select="${esc(monster.instanceId)}" aria-pressed="${index === lead}" aria-label="${esc(leadLabel(monster, index === lead))}">
      <img src="${esc(MonCardsMonsterCard.cardImageFor(def(speciesOf(monster)), stageOf(monster)?.id, monster.variant))}" alt="" draggable="false" decoding="async"><span>${esc(monsterName(monster))}</span><small>Nível ${Number(monster.level)}</small></button>`, '')).join('')}</div>` : ''}`;
}

// O dia, os botões principais e a frase que explica o treino.
function homeActionsHtml(isNew) {
  const { blockMinutes, xpPerBlock } = ECON.study;
  const { active } = homeTeam();
  const due = dueCards().length;
  const battle = active.length >= ECON.battle.minTeam
    ? '<button class="btn alt" type="button" data-view="batalha">Batalhar</button>'
    : '<button class="btn alt" type="button" data-view="monstros">Montar equipe</button>';
  return `${isNew ? (active.length ? `<p class="hm-hello">Conheça ${esc(monsterName(active[0]))}, seu primeiro monstro</p>` : '') : safeHtml('o progresso de hoje', () => sceneDayHtml(dailyView()), '')}
    <div class="scene-actions"><button class="btn scene-study" type="button" data-view="estudar">${isNew ? 'Fazer a primeira sessão' : 'Começar a estudar'}</button>
      ${due ? `<button class="btn alt" type="button" data-review-due>${due === 1 ? 'Revisar 1 flashcard' : `Revisar ${due} flashcards`}</button>` : ''}${isNew ? '' : battle}</div>
    <p class="scene-lead">${active.length ? `Cada ${blockMinutes} minutos de estudo dão ${xpPerBlock} XP a cada monstro da equipe.` : 'Escolha até três monstros para treinar enquanto você estuda.'}</p>`;
}

// Conta nova: o ciclo do jogo em três frases, no lugar dos números zerados.
function firstStepsHtml() {
  const { blockMinutes, coinsPerBlock } = ECON.study;
  const steps = [
    ['clock', 'Estude', `A cada ${blockMinutes} minutos, você também ganha ${coinsPerBlock} moedas.`],
    ['shop', 'Abra ovos e baús', `Um ovo custa ${C.discovery.eggs.basic.price} moedas e traz um monstro surpresa.`],
    ['swords', 'Batalhe', ECON.battle.minTeam < ECON.maxActiveMonsters ? 'Com dois ou três monstros na equipe, você enfrenta outros jogadores.' : 'Com três monstros na equipe, você enfrenta outros jogadores.']
  ];
  return `<section class="panel first-steps" aria-labelledby="firstStepsTitle"><h2 id="firstStepsTitle">Como o jogo funciona</h2>
    <ol>${steps.map(([name, title, text]) => `<li>${icon(name)}<div><b>${title}</b><p>${text}</p></div></li>`).join('')}</ol></section>`;
}

// Presente temporário (economy.gift): some depois de recebido ou quando for encerrado.
function giftHtml() {
  const gift = MonCardsGame.pendingGift(App.state);
  return gift ? `<div class="panel notice notice-action"><b>Resgate suas ${gift.coins} moedas</b> <button class="btn gold" type="button" id="claimGift">Resgatar</button></div>` : '';
}

function homeView() {
  const incoming = App.challenges.filter(c => c.status === 'pending' && c.opponent_id === myId()).length;
  const isNew = !App.state.totalMinutes && !App.state.totalXp && App.state.monsters.length === 1;
  const side = safeHtml('as missões', missionsHtml, '') + (isNew ? '' : safeHtml('a sequência', streakHtml, ''));
  const notice = incoming ? `<div class="panel notice notice-action"><b>${incoming === 1 ? 'Você tem 1 desafio de batalha aguardando.' : `Você tem ${incoming} desafios de batalha aguardando.`}</b> <button class="btn" data-view="batalha">Ver desafios</button></div>` : '';
  return `<div class="hm"><div class="hm-left">${safeHtml('a equipe', teamSceneHtml, '<div class="hm-stage is-empty"></div>')}</div>
    <div class="hm-right"><div class="hm-day">${safeHtml('o presente', giftHtml, '')}${notice}${safeHtml('os botões do Início', () => homeActionsHtml(isNew), '<button class="btn btn-block" type="button" data-view="estudar">Começar a estudar</button>')}
      ${isNew ? safeHtml('os primeiros passos', firstStepsHtml, '') : ''}${app2CardHtml()}</div>
    ${side ? `<aside class="home-side" aria-label="${isNew ? 'Missões' : 'Missões e sequência'}">${side}</aside>` : ''}</div></div>`;
}

const RATINGS = [['again', 'Novamente', 'warn'], ['hard', 'Difícil', 'alt'], ['good', 'Bom', ''], ['easy', 'Fácil', '']];

function reviewPanel() {
  const review = App.review;
  if (review.active && review.current) {
    const left = review.queue.length + 1;
    const total = review.done + left;
    const { front, back } = review.current;
    return `<div class="panel review-panel"><div class="panel-heading"><h2>Cartão ${review.done + 1} de ${total}</h2><button class="link" type="button" data-end-review>Encerrar revisão</button></div>
      <div class="bar" role="progressbar" aria-label="Progresso da revisão" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${review.done}"><i style="width:${Math.round(review.done / total * 100)}%"></i></div>
      <button class="flash" type="button" id="flashCard" aria-live="polite" translate="no">${review.revealed ? `<span class="flash-front">${esc(front)}</span><span>${esc(back)}</span>` : `<span>${esc(front)}</span>`}</button>
      <p class="muted review-hint">${review.revealed ? 'Como foi? "Novamente" mostra o cartão de novo no fim desta revisão.' : 'Toque no cartão para ver a resposta.'}</p>
      <div class="rating-grid" ${review.revealed ? '' : 'hidden'}>${RATINGS.map(([id, label, kind]) => `<button class="btn ${kind}" data-rate="${id}">${label}</button>`).join('')}</div></div>`;
  }
  if (!App.flashcards.length) {
    return `<div class="panel"><h2>Flashcards</h2><p>Crie um baralho com perguntas e respostas para revisar aqui.</p>
      <button class="btn" data-view="baralhos">Criar baralho</button></div>`;
  }
  const deck = App.decks.some(item => item.id === App.reviewDeck) ? App.reviewDeck : '';
  const due = dueCards(deck).length;
  const status = due ? (due === 1 ? '1 cartão para revisar agora.' : `${due} cartões para revisar agora.`)
    : review.active ? 'Sessão concluída. Nenhum cartão pendente.' : 'Nenhum cartão para revisar agora. Eles voltam no dia certo.';
  return `<div class="panel"><h2>Flashcards</h2>
    <label for="reviewDeck">Baralho</label>
    <select id="reviewDeck"><option value="">Todos os baralhos</option>${deckOptions(deck)}</select>
    <p class="muted" role="status">${status}</p>
    <button class="btn btn-block" id="startReview" ${due ? '' : 'disabled'}>Iniciar revisão</button></div>`;
}

function studyView() {
  const study = ECON.study;
  // Com uma revisão em andamento, ela vem primeiro (no celular, no alto da tela).
  const reviewing = App.review.active && App.review.current;
  return `<h1>Estudar</h1>${safeHtml('o resumo da sessão', studySummaryHtml, '')}<div class="two">${reviewing ? reviewPanel() : ''}
    <div class="panel study-start"><h2>Estudo geral</h2>
      <p class="muted">Ganhe ${study.xpPerBlock} XP e ${study.coinsPerBlock} moedas a cada ${study.blockMinutes} minutos de estudo. Até ${study.dailyLimitMinutes} minutos por dia.</p>
      ${studyDialHtml()}
      <button class="btn study-go" id="timerStart" type="button">Começar a estudar</button>
      ${foldHtml('study-help', 'Como funciona', '<p class="muted">Durante a sessão, a tela mostra só a contagem regressiva e seus monstros treinando; as outras seções voltam quando ela terminar. O tempo é medido pelo servidor: você pode fechar o site e voltar depois, inclusive em outro aparelho.</p>')}
    </div>${reviewing ? '' : reviewPanel()}</div>`;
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
  const due = dueCards(deck.id).length;
  const total = counts.get(deck.id) || 0;
  return `<article class="panel deck-card"><div class="deck-info"><h3 translate="no">${esc(deck.name)}</h3>
    <small>${esc(deck.category)} · ${total === 1 ? '1 cartão' : `${total} cartões`}</small>${due ? `<small class="deck-due">${due} para revisar</small>` : ''}</div>
    <div class="item-actions"><button class="btn" data-study-deck="${esc(deck.id)}" ${due ? '' : 'disabled'}>Estudar</button>${iconButton('edit', 'Editar baralho', `data-edit-deck="${esc(deck.id)}"`)}${iconButton('trash', 'Excluir baralho', `data-delete-deck="${esc(deck.id)}"`)}</div>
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
  return `<div class="list-row card-row"><div class="card-row-text" translate="no"><b>${esc(card.front)}</b><span>${esc(card.back)}</span><small>${esc(deckNames.get(card.deck_id) || '')}</small></div>
    <div class="item-actions">${iconButton('edit', 'Editar cartão', `data-edit-card="${esc(card.id)}"`)}${iconButton('trash', 'Excluir cartão', `data-delete-card="${esc(card.id)}"`)}</div></div>`;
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
  const summary = matches.length !== total ? `${matches.length} de ${total} cartões` : total === 1 ? '1 cartão' : `${total} cartões`;
  const rest = matches.length - Math.min(matches.length, limit);
  return `<p class="muted" role="status">${summary}</p>
    ${shown.map(card => safeHtml('um cartão', () => cardRowHtml(card, deckNames), '')).join('') || `<p>${total ? 'Nenhum cartão encontrado.' : 'Nenhum cartão cadastrado.'}</p>`}
    ${rest > 0 ? `<button class="btn alt btn-block" type="button" data-more-cards>Mostrar mais ${Math.min(rest, CARD_PAGE)} (${rest} restantes)</button>` : ''}`;
}

function updateCardList() {
  const box = $('#cardList');
  if (box) box.innerHTML = safeHtml('a lista de cartões', cardListHtml, '<small>Não foi possível mostrar os cartões agora.</small>');
}

function decksView() {
  const counts = new Map();
  for (const card of App.flashcards) counts.set(card.deck_id, (counts.get(card.deck_id) || 0) + 1);
  if (App.cardList.deck && !App.decks.some(deck => deck.id === App.cardList.deck)) App.cardList.deck = '';
  const deckForm = `<form id="deckForm">
      <label for="deckName">Nome</label><input id="deckName" name="name" required maxlength="60">
      <label for="deckCategory">Categoria</label><select id="deckCategory" name="category">${categoryOptions()}</select>
      <p class="muted">Baralhos de Idioma rendem ${ECON.language.xpPerWord} XP e ${ECON.language.coinsPerWord} moedas por palavra revisada (até ${ECON.language.dailyWords} por dia).</p>
      <button class="btn btn-block">Criar baralho</button></form>`;
  const cardForm = `<form id="cardForm">
      <label for="cardDeck">Baralho</label><select id="cardDeck" name="deckId" required>${deckOptions(App.lastDeck)}</select>
      <label for="cardFront">Frente / termo</label><textarea id="cardFront" name="front" required maxlength="500" rows="2"></textarea>
      <label for="cardBack">Verso / resposta</label><textarea id="cardBack" name="back" required maxlength="2000" rows="2"></textarea>
      <button class="btn btn-block">Adicionar cartão</button></form>`;
  return `<h1>Baralhos e cartões</h1><div class="create-grid">
    ${foldHtml('deck-form', 'Novo baralho', deckForm, { kind: 'panel form-fold', open: !App.decks.length })}
    ${App.decks.length ? foldHtml('card-form', 'Novo cartão', cardForm, { kind: 'panel form-fold' }) : ''}
  </div>
  ${App.decks.length ? `<div class="deck-grid">${App.decks.map(deck => safeHtml('um baralho', () => deckHtml(deck, counts), '')).join('')}</div>` : '<p class="panel">Nenhum baralho cadastrado.</p>'}
  ${App.flashcards.length ? `<div class="panel"><h2>Gerenciar cartões</h2>
    <div class="card-search">
      <div><label for="cardSearch">Buscar</label><input id="cardSearch" type="search" value="${esc(App.cardList.query)}" placeholder="Frente ou verso" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <div><label for="cardListDeck">Baralho</label><select id="cardListDeck"><option value="">Todos</option>${deckOptions(App.cardList.deck)}</select></div>
    </div>
    <div id="cardList">${cardListHtml()}</div></div>` : ''}`;
}

function evolutionHint(monster) {
  const next = MonCardsEngine.nextStage(monster.level);
  const current = stageOf(monster);
  return next
    ? `Estágio ${esc(current.name)} · evolui para ${esc(next.name)} no nível ${next.minLevel}`
    : `Estágio ${esc(current.name)} · evolução completa`;
}

// Barra de XP, espaços de carta e evolução (na coleção e na carta ampliada).
function monsterProgressHtml(monster) {
  const need = MonCardsEngine.xpForNext(monster.level);
  const progress = monster.level >= ECON.maxLevel ? 100 : Math.max(0, Math.min(100, monster.xp / need * 100));
  return `<div class="monster-progression"><div class="bar" role="progressbar" aria-label="Progresso para o próximo nível" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress)}"><i style="width:${progress}%"></i></div>
      <div class="monster-progression-line"><small>${monster.level >= ECON.maxLevel ? 'Nível máximo' : `${monster.xp}/${need} XP`}</small><small>Cartas: ${(monster.equipment || []).length}/${slotsFor(monster.level)}</small></div></div>`;
}

function monsterEntry(monster) {
  return `<div class="monster-collection-entry${monster.active ? ' is-in-team' : ''}">
    <div class="collection-monster-card">${monsterCardHtml(monster, 'small', { selectionId: monster.instanceId })}</div>
    ${monsterProgressHtml(monster)}
    <label class="team-toggle"><input type="checkbox" id="team-${esc(monster.instanceId)}" data-active="${esc(monster.instanceId)}" ${monster.active ? 'checked' : ''}> <span>${monster.active ? 'Na equipe' : 'Pôr na equipe'}</span></label></div>`;
}

// Ovos que não são vendidos (recompensas, como o do marco de 7 dias de sequência).
// Nada aqui pode dizer qual monstro vem dentro: é surpresa até o ovo abrir.
function specialEggsHtml(state) {
  return Object.entries(C.discovery.eggs).filter(([type, egg]) => egg.purchasable === false && (state.eggs?.[type] || 0) > 0).map(([type, egg]) => {
    const arts = eggArts(type).map(art => `<img class="egg-shop-art" src="${esc(art.closed)}" alt="" decoding="async">`).join('');
    return `<div class="shop-row"><span class="egg-shop-arts">${arts}</span>
      <div class="shop-row-info"><h3>${esc(egg.name || 'Ovo especial')}</h3><p>${state.eggs[type] > 1 ? `Você tem ${state.eggs[type]} ovos para abrir.` : 'Traz um monstro surpresa.'}</p></div>
      <div class="shop-row-actions"><button class="btn gold" data-open-egg="${esc(type)}" ${state.pendingDiscovery ? 'disabled' : ''}>Abrir ovo</button></div></div>`;
  }).join('');
}

// Ovos à venda (na Loja).
function eggShopHtml() {
  const state = App.state;
  const egg = C.discovery.eggs.basic;
  const owned = state.eggs.basic || 0;
  return `<div class="panel egg-shop"><h2>Ovos</h2>
      <div class="shop-row"><img class="egg-shop-art" src="${esc(eggImage('basic'))}" alt="" width="96" height="112" decoding="async">
        <div class="shop-row-info"><h3>Ovo básico</h3><p>${owned ? (owned === 1 ? 'Você tem 1 ovo para abrir.' : `Você tem ${owned} ovos para abrir.`) : 'Traz um monstro surpresa.'}</p>${missingCoins(egg.price)}</div>
        <div class="shop-row-actions${owned ? ' is-double' : ''}">${owned ? `<button class="btn gold" data-open-egg="basic" ${state.pendingDiscovery ? 'disabled' : ''}>Abrir ovo</button>` : ''}
          <button class="btn ${owned ? 'alt' : ''}" data-buy-egg="basic" aria-label="Comprar ovo por ${egg.price} moedas" ${state.profile.coins < egg.price ? 'disabled' : ''}><span>Comprar</span> <span class="price">${egg.price} ${gameIcon('coin')}</span></button></div></div>
      ${specialEggsHtml(state)}</div>`;
}

// Cartas de monstro repetidas que a pessoa pode trocar por moedas. O servidor confere tudo de novo
// (monster.sellRepeated): fica sempre uma de cada espécie, e as da equipe não entram.
function repeatedMonsters() {
  const groups = new Map();
  for (const monster of App.state.monsters) groups.set(speciesOf(monster), [...(groups.get(speciesOf(monster)) || []), monster]);
  return [...groups.values()].filter(group => group.length > 1);
}

function repeatedShopHtml() {
  const groups = repeatedMonsters();
  const picked = App.repeatedPicks;
  const free = new Set(groups.flat().filter(monster => !monster.active).map(monster => monster.instanceId));
  for (const id of picked) if (!free.has(id)) picked.delete(id);
  const price = ECON.repeatedMonsterCoins;
  const extra = groups.reduce((sum, group) => sum + group.length - 1, 0);
  const entry = (monster, group) => {
    const id = monster.instanceId;
    const checked = picked.has(id);
    const last = !checked && group.filter(item => !picked.has(item.instanceId)).length === 1;
    const label = monster.active ? 'Na equipe' : last ? 'Fica com você' : checked ? 'Vai trocar' : 'Trocar esta';
    return `<div class="monster-collection-entry${checked ? ' is-picked' : ''}"><div class="collection-monster-card">${monsterCardHtml(monster, 'small', { selectionId: id })}</div>
      <label class="team-toggle"><input type="checkbox" id="repeated-${esc(id)}" data-repeated="${esc(id)}" ${checked ? 'checked' : ''} ${monster.active || last ? 'disabled' : ''}> <span>${label}</span></label></div>`;
  };
  const body = groups.length
    ? `<p class="muted">Escolha as cartas que quer trocar. Cada uma vale ${price} moedas, e você sempre fica com pelo menos uma de cada monstro.</p>
      <div class="monster-collection-grid">${groups.flatMap(group => group.map(monster => safeHtml('uma carta repetida', () => entry(monster, group), ''))).join('')}</div>
      <button class="btn btn-block repeated-sell" type="button" id="sellRepeated" ${picked.size ? '' : 'disabled'}>${picked.size ? `<span>${picked.size === 1 ? 'Trocar 1 carta' : `Trocar ${picked.size} cartas`}</span> <span class="price">${picked.size * price} ${gameIcon('coin')}</span>` : 'Nenhuma carta escolhida'}</button>`
    : '<p class="muted">Você ainda não tem cartas repetidas. Quando um ovo trouxer um monstro que você já tem, ele aparece aqui.</p>';
  return foldHtml('repeated', extra ? `Ver cartas repetidas (${extra})` : 'Ver cartas repetidas', body, { kind: 'panel' });
}

function monstersView() {
  const state = App.state;
  const active = state.monsters.filter(monster => monster.active);
  const problem = teamProblem(state);
  const repeated = active.length >= ECON.battle.minTeam && problem;
  const found = state.discoveryHistory || [];
  return `<h1>Monstros</h1>
    <div class="panel sanctuary-panel"><h2>Santuário (${active.length}/${ECON.maxActiveMonsters})</h2>
      <p class="muted">Sua equipe ativa recebe o XP dos estudos e luta nas batalhas. Toque em um monstro para ver a carta.</p>
      ${MonCardsEconomy.sanctuaryXpPercent(state.profile) ? `<p class="muted">Bônus dos enfeites: <b>+${MonCardsEconomy.sanctuaryXpPercent(state.profile)}%</b> de XP de estudo.</p>` : ''}
      ${repeated ? `<p class="notice" role="status">${esc(problem)}</p>` : ''}
      ${safeHtml('o santuário', sanctuaryHtml, '<p class="muted">Não foi possível mostrar o santuário agora.</p>')}
      <div class="row"><button class="btn gold" data-view="batalha" ${problem ? 'disabled' : ''}>Batalhar com esta equipe</button>
      <button class="btn alt" data-view="cartas" data-shop-tab="enfeites">Enfeitar o santuário</button></div></div>
    <h2>Minha coleção (${state.monsters.length})</h2>
    <div class="monster-collection-grid">${state.monsters.map(monster => safeHtml('um monstro da coleção', () => monsterEntry(monster),
      () => `<div class="monster-collection-entry"><div class="collection-monster-card">${unavailableCardHtml(monster, 'small')}</div></div>`)).join('')}</div>
    ${found.length ? foldHtml('discoveries', 'Histórico de descobertas', `<div class="log">${found.slice(0, 50).map(item => `<p><b>${esc(def(item.speciesId)?.name || item.speciesId)}</b><small>${esc(shortDateTime(item.createdAt))} · ${item.duplicateConverted ? 'duplicata convertida' : 'exemplar recebido'}</small></p>`).join('')}</div>`, { kind: 'panel' }) : ''}`;
}

const SHOP_TABS = { baus: 'Baús e ovos', enfeites: 'Enfeites', cartas: 'Minhas cartas' };

function cardsView() {
  const tab = App.shopTab in SHOP_TABS ? App.shopTab : 'baus';
  const content = {
    baus: () => `${chestsSection()}${safeHtml('os ovos', eggShopHtml, '')}${safeHtml('as cartas repetidas', repeatedShopHtml, '')}`,
    enfeites: () => safeHtml('os enfeites do santuário', ornamentShopHtml, ''),
    cartas: effectCollectionHtml
  }[tab];
  return `<h1>Loja</h1>
    <div class="segmented" role="group" aria-label="Partes da Loja">${Object.entries(SHOP_TABS).map(([id, label]) => `<button type="button" data-shop-tab="${id}" aria-pressed="${id === tab}">${label}</button>`).join('')}</div>
    ${content()}`;
}

function effectCollectionHtml() {
  const filter = App.cardFilter;
  const rarities = ['Todos', 'Bronze', 'Prata', 'Ouro'];
  const categories = ['Todos', ...new Set(C.cards.map(card => card.category))];
  const elements = ['Todos', 'Universal', ...new Set(C.cards.filter(card => card.compatibility !== 'universal').map(card => card.compatibility))];
  const counts = new Map();
  for (const id of App.state.collection) counts.set(id, (counts.get(id) || 0) + 1);
  const canFuse = entry => entry.count >= 3 && entry.card.rarity !== 'Ouro';
  const entries = [...counts.entries()].map(([id, count]) => ({ card: cardDef(id), count })).filter(entry => entry.card &&
    (filter.rarity === 'Todos' || entry.card.rarity === filter.rarity) &&
    (filter.category === 'Todos' || entry.card.category === filter.category) &&
    (filter.element === 'Todos' || (filter.element === 'Universal' ? entry.card.compatibility === 'universal' : entry.card.compatibility === filter.element)))
    // As que podem ser fundidas primeiro; depois, as mais raras.
    .sort((a, b) => canFuse(b) - canFuse(a) || (EFFECT_GEMS[b.card.rarity] || 0) - (EFFECT_GEMS[a.card.rarity] || 0));
  const select = (id, label, values, current) => `<div><label for="${id}">${label}</label><select id="${id}">${values.map(v => `<option value="${esc(v)}" ${current === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>`;
  return `<div class="panel card-filters"><p class="muted">Equipe as cartas tocando em um monstro na aba Monstros. Três cartas iguais viram uma de raridade maior por ${ECON.fusionCost} moedas.</p>
      <div class="filter-row">${select('cardRarity', 'Raridade', rarities, filter.rarity)}${select('cardCategory', 'Categoria', categories, filter.category)}${select('cardElement', 'Elemento', elements, filter.element)}</div></div>
    <div class="effect-card-collection-grid">${entries.map(entry => safeHtml('uma carta de efeito', () => effectCardHtml(entry.card, {
      count: entry.count,
      action: canFuse(entry) ? `<button class="btn gold" data-fuse="${esc(entry.card.id)}" ${App.state.profile.coins < ECON.fusionCost ? 'disabled' : ''}>Fundir 3 iguais</button>` : ''
    }), '')).join('') || '<p class="panel">Nenhuma carta corresponde aos filtros. Abra baús para conseguir cartas.</p>'}</div>`;
}

// Os baús ficam no topo da Loja (id da seção: cartas).
// Quanto falta para comprar (some quando o jogador já tem as moedas).
function missingCoins(price) {
  const missing = price - App.state.profile.coins;
  return missing > 0 ? `<small class="missing-coins">${missing === 1 ? 'Falta 1 moeda' : `Faltam ${missing} moedas`}</small>` : '';
}

function chestsSection() {
  const prices = ECON.chests.prices;
  const chests = [
    ['basico', 'Básico', '1 carta Bronze garantida', 'Baú de madeira'],
    ['intermediario', 'Intermediário', '3 cartas e chance de Prata', 'Baú de prata'],
    ['avancado', 'Avançado', '5 cartas e chance de Prata ou Ouro', 'Baú real']
  ];
  return `<section class="chests-section" aria-label="Baús de cartas"><div class="chest-grid">${chests.map(([id, title, description, name]) => `<article class="chest-card chest-card--${id}">
    <div class="chest-art" aria-hidden="true"><img src="./Assets/Chests/${id}.webp" alt="" width="512" height="512" decoding="async"></div>
    <div class="chest-info"><span class="chest-ribbon">${name}</span><h3>${title}</h3><p>${description}</p>${missingCoins(prices[id])}</div>
    <button class="btn" data-chest="${id}" aria-label="Abrir ${name} por ${prices[id]} moedas" ${App.state.profile.coins < prices[id] ? 'disabled' : ''}><span>Abrir</span> <span class="price">${prices[id]} ${gameIcon('coin')}</span></button>
  </article>`).join('')}</div></section>`;
}

const HISTORY_PAGE = 40;

// Atividades agrupadas por dia, das mais novas para as mais antigas.
// Registros antigos diziam qual monstro vinha no ovo especial (no nome do ovo ou num texto técnico).
const activityTitle = entry => String(entry.title).replace('Ovo do Costantheon', 'Ovo especial');
const activityDetail = entry => (/^\{.*\}$/.test(entry.detail || '') ? '' : entry.detail);

function activityHtml() {
  if (App.activity === null) return '<p>Carregando…</p>';
  if (!App.activity.length) return '<p>Nenhuma atividade registrada.</p>';
  const limit = App.activityLimit || HISTORY_PAGE;
  const days = new Map();
  for (const entry of App.activity.slice(0, limit)) {
    const day = new Date(entry.created_at).toLocaleDateString(MonCardsI18n.locale, { weekday: 'long', day: 'numeric', month: 'long' });
    days.set(day, [...(days.get(day) || []), entry]);
  }
  const rest = App.activity.length - limit;
  return [...days].map(([day, list]) => `<h3 class="log-day" translate="no">${esc(day)}</h3>${list.map(entry => safeHtml('uma atividade', () => `<p><b>${esc(activityTitle(entry))}</b><small>${esc(new Date(entry.created_at).toLocaleTimeString(MonCardsI18n.locale, { hour: '2-digit', minute: '2-digit' }))} · ${esc(activityDetail(entry))}</small></p>`, '')).join('')}`).join('') +
    (rest > 0 ? `<button class="btn alt btn-block" type="button" data-more-history>Mostrar mais ${Math.min(rest, HISTORY_PAGE)} (${rest} restantes)</button>` : '');
}

function historyView() {
  if (App.activity === null) {
    Backend.activity(200).then(rows => { App.activity = rows; if (App.view === 'historico') render(); })
      .catch(error => toast(error.message));
  }
  const total = (label, value) => `<div class="panel stat-tile"><small>${label}</small><div class="metric">${value}</div></div>`;
  return `<h1>Histórico</h1><div class="stat-grid">
    ${total('XP total', App.state.totalXp)}${total('Estudo total', formatDuration(App.state.totalMinutes))}${total('Medalhas', App.state.profile.medals)}
  </div>
  <div class="panel log">${safeHtml('as atividades', activityHtml, '<p>Não foi possível mostrar o histórico agora.</p>')}</div>`;
}

// ---------- progresso do app antigo (somente leitura) ----------
// O app offline anterior guardava o progresso neste navegador (IndexedDB "MonCardsDB" e
// localStorage "moncards-*"). Nada disso é apagado: a Conta oferece baixar uma cópia.

const NEW_SITE_KEYS = /^(moncards-(dev-|invite|lang|push|study-minutes)|sb-)/;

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
  return `<h1>Conta</h1><div class="account-grid">
    <div class="panel"><div class="account-id"><span class="account-avatar" aria-hidden="true" translate="no">${esc(initialOf(App.profile.display_name))}</span>
        <div><h2 translate="no">${esc(App.profile.display_name)}</h2><small translate="no">@${esc(App.profile.username)} · ${esc(App.session.user.email || '—')}</small></div></div>
      <form id="renameForm"><label for="profileName">Nome de exibição</label><div class="field-row"><input id="profileName" name="displayName" maxlength="30" required value="${esc(App.profile.display_name)}"><button class="btn">Salvar</button></div></form>
      <a class="btn alt btn-block" href="${APP2_URL}">Ir para o MonCards2</a>
      <button class="btn alt btn-block" data-sign-out>Sair desta conta</button>
      <p class="muted">Seu progresso fica salvo na conta e pode ser usado em qualquer aparelho.</p></div>
    ${safeHtml('as notificações', () => PushNotices.panelHtml(), '')}
    <div class="panel"><h2>Idioma</h2>${languageSelect('accountLanguage')}
      <p class="muted">Escolha o idioma dos textos do site e das notificações. Seus baralhos e cartões não são traduzidos.</p></div>
    <div class="panel"><h2>Segurança e privacidade</h2>
      ${foldHtml('password', 'Alterar senha', '<form id="passwordForm"><label for="accountPassword">Nova senha (mínimo 8 caracteres)</label><input id="accountPassword" name="password" type="password" minlength="8" autocomplete="new-password" required><button class="btn btn-block">Salvar nova senha</button></form>')}
      ${foldHtml('delete-account', 'Excluir conta', '<p class="muted">Apaga definitivamente seu perfil, monstros, cartas, baralhos, amizades e histórico. Apostas pendentes de outros jogadores são devolvidas.</p><button class="btn danger btn-block" id="deleteAccount">Excluir minha conta</button>')}
      <p class="account-policy"><a href="${privacyPage()}" target="_blank" rel="noopener">Política de Privacidade</a></p></div>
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
    ${equipped.length ? `<h3>Equipadas</h3><div class="equipment-card-grid">${equipped.map((id, slot) => cardDef(id) ? choice(cardDef(id), `data-unequip="${slot}" data-monster="${esc(monster.instanceId)}"`, 'Desequipar') : '').join('')}</div><h3>Disponíveis</h3>` : ''}
    <div class="equipment-card-grid">${available.map(id => choice(cardDef(id), `data-equip="${esc(id)}" data-monster="${esc(monster.instanceId)}" ${equipped.length < slots ? '' : 'disabled'}`, 'Equipar')).join('') || '<p class="panel">Não há cartas compatíveis disponíveis.</p>'}</div>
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
    <p class="muted">Dá um brilho holográfico a esta carta para sempre. É só enfeite: não muda as batalhas. Você tem ${brilhosNow()} Brilhos.</p>
    <button class="btn alt" type="button" data-shine="${esc(monster.instanceId)}" ${brilhosNow() < cost ? 'disabled' : ''}><span>Deixar brilhante</span> <span class="price">${cost} ${gameIcon('sparkle')}</span></button></section>`;
}

// ---------- ovo chocando ----------
// O servidor já sorteou o monstro; isto é só a apresentação: cada toque na tela balança o ovo mais
// forte e abre uma rachadura; no último, ele quebra e, em seguida, aparece a carta de verdade.
// As artes vêm de data/discovery.json (image e imageOpen).
const HATCH_TAPS = 4;
const HATCH_MS = 1900; // do último toque até a carta
// Rachaduras (uma por toque) desenhadas sobre o ovo, em % do quadro da arte.
const HATCH_CRACKS = ['M50 26 45 35 53 42 46 51 52 58', 'M52 58 61 53 66 61 75 56 81 62', 'M52 58 42 63 36 57 27 64 19 60M46 51 38 45 33 49'];
let hatchTimer = null;
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const eggImage = (type, open = false) => {
  const key = open ? 'imageOpen' : 'image';
  return `./Assets/${C.discovery.eggs[type]?.[key] || C.discovery.eggs.basic[key]}`;
};

// O ovo e, se houver, o que choca junto com ele (companion: só aparência, a carta é uma só).
const eggArts = type => {
  const companion = C.discovery.eggs[type]?.companion;
  return [{ closed: eggImage(type), open: eggImage(type, true) },
    ...(companion ? [{ closed: `./Assets/${companion.image}`, open: `./Assets/${companion.imageOpen}` }] : [])];
};

function hatchDialog(type) {
  const arts = eggArts(type);
  const pair = arts.length > 1;
  const cracks = `<svg class="hatch-cracks" viewBox="0 0 100 100" preserveAspectRatio="none">${HATCH_CRACKS.map(path => `<g><path d="${path}"/><path d="${path}"/></g>`).join('')}</svg>`;
  const sparks = Array.from({ length: 10 }, (_, index) => `<i class="hatch-spark" style="--angle:${index * 36}deg"></i>`).join('');
  return `<div class="monster-reveal-backdrop" data-hatch-tap><section class="monster-reveal-dialog hatch-dialog" role="dialog" aria-modal="true" aria-labelledby="hatchTitle">
    <h2 class="monster-reveal-heading" id="hatchTitle">TOQUE PARA ABRIR!</h2>
    <div class="hatch-scene${pair ? ' is-pair' : ''}" data-taps="0"><span class="hatch-rays"></span>
      ${arts.map(art => `<span class="hatch-nest"><img class="hatch-open" src="${esc(art.open)}" alt=""><img class="hatch-egg" src="${esc(art.closed)}" alt="">${cracks}${sparks}<span class="hatch-flash"></span></span>`).join('')}
      <button class="hatch-tap" type="button" data-hatch-tap aria-label="${pair ? 'Tocar nos ovos' : 'Tocar no ovo'}"></button></div>
    <button class="btn alt" type="button" data-skip-hatch>Pular</button></section></div>`;
}

// Um toque em qualquer lugar da tela. Os toques depois do último não fazem nada (a carta já vem).
function tapEgg() {
  const scene = $('.hatch-scene');
  if (!App.hatching || !scene || scene.classList.contains('is-open')) return;
  const taps = Number(scene.dataset.taps) + 1;
  scene.dataset.taps = taps;
  if (taps >= HATCH_TAPS) {
    scene.classList.add('is-open');
    $('#hatchTitle').style.visibility = 'hidden'; // já tocou tudo; o espaço fica, para o ovo não pular
    clearTimeout(hatchTimer);
    hatchTimer = setTimeout(finishHatch, HATCH_MS);
    return;
  }
  const angle = 4 + taps * 3;
  for (const nest of scene.querySelectorAll('.hatch-nest')) {
    nest.animate?.([0, -1, 1, -0.8, 0.8, -0.4, 0].map(turn => ({ transform: `rotate(${turn * angle}deg) scale(${1 + Math.abs(turn) * 0.015 * taps})` })), { duration: 420, easing: 'ease-out' });
    nest.querySelectorAll('.hatch-spark').forEach((spark, index) => spark.animate?.([
      { opacity: 1, transform: `rotate(${index * 36 + taps * 12}deg) translateY(-24px) scale(.7)` },
      { opacity: 0, transform: `rotate(${index * 36 + taps * 12}deg) translateY(-${60 + taps * 18}px) scale(.3)` }
    ], { duration: 480, easing: 'ease-out' }));
  }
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

// Aviso do prêmio de sequência. O ovo é surpresa: nada aqui diz o que vem dentro.
function streakRewardDialog({ days, coins, cards = [], cosmetic, egg }) {
  const arts = egg ? eggArts(egg) : [];
  const names = cards.map(id => cardDef(id)?.name).filter(Boolean);
  return `<div class="monster-reveal-backdrop"><section class="monster-reveal-dialog hatch-dialog streak-reward-dialog" role="dialog" aria-modal="true" aria-labelledby="streakRewardTitle" aria-describedby="streakRewardText">
    <h2 class="monster-reveal-heading" id="streakRewardTitle">PRÊMIO DA SEQUÊNCIA!</h2>
    <div id="streakRewardText">${days ? `<p class="streak-reward-days">${gameIcon('flame')}<b>${days} dias seguidos</b></p>` : ''}
    ${egg ? `<div class="streak-reward-eggs" aria-hidden="true">${arts.map(art => `<img class="hatch-egg" src="${esc(art.closed)}" alt="">`).join('')}</div>
      <p class="monster-reveal-message"><b>Você ganhou um ovo especial!</b></p>` : ''}
    ${coins ? `<p class="monster-reveal-message">+${coins} moedas</p>` : ''}
    ${cosmetic ? `<p class="monster-reveal-message">${esc(MonCardsMissions.cosmeticName(cosmetic))}</p>` : ''}
    ${egg && names.length ? `<p class="muted">Cartas recebidas: ${esc(names.join(', '))}</p>` : ''}</div>
    ${!egg && cards.length ? `<div class="card-reveal-grid" data-count="${cards.length}">${cards.map((id, index) => `<div class="card-reveal-item" style="--order:${index}">${safeHtml('uma carta de efeito', () => effectCardHtml(cardDef(id)), '')}</div>`).join('')}</div>` : ''}
    ${egg ? `<div class="row"><button class="btn gold" type="button" data-open-egg="${esc(egg)}">Abrir agora</button><button class="btn alt" type="button" data-dismiss-streak>Abrir depois</button></div>
      <p class="muted">Se deixar para depois, ele fica guardado na Loja.</p>` : '<button class="btn" type="button" data-dismiss-streak>CONTINUAR</button>'}</section></div>`;
}

// Cartas que saíram do baú ou da fusão.
function cardRevealDialog({ title, cards }) {
  return `<div class="monster-reveal-backdrop"><section class="monster-reveal-dialog card-reveal-dialog" role="dialog" aria-modal="true" aria-labelledby="cardRevealTitle">
    <h2 class="monster-reveal-heading" id="cardRevealTitle">${title}</h2>
    <div class="card-reveal-grid" data-count="${cards.length}">${cards.map((id, index) => `<div class="card-reveal-item" style="--order:${index}">${safeHtml('uma carta de efeito', () => effectCardHtml(cardDef(id)), '')}</div>`).join('')}</div>
    <button class="btn" type="button" data-dismiss-cards>CONTINUAR</button></section></div>`;
}

function showCardReveal(title, cards, back) {
  App.cardReveal = { title, cards, back };
  render();
}

function closeCardReveal() {
  const back = App.cardReveal?.back;
  App.cardReveal = null;
  render();
  if (back) document.querySelector(back)?.focus({ preventScroll: true });
}

function openMonsterCard(element) {
  App.selectedMonster = element.dataset.monsterSelect;
  App.overlayOpener = { id: App.selectedMonster, inSanctuary: element.matches('.sanctuary-monster') };
  render();
}

function renderOverlay() {
  const root = $('#monster-reveal-root');
  const discovery = App.state?.pendingDiscovery;
  const evolution = !discovery ? currentEvolution() : null;
  const streakReward = !discovery && !evolution ? App.streakReward : null;
  const app2 = !discovery && !evolution && !streakReward && App.app2Notice && !studyFocusActive();
  const cards = !discovery && !evolution && !streakReward && !app2 ? App.cardReveal : null;
  const monster = !discovery && !evolution && !streakReward && !app2 && !cards && App.selectedMonster ? App.state?.monsters.find(item => item.instanceId === App.selectedMonster) : null;
  if (!discovery && !evolution && !streakReward && !app2 && !cards && !monster) {
    App.selectedMonster = null;
    if (renderedOverlayKey !== null) {
      root.innerHTML = '';
      document.body.classList.remove('monster-reveal-open');
      renderedOverlayKey = null;
      if (App.overlayOpener) {
        // O mesmo monstro pode estar no santuário e na coleção: o foco volta para o lugar que foi tocado.
        const { id, inSanctuary } = App.overlayOpener;
        const openers = [...document.querySelectorAll(`[data-monster-select="${CSS.escape(id)}"]`)];
        (openers.find(item => item.matches('.sanctuary-monster') === inSanctuary) || openers[0])?.focus({ preventScroll: true });
      }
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
    : streakReward ? `streak:${JSON.stringify(streakReward)}`
    : app2 ? 'app2'
    : cards ? `cards:${cards.cards.join(',')}`
    : `card:${monster.instanceId}:${JSON.stringify([monster.shine, brilhosNow(), monster.equipment, App.state.collection, monster.level, monster.xp, App.state.monsters.length])}`;
  if (key === renderedOverlayKey) return;
  const isNew = !renderedOverlayKey || renderedOverlayKey.split(':')[0] !== key.split(':')[0];
  renderedOverlayKey = key;
  if (discovery && App.hatching) {
    root.innerHTML = hatchDialog(App.hatching.type);
    clearTimeout(hatchTimer);
    requestAnimationFrame(() => root.querySelector('.hatch-tap')?.focus({ preventScroll: true }));
    return;
  }
  if (discovery) {
    const found = discovery.duplicateConverted ? null : App.state.monsters.find(item => item.instanceId === discovery.instanceId);
    const content = discovery.duplicateConverted
      ? `<p class="monster-reveal-message">Espécie repetida convertida em ${ECON.repeatedMonsterCoins} moedas.</p>`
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
  if (streakReward) {
    root.innerHTML = streakRewardDialog(streakReward);
    requestAnimationFrame(() => root.querySelector('.streak-reward-dialog .btn')?.focus({ preventScroll: true }));
    return;
  }
  if (app2) {
    root.innerHTML = app2NoticeDialog();
    requestAnimationFrame(() => root.querySelector('[data-app2-open]')?.focus({ preventScroll: true }));
    return;
  }
  if (cards) {
    root.innerHTML = cardRevealDialog(cards);
    requestAnimationFrame(() => root.querySelector('[data-dismiss-cards]')?.focus());
    return;
  }
  const name = def(speciesOf(monster))?.name || speciesOf(monster);
  root.innerHTML = `<div class="monster-reveal-backdrop monster-card-backdrop" data-close-backdrop>
    <section class="monster-card-modal-dialog equipment-modal-dialog" role="dialog" tabindex="-1" aria-modal="true" aria-label="Carta e equipamentos de ${esc(name)}">
      <div class="equipment-modal-heading"><h2>${esc(name)}</h2><button class="btn alt" type="button" data-close-monster>Fechar</button></div>
      <div class="monster-modal-layout"><div class="monster-modal-card"><div class="monster-reveal-card">${monsterCardHtml(monster, 'large')}</div>
        ${monsterProgressHtml(monster)}${hasStages() ? `<p class="evolution-hint">${evolutionHint(monster)}</p>` : ''}</div>
      <div class="monster-modal-options">${equipmentOptions(monster)}${shineOption(monster)}${feedOptions(monster)}</div></div>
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
  if (event.key === 'Escape' && App.streakReward && !App.state?.pendingDiscovery) { App.streakReward = null; render(); return; }
  if (event.key === 'Escape' && App.app2Notice && $('#app2NoticeTitle')) { app2NoticeSeen(); render(); return; }
  if (event.key === 'Escape' && App.cardReveal && !App.state?.pendingDiscovery) { closeCardReveal(); return; }
  if (event.key === 'Escape' && App.selectedMonster && !App.state?.pendingDiscovery) {
    App.selectedMonster = null;
    render();
    return;
  }
  // Revisão de flashcards no teclado: 1 a 4 respondem (espaço ou Enter já viram o cartão).
  if (/^[1-4]$/.test(event.key) && App.review.revealed && App.view === 'estudar' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.matches?.('input, select, textarea')) {
    document.querySelectorAll('[data-rate]')[Number(event.key) - 1]?.click();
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
  document.body.classList.remove('is-home');
  $('#nav').innerHTML = '';
  renderTabbar();
  $('#app').innerHTML = `<section class="panel notice" role="status"><p>${esc(message)}</p>${retry ? '<button class="btn" id="retryBoot">Tentar novamente</button>' : ''}</section>`;
}

function renderHeader() {
  const wallet = $('#wallet');
  const profile = $('#profileButton');
  if (profile) {
    profile.hidden = !App.state || !App.profile;
    profile.textContent = profile.hidden ? '' : initialOf(App.profile.display_name);
    profile.classList.toggle('active', navGroup(App.view).id === 'conta');
  }
  if (!App.state) { wallet.innerHTML = ''; return; }
  const { coins, medals } = App.state.profile;
  wallet.innerHTML = [['coin', `Moedas: ${coins}`, coins], ['sparkle', `Brilhos: ${brilhosNow()}`, brilhosNow()], ['medal', `Medalhas: ${medals}`, medals]]
    .map(([id, label, value]) => `<button type="button" data-wallet="${id}" aria-label="${label}">${gameIcon(id)}<b>${value}</b></button>`).join('');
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

// Barra de baixo (celular e iPad em pé). Vazia, some pela regra :empty do CSS.
function renderTabbar(group = null, badges = {}) {
  const bar = $('#tabbar');
  if (!bar) return;
  bar.innerHTML = !group ? '' : NAV_GROUPS.map(item => `<button type="button" data-view="${item.id}" ${item.id === group.id ? 'class="active" aria-current="page"' : ''}>${icon(item.icon)}<span>${VIEWS[item.id]}</span>${badges[item.id] ? `<b class="badge" aria-label="${badges[item.id]} pendentes">${badges[item.id]}</b>` : ''}</button>`).join('');
}

function render() {
  renderHeader();
  const app = $('#app');
  const nav = $('#nav');
  if (!Backend) return;
  const focus = studyFocusActive();
  // Logo depois de criar o perfil, o estado chega antes do perfil: a tela de criação fica até o enterGame().
  const waiting = !App.state || !App.profile;
  if (focus || App.recovery || !App.session || waiting) { renderTabbar(); document.body.classList.remove('has-siblings'); }
  document.documentElement.classList.toggle('study-focus-on', focus);
  document.body.classList.remove('is-home');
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
  if (waiting) { nav.innerHTML = ''; paint(app, onboardingScreen(), 'onboarding'); return; }
  if (App.chooseApp) { nav.innerHTML = ''; renderTabbar(); document.body.classList.remove('has-siblings'); paint(app, chooseAppScreen(), 'choose-app'); renderOverlaySafely(); return; }
  const incoming = App.challenges.filter(c => c.status === 'pending' && c.opponent_id === myId()).length;
  const invites = friendRequests().length;
  // A aba "Testes" só existe no modo local (Backend.devTools).
  const views = Backend.devTools ? { ...VIEWS, testes: 'Testes' } : VIEWS;
  if (App.view in VIEW_ALIASES) App.view = VIEW_ALIASES[App.view];
  if (!(App.view in views)) App.view = 'inicio';
  const group = navGroup(App.view);
  const siblings = group.views.filter(id => id in views).length > 1;
  document.body.classList.toggle('has-siblings', siblings);
  nav.classList.toggle('has-siblings', siblings);
  renderTabbar(group, { batalha: incoming + invites });
  nav.innerHTML = Object.entries(views).map(([id, label]) => `<button data-view="${id}" class="${App.view === id ? 'active' : ''}${group.views.includes(id) ? ' is-sibling' : ''}" ${App.view === id ? 'aria-current="page"' : ''}>${label}${id === 'batalha' && incoming ? `<span class="badge" aria-label="${incoming} desafios pendentes">${incoming}</span>` : ''}${id === 'amigos' && invites ? `<span class="badge" aria-label="${invites} convites de amizade">${invites}</span>` : ''}</button>`).join('');
  // Se o menu não couber na largura, ele rola de lado: a aba aberta fica visível.
  if (nav.dataset.shown !== App.view) {
    nav.dataset.shown = App.view;
    const tab = nav.querySelector('.active')?.getBoundingClientRect();
    const box = nav.getBoundingClientRect();
    if (tab) nav.scrollLeft += tab.left + tab.width / 2 - box.left - box.width / 2;
  }
  const pages = { inicio: homeView, estudar: studyView, baralhos: decksView, monstros: monstersView, cartas: cardsView, batalha: battleView, amigos: friendsView, ranking: rankingView, historico: historyView, conta: accountView, testes: devToolsView };
  const focusedId = document.activeElement?.id;
  let selection = null;
  try {
    const focused = document.activeElement;
    if (focused && typeof focused.selectionStart === 'number') selection = [focused.selectionStart, focused.selectionEnd];
  } catch { /* campo sem seleção de texto (ex.: número) */ }
  paint(app, safeHtml(`a seção ${views[App.view]}`, () => (pages[App.view] || homeView)(), sectionErrorHtml), `view:${App.view}`);
  // No Início, a cena vai até o topo da tela, por trás do cabeçalho.
  document.body.classList.toggle('is-home', Boolean(app.querySelector('.hm')));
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
    App.cardReveal = null;
    App.streakReward = null;
    App.app2Notice = false;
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

// Cartões que já podem ser revisados (de um baralho ou de todos).
function dueCards(deckId) {
  const now = Date.now();
  return App.flashcards.filter(card => (!deckId || card.deck_id === deckId) && (!card.due || Date.parse(card.due) <= now));
}

function startReview(deckId) {
  const queue = dueCards(deckId);
  App.reviewDeck = deckId || '';
  App.review = { queue, current: queue.shift() || null, revealed: false, active: true, done: 0 };
  render();
  window.scrollTo({ top: 0 });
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
  else App.review.done++;
  App.review.current = App.review.queue.shift() || null;
  App.review.revealed = false;
  render();
  ($('#flashCard') || $('#reviewDeck'))?.focus({ preventScroll: true });
}

// ---------- eventos ----------

document.addEventListener('click', async event => {
  if (event.target.closest('[data-app2-open]')) { app2NoticeSeen(); return; }
  const target = event.target.closest('button, [data-monster-select], [data-close-backdrop], [data-hatch-tap]');
  if (!target) return;
  if (target.hasAttribute('data-hatch-tap')) { tapEgg(); return; }
  if (target.hasAttribute('data-dismiss-app2')) { app2NoticeSeen(); render(); return; }
  if (target.dataset.app === '1') { App.chooseApp = false; render(); return; }
  if (target.id === 'retryBoot') { location.reload(); return; }
  if (target.matches('[data-close-backdrop]') && event.target !== target) return;
  if (App.busy && target.tagName === 'BUTTON' && !target.matches('[data-view], [data-auth-view]')) return;
  const data = target.dataset;

  if (target.hasAttribute('data-home-monster')) {
    const { active, lead } = homeTeam();
    if (active[lead]?.instanceId === data.monsterSelect) openMonsterCard(target);
    else setHomeLead(data.monsterSelect);
    return;
  }
  if (data.shopTab) {
    App.shopTab = data.shopTab;
    if (!data.view) { render(); $(`[data-shop-tab="${CSS.escape(data.shopTab)}"]`)?.focus({ preventScroll: true }); return; }
  }
  if (data.wallet) { toast(WALLET_HELP[data.wallet]); return; }
  if (data.authView) { App.authView = data.authView; App.authNotice = ''; App.pendingEmail = null; render(); return; }
  if (target.hasAttribute('data-resend-confirmation')) {
    target.disabled = true;
    try { await Backend.auth.resendConfirmation(App.pendingEmail); toast('Se a conta ainda precisa de confirmação, enviamos um novo e-mail. Veja também o spam.'); }
    catch (error) { toast(error.message); target.disabled = false; }
    return;
  }
  if (target.hasAttribute('data-sign-out')) { if (App.state && PushNotices.subscribed) await PushNotices.disable({ quiet: true }); await Backend.auth.signOut(); return; }
  if (data.view) { App.view = data.view; App.selectedMonster = null; App.editing = null; if (data.view === 'historico') { App.activity = null; App.activityLimit = HISTORY_PAGE; } if (data.view === 'batalha') battleOpened(); if (data.view === 'ranking') rankingOpened(); if (data.view === 'amigos') friendsOpened(); render(); window.scrollTo({ top: 0 }); return; }
  if (data.monsterSelect) { openMonsterCard(target); return; }
  if (target.matches('[data-close-backdrop]') || target.hasAttribute('data-close-monster')) { App.selectedMonster = null; render(); return; }
  if (target.hasAttribute('data-dismiss-discovery')) { await run('discovery.dismiss'); return; }
  if (target.hasAttribute('data-dismiss-cards')) { closeCardReveal(); return; }
  if (target.hasAttribute('data-dismiss-evolution')) { App.evolutions.shift(); render(); return; }

  if (target.id === 'flashCard') { App.review.revealed = true; render(); return; }
  if (target.id === 'startReview') { startReview($('#reviewDeck').value); return; }
  if (data.rate) { await rateCurrent(data.rate); return; }
  if (data.studyDeck) { App.view = 'estudar'; startReview(data.studyDeck); return; }
  if (target.hasAttribute('data-review-due')) { App.view = 'estudar'; startReview(''); return; }
  if (target.hasAttribute('data-end-review')) { App.review = { queue: [], current: null, revealed: false, active: false, done: 0 }; render(); return; }
  if (target.hasAttribute('data-more-history')) { App.activityLimit = (App.activityLimit || HISTORY_PAGE) + HISTORY_PAGE; render(); return; }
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
    if (result) showCardReveal(result.cards.length === 1 ? 'CARTA RECEBIDA!' : 'CARTAS RECEBIDAS!', result.cards, `[data-chest="${data.chest}"]`);
    return;
  }
  if (data.fuse) {
    const result = await run('card.fuse', { cardId: data.fuse });
    if (result) showCardReveal('FUSÃO CONCLUÍDA!', [result.cardId], '[data-shop-tab="cartas"]');
    return;
  }
  if (data.equip) { await run('card.equip', { instanceId: data.monster, cardId: data.equip }); return; }
  if (data.unequip !== undefined) { await run('card.unequip', { instanceId: data.monster, slot: Number(data.unequip) }); return; }
  if (data.feedSource) {
    const source = App.state.monsters.find(item => item.instanceId === data.feedSource);
    if (!source) return;
    const xp = MonCardsGame.feedXpOf(source);
    if (!await askConfirm(`Usar esta carta de ${def(speciesOf(source))?.name || speciesOf(source)} (nível ${source.level}) para dar ${xp} XP? Ela vai sumir da sua coleção.`, { ok: 'Usar carta', danger: true })) return;
    const result = await run('monster.feed', { targetId: data.feedTarget, sourceId: data.feedSource });
    if (result) toast(`+${result.xp} XP!`);
    return;
  }
  if (target.id === 'sellRepeated') {
    const picked = App.state.monsters.filter(monster => App.repeatedPicks.has(monster.instanceId));
    if (!picked.length) return;
    const coins = picked.length * ECON.repeatedMonsterCoins;
    const question = picked.length === 1 ? `Trocar 1 carta repetida por ${coins} moedas?` : `Trocar ${picked.length} cartas repetidas por ${coins} moedas?`;
    const notes = ['Elas somem da sua coleção, com o nível e o XP que têm. Não dá para desfazer.',
      picked.some(monster => monster.equipment?.length) ? 'As cartas de efeito equipadas voltam para a sua coleção.' : '',
      picked.some(monster => monster.shine) ? 'Atenção: há carta brilhante entre as escolhidas, e o brilho se perde.' : ''];
    if (!await askConfirm([question, ...notes].filter(Boolean).join('\n'), { ok: 'Trocar', danger: true })) return;
    const result = await run('monster.sellRepeated', { instanceIds: picked.map(monster => monster.instanceId) });
    if (result) { App.repeatedPicks.clear(); render(); toast(`+${result.coins} moedas!`); }
    return;
  }
  if (data.buyEgg) { if (await run('egg.buy', { type: data.buyEgg })) toast('Ovo adicionado.'); return; }
  if (target.hasAttribute('data-dismiss-streak')) { App.streakReward = null; render(); return; }
  if (data.openEgg) {
    App.streakReward = null;
    // Marcado antes do pedido: a carta não pode aparecer antes da animação.
    App.hatching = prefersReducedMotion() ? null : { type: data.openEgg };
    if (!await run('egg.open', { type: data.openEgg })) App.hatching = null;
    return;
  }
  if (target.hasAttribute('data-skip-hatch')) { finishHatch(); return; }
  if (target.id === 'claimMissions') {
    const result = await run('missions.claim');
    if (result?.missions) toast(`+${result.coins} moedas e +${result.brilhos} Brilhos!`);
    if (result?.cards?.length) showCardReveal('CARTAS RECEBIDAS!', result.cards, '[data-view="cartas"]');
    return;
  }
  if (target.id === 'claimGift') {
    const result = await run('gift.claim');
    if (result?.coins) toast(`+${result.coins} moedas!`);
    return;
  }
  if (data.buyOrnament) { if (await run('ornament.buy', { id: data.buyOrnament })) toast('Enfeite colocado no santuário!'); return; }
  if (data.showOrnament) { await run('ornament.show', { id: data.showOrnament, shown: data.shown !== 'true' }); return; }
  if (data.shine) {
    if (!await askConfirm(`Deixar esta carta brilhante por ${ECON.brilhos.shineCost} Brilhos?`)) return;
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
    if (!await askConfirm('Excluir este baralho e todos os seus cartões?', { ok: 'Excluir', danger: true })) return;
    try {
      await Backend.decks.remove(data.deleteDeck);
      App.decks = App.decks.filter(deck => deck.id !== data.deleteDeck);
      App.flashcards = App.flashcards.filter(card => card.deck_id !== data.deleteDeck);
      render();
    } catch (error) { toast(error.message); }
    return;
  }
  if (data.deleteCard) {
    if (!await askConfirm('Excluir este cartão?', { ok: 'Excluir', danger: true })) return;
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
  if (await friendsClick(target, data)) return;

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
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('[data-monster-select]:not(button)')) {
    event.preventDefault();
    openMonsterCard(event.target);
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
  if (target.id === 'reviewDeck') { App.reviewDeck = target.value; App.review.active = false; render(); }
  if (target.id === 'cardListDeck') { App.cardList.deck = target.value; App.cardList.limit = CARD_PAGE; updateCardList(); }
  if (target.id === 'cardRarity') { App.cardFilter.rarity = target.value; render(); }
  if (target.id === 'cardCategory') { App.cardFilter.category = target.value; render(); }
  if (target.id === 'cardElement') { App.cardFilter.element = target.value; render(); }
  // Com outra ação em andamento, run() ignora o pedido: redesenha para a caixa não ficar marcada à toa.
  if (target.dataset.active && App.busy) { render(); return; }
  if (target.dataset.active) { await run('monster.setActive', { instanceId: target.dataset.active, active: target.checked }); }
  if (target.dataset.repeated) {
    App.repeatedPicks[target.checked ? 'add' : 'delete'](target.dataset.repeated);
    render();
  }
});

document.addEventListener('toggle', event => {
  const id = event.target.dataset?.fold;
  if (id && event.target.isConnected) App.folds[id] = event.target.open;
}, true);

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
      App.chooseApp = !App.invited;
      await Backend.auth.signIn(fields.email.trim(), fields.password);
      App.pendingEmail = null;
      App.authNotice = '';
    } catch (error) {
      // Fica escrito na tela, com o botão de reenviar a confirmação; um toast some antes de ser lido.
      if (['email_not_confirmed', 'invalid_credentials'].includes(error.code)) {
        App.pendingEmail = fields.email.trim();
        App.authNotice = error.message;
        render();
        document.querySelector('.auth-card .notice')?.scrollIntoView({ block: 'center' });
      } else toast(error.message);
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
      App.chooseApp = !App.invited;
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
      const deck = await Backend.decks.create({ name: fields.name.trim(), category: fields.category });
      App.decks.push(deck);
      toast('Baralho criado.');
      $('#deckForm')?.reset();
      // O próximo passo é pôr cartões no baralho novo.
      App.lastDeck = deck.id;
      Object.assign(App.folds, { 'deck-form': false, 'card-form': true });
      render();
      $('#cardFront')?.focus();
    });
  }
  if (form.id === 'cardForm') {
    return withButton(async () => {
      App.flashcards.push(await Backend.flashcards.create({ deck_id: fields.deckId, front: fields.front.trim(), back: fields.back.trim() }));
      App.lastDeck = fields.deckId;
      toast('Cartão adicionado.');
      // Limpa só o texto: o baralho escolhido continua, para adicionar vários cartões seguidos.
      for (const id of ['#cardFront', '#cardBack']) { const field = $(id); if (field) field.value = ''; }
      render();
      $('#cardFront')?.focus();
    });
  }
  battleSubmit(form, fields);
  friendsSubmit(form, fields);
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
// O cabeçalho fica preso no topo e, em telas largas, o menu logo abaixo dele (--header-h é a altura
// real, que muda com a área segura do iPhone). No celular e no iPad em pé, o menu é a barra de baixo.
function setupHeader() {
  const header = document.querySelector('body > header');
  if (!header) return;
  // Criados aqui, e não no index.html, para nunca faltarem numa página antiga guardada pelo navegador.
  const profile = Object.assign(document.createElement('button'), { id: 'profileButton', className: 'profile-button', type: 'button', hidden: true });
  profile.dataset.view = 'conta';
  profile.setAttribute('aria-label', 'Conta');
  profile.setAttribute('translate', 'no');
  header.append(profile);
  const bar = Object.assign(document.createElement('div'), { id: 'tabbar' });
  bar.setAttribute('role', 'navigation');
  bar.setAttribute('aria-label', 'Seções principais');
  document.body.append(bar);
  const measure = () => document.documentElement.style.setProperty('--header-h', `${Math.round(header.getBoundingClientRect().height)}px`);
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(header);
  else window.addEventListener('resize', measure);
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
    if (Date.now() - Friends.loadedAt > 180000) loadFriends({ announce: true });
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
  // Na primeira visita, a página acabou de vir da rede: o service worker assume sem precisar recarregar.
  let firstInstall = !navigator.serviceWorker.controller;
  // Recarregar apagaria o cadastro ou o login em andamento e o aviso para confirmar o e-mail.
  const accessInUse = () => (!App.session && App.authNotice)
    || [...document.querySelectorAll('.auth-form input:not([type="checkbox"])')].some(input => input.value);
  const reloadWhenSafe = () => {
    if (!reloadPending) return;
    if (document.activeElement?.matches?.('input:not([readonly]), textarea:not([readonly]), select') || App.busy || App.review.current || accessInUse()) return;
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (firstInstall) { firstInstall = false; return; }
    reloadPending = true;
    reloadWhenSafe();
  });
  // Toque numa notificação com o site já aberto: vai para a seção indicada.
  navigator.serviceWorker.addEventListener('message', event => {
    const { type, section } = event.data || {};
    if (type !== 'moncards-open-section' || !(section in VIEWS) || !App.state) return;
    if (typeof Battle !== 'undefined' && Battle.replay) return;
    App.view = section;
    App.selectedMonster = null;
    if (section === 'batalha') battleOpened();
    if (section === 'ranking') rankingOpened();
    if (section === 'amigos') friendsOpened();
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
  Friends: ['js/amigos.js', () => typeof Friends !== 'undefined'],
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
  Friends: () => Object.assign(globalThis, {
    Friends: { list: [], loadedAt: Infinity }, friendsView: unavailable('A parte de amigos'), friendsBy: () => [], friendRequests: () => [], loadFriends: async () => {},
    resetFriends: () => {}, friendsOpened: () => {}, friendsClick: async () => false, friendsSubmit: async () => {},
    canInvite: () => false, inviteData: () => '', friendRowButton: () => '', saveFriendLink: () => {}, openFriendLink: () => {}, friendLinkNotice: () => ''
  }),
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
  const names = ['monsters', 'cards', 'elements', 'combat_rules', 'abilities', 'battle_effects', 'discovery', 'card_layout', 'missions', 'characters'];
  const [monsters, cards, elements, rules, abilities, battleEffects, discovery, layout, missions, characters] = await Promise.all(names.map(async name => {
    const response = await fetch(`./data/${name}.json`);
    if (!response.ok) throw Error(`Falha ao carregar data/${name}.json`);
    return response.json();
  }));
  const root = document.documentElement.style;
  root.setProperty('--monster-art-size', `${layout.monsterCard.imageSize}px`);
  root.setProperty('--monster-image-fit', layout.monsterCard.imageFit);
  root.setProperty('--monster-image-position', layout.monsterCard.imagePosition);
  return { monsters: monsters.monsters, cards: cards.cards, elements, rules, abilities: abilities.abilities, battleEffects, discovery, missions, characters: characters.characters };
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
    App.offlineScreen = true;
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
  // ?amigo=ana: link de convite de um jogador (js/amigos.js).
  const friendCode = params.get('amigo');
  if (friendCode) saveFriendLink(friendCode);
  // Quem chega por um convite ou por uma notificação vai direto ao que tocou, sem a escolha do app.
  App.invited = Boolean(friendCode || section);
  App.toApp2 = params.get('app') === '2';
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
    // Sem internet, a pessoa continua na conta dela: nada de tela de login.
    if (error.code === 'network') { App.offlineScreen = true; renderMessage(error.message, true); return; }
    App.authNotice = error.message;
  }
  if (urlError) App.authNotice = `O link não pôde ser usado: ${urlError}`;
  else if (cameFromEmail && !session) App.authNotice = 'Seu e-mail foi confirmado. Entre com seu e-mail e senha.';
  if (params.has('code') || tokenHash || params.has('error_description') || section || friendCode !== null || App.toApp2 || location.hash) {
    // Tira da barra de endereço só o que veio do link (e-mail ou notificação); o resto fica.
    const clean = new URLSearchParams(location.search);
    for (const key of ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description', 'secao', 'amigo', 'app']) clean.delete(key);
    history.replaceState(null, '', location.pathname + (clean.toString() ? `?${clean}` : ''));
  }

  // Já estava logado e o MonCards2 mandou de volta: mostra a escolha, para nunca ficar indo e voltando.
  if (session && App.toApp2) { App.toApp2 = false; App.chooseApp = true; }
  if (session && !App.recovery) await enterGame(session);
  else render();
})();
