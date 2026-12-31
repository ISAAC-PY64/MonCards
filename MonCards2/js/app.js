'use strict';

// Telas do MonCards2. Quem decide é o servidor (rules/server.js e rules/game.js); aqui só se mostra o estado e
// se mandam intenções por `act`, que é sempre assíncrono: use `await`.

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const N = MC2Numbers;
const G = MC2Game;
let Net = null;
const App = { social: null, person: null, busy: false, loadedAt: 0, state: null, view: 'focar', world: 'santuario', shop: null, minutes: 30, repeated: new Set(), clockOffset: 0, pending: [], sheet: null, hatch: null, people: [] };
let C = null;

const def = id => C.monsters.find(monster => monster.id === id);
const cardDef = id => C.cards.find(card => card.id === id);
const art = (id, variant) => MonCardsMonsterCard.battleImageFor(def(id), 'jovem', variant);
const ELEMENT_FILES = { Fogo: 'fire', Água: 'water', Natureza: 'nature', Elétrico: 'electric', Terra: 'earth', Gelo: 'ice', Normal: 'normal' };
const elementIcon = element => `<img class="el-icon" src="../MonCards2/art/icones/${ELEMENT_FILES[element]}.webp?v=1" alt="${esc(element)}">`;

const ICONS = {
  send: '<path d="M4 12 20 4l-4.500 16-4-6.500Z"/><path d="M11.500 13.500 20 4"/>',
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
  chat: '<path d="M4 5h16v11H11l-4.500 4V16H4Z"/><path d="M8 9h8M8 12.300h5"/>',
  back: '<path d="M14.500 5 8 12l6.500 7"/>', next: '<path d="m9.500 5 6.500 7-6.500 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  grove: '<path d="M12 21v-7M12 14c-4 0-7-2-7-5.500C5 5.500 8 3 12 3s7 2.500 7 5.500c0 3.500-3 5.500-7 5.500ZM12 17.500l3-2.500M7 21h10"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', turn: '<path d="M19.500 12a7.500 7.500 0 1 1-2.500-5.600M20 3v4.500h-4.500"/>',
  orbit: '<ellipse cx="12" cy="12" rx="9.500" ry="4"/><path d="m14 18.500-2.500-2.500 2.500-2.500"/><circle cx="12" cy="7" r="2.500"/>', door: '<path d="M6 21V4h12v17M3 21h18M14.500 12v1.500"/>', road: '<path d="M8 3 4 21M16 3l4 18M12 4v3M12 10.500v3M12 17v3"/>', erase: '<path d="m4 15 9-10 7 6-8 9H8ZM9 10l7 6M12 20h8"/>',
  box: '<path d="M4 8h16v12H4ZM3 4h18v4H3ZM10 12h4"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', list: '<path d="M10 6.500h10M10 12h10M10 17.500h10M4 6.500l1.300 1.300L7.500 5.300M4 12l1.300 1.300 2.200-2.500M4 17.500l1.300 1.300 2.200-2.500"/>',
  play: '<path d="M8 5.500v13l10.500-6.500Z"/>',
  up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
const BOLT = symbolPic('energia', 'bolt');
const GEM = symbolPic('platina', 'gem');
const FLAME = symbolPic('sequencia', 'flame');
const DUO_FLAME = `<span class="duo-flame">${FLAME}${FLAME}</span>`; // sequência em dupla: duas chamas juntas
const COIN = '<img class="coin" src="./Assets/UI/moeda.webp" alt="">';

// ---------- relógio, estado e ações ----------

// Relógio do servidor: a diferença para o do aparelho é medida a cada resposta.
const nowMs = () => Date.now() + App.clockOffset;
const context = () => ({ now: nowMs(), ...G.daysIn(nowMs(), App.state?.timeZone) });

// Manda uma intenção ao servidor e devolve o resultado, ou null se foi recusada. Uma de cada vez:
// toques repetidos enquanto a resposta não chega são ignorados.
async function act(action, payload = {}) {
  // O último pedido ficou sem resposta: antes de outro, vê como o jogo ficou no servidor (uma luta pode ter começado).
  if (App.stale && App.state && !App.busy && action !== 'fight.finish') { try { await reload(); App.stale = false; } catch { toast('Sem conexão. Tente de novo.'); return null; } }
  // Uma luta que ficou aberta vem antes de tudo, e sempre na tela: ela nunca termina sem a pessoa ver.
  if (App.state?.fight && !G.DURING_FIGHT.has(action)) { if (!Battle.stage && !App.busy) { resumeFight(true); toast('Sua luta ainda não terminou.'); } return null; }
  const answer = await ask(() => Net.act(action, payload));
  return answer ? answer.result || {} : null;
}

// `onError`: mostra a mensagem perto de onde a pessoa está; sem ele, ou sem conexão, ela sai no aviso.
async function ask(request, onError = null) {
  if (App.busy) return null;
  App.busy = true;
  const slow = setTimeout(() => document.body.classList.add('is-busy'), 250);
  try {
    // Um foco encerrado sem conexão entra antes de qualquer outra ação.
    if (ended.saved && !await sendEnded()) throw ended.error || Object.assign(new Error('Aguarde um instante e tente de novo.'), { code: 'wait' });
    const answer = await request();
    receive(answer);
    return answer;
  } catch (error) {
    if (['unauthorized', 'no_profile'].includes(error.code)) { location.replace(MC2Net.LOGIN); return null; }
    // Sem resposta, o servidor pode ter feito o pedido: a tela é atualizada quando a conexão voltar.
    if (error.code === 'network') App.stale = true;
    else if (error.code !== 'wait') await reload().catch(() => {});
    if (!error.code) console.error('MonCards:', error);
    const message = error.message && (error.code || error instanceof MC2Server.ServerError || Net.mode === 'local') ? error.message : 'Algo deu errado aqui. Tente de novo.';
    if (onError && !['network', 'wait'].includes(error.code)) onError(message); else toast(message);
    return null;
  } finally {
    clearTimeout(slow);
    App.busy = false;
    document.body.classList.remove('is-busy');
  }
}

// Foco encerrado neste aparelho e ainda não confirmado pelo servidor (sem conexão). Fica guardado até a conexão voltar.
const ended = {
  KEY: 'moncards2-encerrado', saved: null, sending: false, result: null, error: null,
  load() { try { const item = JSON.parse(localStorage.getItem(this.KEY)); this.saved = item?.user === (Net.userId || 'eu') ? item : null; } catch { this.saved = null; } },
  save(item) { this.saved = item; try { if (item) localStorage.setItem(this.KEY, JSON.stringify(item)); else localStorage.removeItem(this.KEY); } catch { /* navegação privada */ } }
};
// Devolve true se não há mais nada guardado; `ended.result` traz os ganhos.
async function sendEnded() {
  if (!ended.saved || ended.sending) return !ended.saved;
  ended.sending = true;
  ended.result = null;
  ended.error = null;
  try {
    const answer = await Net.act('focus.finish', { startedAt: ended.saved.startedAt, minutes: ended.saved.minutes });
    ended.save(null);
    ended.result = answer.result;
    receive(answer);
  } catch (error) {
    ended.error = error;
    if (['network', 'server', 'conflict', 'unauthorized', 'no_profile'].includes(error.code)) return false;
    // Já tinha sido encerrado (a resposta se perdeu ou foi em outro aparelho): busca como ficou.
    ended.save(null);
    await reload().catch(() => {});
  } finally { ended.sending = false; }
  return true;
}
// A conexão voltou: guarda o foco e mostra os ganhos, sem atrapalhar uma luta.
async function retryEnded() {
  if (!ended.saved || ended.sending || App.busy || document.hidden || !navigator.onLine) return;
  if (!await sendEnded()) return;
  if (Battle.stage || (App.sheet && App.sheet.kind !== 'guardado')) return;
  App.view = 'focar';
  render();
  if (ended.result) openSheet('foco', { ...ended.result, demo: false, duos: duosToday() }); else if (App.sheet) closeSheet();
}
// Pedido que ficou sem resposta: quando a conexão volta, busca como o jogo ficou no servidor.
async function reconnect() {
  if (!App.state || App.busy || document.hidden || !navigator.onLine) return;
  if (ended.saved) return retryEnded();
  if (!App.stale || Battle.stage) return;
  try { await reload(); } catch { return; }
  App.stale = false;
  // A resposta se perdeu, mas a luta tinha começado no servidor.
  if (App.state.fight && resumeFight(true)) return;
  render();
  if (App.sheet && ['parada', 'monstro', 'conta'].includes(App.sheet.kind)) drawSheet();
}
addEventListener('online', () => { if (App.offlineScreen) return location.reload(); App.stale = true; reconnect(); });
setInterval(reconnect, 10000);

function receive(answer) {
  if (answer?.now) App.clockOffset = answer.now - Date.now();
  // Uma resposta atrasada não pode apagar uma mudança mais nova.
  if (answer?.state && !(answer.version < App.version)) { App.state = G.upgradeState(answer.state, C); App.version = answer.version; }
  if (ended.saved && App.state?.focus?.startedAt === ended.saved.startedAt) App.state.focus = null;
  if (answer?.social) App.social = answer.social;
  if (answer?.dev) App.dev = true;
  // O tema escolhido em outro aparelho.
  if (answer?.state?.settings?.theme && App.sheet?.kind !== 'conta') MC2Tema.apply(answer.state.settings.theme);
}

// Busca de novo o progresso e os amigos (outro aparelho pode ter mudado).
// Os convites de amizade saem da função "game", que guarda o próprio idioma e fuso: manda só quando mudam.
function syncAccount() {
  if (Net.mode !== 'online') return;
  const language = MonCardsI18n.lang, { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const key = 'moncards-conta', value = [Net.userId, language, timeZone].join('|');
  try { if (localStorage.getItem(key) === value) return; } catch { return; }
  Net.game('settings.language', { language }).then(() => Net.game('settings.timeZone', { timeZone })).then(() => localStorage.setItem(key, value)).catch(() => {});
}
async function reload() { receive(await Net.act('load', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, language: MonCardsI18n.lang })); App.loadedAt = Date.now(); }

// Guardado aqui porque a janela aberta pode ser redesenhada com o aviso dentro dela.
const toastBox = $('#toast');
function toast(message) {
  const box = toastBox;
  // Com a janela aberta, o aviso precisa estar dentro dela para aparecer por cima.
  ($('#sheet').open ? $('#sheet') : document.body).append(box);
  box.textContent = message;
  box.style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { box.style.display = 'none'; }, 3400);
}

const formatDuration = minutes => (minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`);
const pad = number => String(number).padStart(2, '0');
const formatClock = seconds => `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`; // sempre em minutos, como na tela de início (119:56)

// ---------- desenho geral ----------

// A tela é refeita com innerHTML: sem isto, quem usa teclado ou leitor de tela perde o lugar a cada ação.
function focusKey(element = document.activeElement) {
  if (!element || element === document.body || !element.closest('#app, #tabs, #hud, #sheet')) return null;
  const box = `#${element.closest('#app, #tabs, #hud, #sheet').id}`;
  if (element.id) return element.id === 'sheet' ? null : `#${CSS.escape(element.id)}`;
  const data = Object.entries(element.dataset).filter(([name]) => name !== 'taps');
  return data.length ? `${box} ${data.map(([name, value]) => `[data-${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}="${CSS.escape(value)}"]`).join('')}` : null;
}
function refocus(key) {
  const target = key && document.querySelector(key);
  if (!target || target.disabled) return false;
  target.focus({ preventScroll: true });
  return document.activeElement === target;
}

let painted = '';
// O mapa não dá zoom (pedido do dono); as outras telas continuam dando, para quem precisa de letra maior.
// Quem chega ao mapa com a tela já ampliada ainda pode voltar ao tamanho normal.
const zoomed = () => (window.visualViewport?.scale || 1) > 1.01;
const mapFixed = () => isWorld(document.body.dataset.view) && !App.sheet && !Battle.stage && !zoomed();
const syncZoom = () => document.documentElement.classList.toggle('no-zoom', isWorld(document.body.dataset.view) && !zoomed());
window.visualViewport?.addEventListener('resize', syncZoom);
document.addEventListener('gesturestart', event => { if (mapFixed()) event.preventDefault(); });
document.addEventListener('wheel', event => { if (event.ctrlKey && mapFixed()) event.preventDefault(); }, { passive: false });

// ---------- imagens prontas antes de aparecer ----------
// Cada tela é refeita inteira, e uma imagem recém-criada pode demorar para surgir. Por isso as imagens de todas as abas são
// carregadas ao abrir e ficam guardadas aqui, e toda tela é desenhada só com as imagens já abertas (decoding="sync").
const keptImages = new Map();
const draw = (box, html) => { box.innerHTML = html.replaceAll('<img ', '<img decoding="sync" loading="eager" '); if (box.querySelector(STRIPS)) requestAnimationFrame(allStrips); };
function keepImage(url) {
  if (!keptImages.has(url)) {
    const image = new Image();
    image.src = url;
    // A que falhar (sem conexão) é tentada de novo na próxima vez.
    keptImages.set(url, image.decode().catch(() => { if (!image.naturalWidth) keptImages.delete(url); }).then(() => image));
  }
  return keptImages.get(url);
}
function imagesIn(html) {
  const box = document.createElement('template');
  box.innerHTML = html;
  return [...box.content.querySelectorAll('img')].map(image => image.getAttribute('src'));
}
const VIEWS = { mapa: () => (journeyOn() ? journeyHtml() : portalButton('santuario') + mapHtml()), santuario: () => sanctuaryHtml(), focar: () => startFocusHtml(), monstros: () => monstersHtml(), amigos: () => friendsHtml(), loja: () => shopHtml() };
let keptFor = '';
// Guarda as imagens das outras abas e, depois, as das lutas. Só refaz a lista quando a coleção ou os amigos mudam.
async function keepImages() {
  const state = App.state;
  if (!state?.demoDone || state.focus) return;
  const now = JSON.stringify([state.monsters.map(monster => [monster.id, monster.variant]), Object.keys(state.cards), state.profile, social()?.friends?.map(friend => friend.profile)]);
  if (now === keptFor) return;
  keptFor = now;
  // Uma aba de cada vez, começando pela que está na tela: numa conexão lenta, o que a pessoa vê não espera pelo resto.
  const urlsOf = view => { try { return imagesIn(view()); } catch { return []; } };
  const groups = [VIEWS[App.view], ...Object.values(VIEWS), havenShopHtml].map(urlsOf);
  for (const urls of [...groups, imagesIn(GIFT)]) await Promise.all([...new Set(urls)].map(keepImage));
  for (const url of [...C.monsters.map(monster => art(monster.id)), ...C.npcs.filter(npc => npc.face).map(npc => `./Assets/${npc.face}`)]) await keepImage(url);
}
// Ao abrir o jogo, a primeira tela espera as próprias imagens, por no máximo 2,5 segundos.
function firstImages() {
  const state = App.state;
  const html = state.focus || state.demoStartedAt ? '' : state.demoDone ? VIEWS[App.view]() : onboardingHtml();
  // Do mapa, só as partes perto da parada atual.
  const stop = currentStop();
  const here = stop ? MAP_PARTS - Math.floor(MAP_PLACES[stop.id][1] / (MAP_HEIGHT / MAP_PARTS)) : MAP_PARTS;
  const near = url => { const part = url.match(/mapa-1\/(\d)/)?.[1]; return !part || Math.abs(part - here) <= 1; };
  return Promise.race([Promise.all(imagesIn(html).filter(near).map(keepImage)), new Promise(resolve => setTimeout(resolve, 2500))]);
}

function render() {
  const key = focusKey();
  paint();
  if (key && (!document.activeElement || document.activeElement === document.body)) refocus(key);
}
const VIEW_KEY = 'moncards2-aba';
const RELOAD_KEY = 'moncards2-aba-hora';
// Ao recarregar (atualização, ou o iPhone que fechou a página para liberar memória), a pessoa volta para a aba em que estava.
// Duas recargas em menos de 20 segundos: abre em Focar, para uma tela com problema não prender ninguém.
function viewBefore() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0;
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return null;
    sessionStorage.setItem(RELOAD_KEY, Date.now());
    const view = sessionStorage.getItem(VIEW_KEY);
    return Date.now() - last > 20000 && Object.hasOwn(VIEWS, view) ? view : null;
  } catch { return null; }
}
function paint() {
  const state = G.newDay(App.state, context().today, C);
  const focusing = Boolean(state.focus || state.demoStartedAt);
  const onboarding = !state.demoDone;
  // A aba da Jornada volta no lugar em que a pessoa a deixou, neste aparelho.
  if (isWorld(App.view)) { App.world = App.view; try { localStorage.setItem('moncards2-mundo', App.world); } catch { /* abre no Santuário */ } }
  try { sessionStorage.setItem(VIEW_KEY, App.view); } catch { /* ao recarregar, abre em Focar */ }
  document.documentElement.classList.toggle('is-focusing', focusing);
  document.body.classList.toggle('is-onboarding', onboarding);
  document.body.dataset.tour = '';
  document.body.dataset.view = focusing ? 'foco' : onboarding ? 'inicio' : App.view;
  syncZoom();
  draw($('#hud'), onboarding || focusing ? '' : hudHtml());
  paintTabs();
  const key = focusing ? `foco|${state.focus?.startedAt || state.demoStartedAt}` : onboarding ? `inicio|${state.starter}` : App.view === 'amigos' ? `amigos|${App.person?.username || ''}` : App.view;
  // A tela de foco não é refeita, para as animações não reiniciarem.
  if (focusing && painted === key) return updateFocus();
  const same = painted === key;
  painted = key;
  draw($('#app'), focusing ? focusHtml() : onboarding ? onboardingHtml() : VIEWS[App.view]());
  setTimeout(keepImages, 50);
  if (focusing) updateFocus();
  if (!same) {
    window.scrollTo({ top: 0 });
    if (key === 'mapa') scrollToCurrent(false);
  }
  syncWorld();
  syncGrove();
  syncCamp();
}

function paintTabs() { draw($('#tabs'), !App.state.demoDone || App.state.focus || App.state.demoStartedAt ? '' : tabsHtml()); }
const countBadge = count => (count ? `<i class="count-badge">${Math.min(count, 99)}</i>` : '');
// Mensagens sem ler e convites esperando resposta.
const unreadTotal = () => Object.values(App.social?.unread || {}).reduce((sum, count) => sum + count, 0) + (App.social?.incoming?.length || 0) + (App.social?.friends || []).filter(person => person.duo?.status === 'invited').length;

function hudHtml() {
  const state = App.state;
  const level = G.playerLevel(state.xp);
  const next = N.player.levels[level];
  const base = N.player.levels[level - 1];
  const progress = next ? 100 * (state.xp - base) / (next - base) : 100;
  const streak = G.streakNow(state, context());
  return `<button class="hud-level" type="button" data-go="meunivel" aria-label="Seu nível: ${level}"><small>Nível</small><b>${level}</b><span class="hud-bar"><i style="width:${progress}%"></i></span></button>
    <div class="hud-item hud-energy" role="img" aria-label="${G.energyOf(state)} de energia">${BOLT}<b>${G.energyOf(state)}</b></div>
    <div class="hud-wallet"><span role="img" aria-label="${state.gold} de ouro">${COIN}<b>${state.gold}</b></span><span role="img" aria-label="${brilhosText(state.brilhos)}">${BRILHO}<b>${state.brilhos}</b></span></div>
    <button class="hud-item hud-streak" type="button" data-go="sequencia" aria-label="Sequência de ${streak} dias">${FLAME}<b>${streak}</b></button>
    <button class="hud-dev" type="button" data-go="conta" aria-label="Conta e opções">${icon('menu')}</button>`;
}

// A segunda aba é o último mundo em que a pessoa esteve: o Santuário ou a Jornada.
const TWO_FACES = '<span class="tab-pic two-faces"><img src="../MonCards2/art/pessoas/Ela.webp" alt=""><img src="../MonCards2/art/pessoas/Ele.webp" alt=""></span>';
function tabPic(view) {
  if (view === 'amigos') return TWO_FACES;
  if (view === 'monstros') return teamFace();
  if (view === 'santuario') return '<img class="tab-pic" src="../MonCards2/art/santuario/carvalho.webp?v=2" alt="">';
  return placePic({ focar: 'aba-focar', mapa: 'aba-jornada', loja: 'aba-loja' }[view], 'tab-pic');
}
// A aba Monstros mostra o rosto de quem luta primeiro.
function teamFace() {
  const monster = G.activeMonsters(App.state)[0] || App.state.monsters[0];
  return `<img class="tab-pic is-face" src="${esc(faceUrl(monster.id, MonCardsMonsterCard.variantFor(def(monster.id), monster.variant).id))}" alt="">`;
}
const tabsHtml = () => [['focar', 'Focar'], [App.world, WORLD_NAMES[App.world]], ['monstros', 'Monstros'], ['amigos', 'Amigos'], ['loja', 'Loja']]
  .map(([view, label]) => `<button type="button" data-view="${view}" class="${App.view === view ? 'active' : ''}" ${App.view === view ? 'aria-current="page"' : ''}>${tabPic(view)}<span>${label}</span>${view === 'amigos' ? countBadge(unreadTotal()) : ''}</button>`).join('');

// Ferramentas de teste: no computador do dono e, no site publicado, só na conta de desenvolvedor (o servidor confere).
const devOn = () => Net.mode === 'local' || App.dev === true;
const devSkips = (...buttons) => (devOn() ? `<div class="dev-inline"><small>Só na versão de teste:</small>${buttons.map(([name, label, id = '']) => `<button type="button" data-dev="${name}" data-id="${id}">${label}</button>`).join('')}</div>` : '');
const SKIP_START = ['start', 'Pular todo o começo'];

// ---------- começo ----------

const STARTER_TEXT = {
  Ignis: 'Bate forte e cai rápido.', Aquilo: 'Rápido, e se cura no meio da luta.', Sylvi: 'Aguenta mais e se recupera aos poucos.'
};

function onboardingHtml() {
  const starter = App.state.starter;
  if (!starter) {
    return `<section class="start"><h1>Escolha seu primeiro monstro</h1>
      <div class="starters">${N.starters.map(id => `<button class="starter element-${esc(def(id).element)}" type="button" data-starter="${esc(id)}">
        <img class="starter-art" src="${esc(art(id))}" alt=""><b>${esc(def(id).name)}</b><span>${elementIcon(def(id).element)} ${esc(def(id).element)}</span><small>${STARTER_TEXT[id]}</small></button>`).join('')}</div>${devSkips(SKIP_START)}</section>`;
  }
  return `<section class="start"><h1>${esc(def(starter).name)} está com você!</h1>
    <img class="start-hero" src="${esc(art(starter, App.state.monsters[0].variant))}" alt="">
    <p>Enquanto você foca, seus monstros treinam. O foco vira <b>energia</b> para você e <b>XP</b> para eles.</p>
    <button class="btn gold big" type="button" data-act="demo">Focar por ${N.demo.seconds} segundos</button>${devSkips(SKIP_START)}</section>`;
}

// ---------- foco ----------

function focusClock() {
  const state = App.state;
  const demo = !state.focus;
  const total = demo ? N.demo.seconds : state.focus.minutes * 60;
  const elapsed = Math.max(0, (nowMs() - (demo ? state.demoStartedAt : state.focus.startedAt)) / 1000);
  return { demo, total, elapsed: Math.min(total, elapsed), remaining: Math.max(0, Math.ceil(total - elapsed)) };
}

// Carta de recuperação: a arte do dono escurecida, com o símbolo de cura e a vida subindo. Quando a vida enche, ela clareia.
// Só no resumo do foco. Estados: `rest` (ainda descansando) e `full` (vida cheia).
const HEAL_LABELS = { rest: 'Descansando', full: 'Vida cheia' };
const CROSS = '<svg class="heal-cross" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 3.500h6V9h5.500v6H15v5.500H9V15H3.500V9H9Z"/></svg>';
function healCard(monster, state, life, from = null) {
  const image = cardArt({ monster: monster.id, variant: monster.variant }).replace(/^\.\/Assets\//, '');
  return `<span class="heal-card" data-state="${state}" style="--life:${life}${from === null ? '' : `;--from:${from}`}"><img src="./Assets/${esc(image)}" alt=""><i class="heal-fill"></i><span class="heal-mark">${CROSS}${icon('check')}</span><b class="heal-label">${HEAL_LABELS[state]}</b></span>`;
}

// O boneco fica à direita, então todos treinam virados para a direita.
const camperArt = monster => `<span class="camper-art"><img class="${def(monster.id).facing === 'right' ? '' : 'is-mirrored'}" src="${esc(art(monster.id, monster.variant))}" alt=""></span>`;

function focusHint(clock) {
  if (clock.demo) return 'Uma demonstração rápida. Depois, você escolhe o tempo.';
  const today = context().today;
  if (App.state.streak.lastDate === today) return 'A sequência de hoje já está garantida. Continue no seu ritmo.';
  const missing = N.focus.streakMinutes - G.minutesToday(App.state, today) - Math.floor(clock.elapsed / 60);
  return missing > 0 ? `Faltam ${missing} min para garantir a sequência de hoje.` : 'Ao terminar, a sequência de hoje fica garantida.';
}

// Relógio, frases curtas, a cena e, de quem se recupera, o nome e a vida. A cena é a mesma no treino e no descanso:
// quem descansa fica parado na frente do boneco.
const restNow = () => (App.state.focus ? G.restPlan(App.state.monsters.filter(monster => (App.state.focus.rest || []).includes(monster.instanceId)), focusClock().elapsed / 60) : []);
const tiredNow = () => restNow().filter(entry => entry.life < 1).map(entry => entry.instanceId);
function focusHtml() {
  const clock = focusClock();
  const rest = App.state.focus?.rest || [];
  const resting = App.state.monsters.filter(monster => rest.includes(monster.instanceId));
  return `<section class="focus study-focus${campOn() ? ' is-3d' : ''}" aria-labelledby="focusTitle">
    <h1 id="focusTitle" class="focus-kicker">Hora de focar</h1>
    <div class="focus-ring"><svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle class="focus-ring-track" cx="60" cy="60" r="54"/><circle class="focus-ring-fill" id="focusRing" cx="60" cy="60" r="54" pathLength="100"/></svg>
      <div class="focus-ring-text"><b id="focusTime" role="timer"></b><small>restantes de ${clock.demo ? `${clock.total} segundos` : formatDuration(clock.total / 60)}</small></div></div>
    <p class="focus-hint" id="focusHint"></p>
    ${resting.length ? `<ul class="rest-list" id="restList">${resting.map(monster => `<li data-id="${esc(monster.instanceId)}"><b>${esc(def(monster.id).name)}</b> <span>${hpText(monster)}</span></li>`).join('')}</ul>` : ''}
    <div class="training" id="camp" role="img" aria-label="Seus monstros treinam enquanto você foca">
      ${G.activeMonsters(App.state).map((monster, index) => `<div class="trainer" data-id="${esc(monster.instanceId)}" style="--train-delay:${(-1.4 * index).toFixed(1)}s"><span class="trainer-art"><img class="${def(monster.id).facing === 'right' ? '' : 'is-mirrored'}" src="${esc(art(monster.id, monster.variant))}" alt="" draggable="false"></span><span class="trainer-dummy"><img src="./Assets/UI/boneco-treino.webp" alt="" draggable="false"></span></div>`).join('')}
    </div>
    <p id="focusPhase" class="focus-phase" aria-live="polite"></p>
    ${clock.demo ? devSkips(['demo-end', 'Pular os 10 segundos'], SKIP_START) : `<button class="btn alt focus-stop" type="button" data-act="stop-focus">Encerrar foco</button>
    <p class="focus-note">Você pode fechar o site: o tempo continua contando.</p>
    ${devOn() ? '<div class="dev-inline"><small>Só na versão de teste:</small><button type="button" data-skip="6">+6 min</button><button type="button" data-skip="30">+30 min</button><button type="button" data-dev="focus-end">Terminar agora</button></div>' : ''}`}
  </section>`;
}

function updateFocus() {
  const clock = focusClock();
  const time = $('#focusTime');
  if (!time) return;
  time.textContent = formatClock(clock.remaining);
  $('#focusRing').style.strokeDashoffset = String(100 * clock.elapsed / clock.total);
  $('#focusHint').textContent = focusHint(clock);
  const plan = restNow();
  for (const entry of plan) {
    const monster = App.state.monsters.find(item => item.instanceId === entry.instanceId);
    document.querySelector(`#restList [data-id="${CSS.escape(entry.instanceId)}"] span`).textContent = hpText(monster, entry.life);
  }
  const tired = plan.filter(entry => entry.life < 1).map(entry => entry.instanceId);
  document.querySelectorAll('#camp .trainer').forEach(element => { element.classList.toggle('is-resting', tired.includes(element.dataset.id)); });
  syncCamp();
  const phase = !tired.length ? 'Treinando' : App.state.team.some(id => !tired.includes(id)) ? 'Descansando e treinando' : 'Descansando';
  if (App.phase !== phase || !$('#focusPhase').textContent) { App.phase = phase; $('#focusPhase').textContent = phase; }
  if (!clock.remaining) finishFocus();
}

async function finishFocus() {
  // Sem conexão, tenta de novo só depois de alguns segundos.
  const demo = !App.state.focus;
  if (!demo) return endFocus();
  if (App.busy || Date.now() < (finishFocus.retryAt || 0)) return;
  const result = await act('demo.finish');
  if (!result) { finishFocus.retryAt = Date.now() + 5000; painted = ''; render(); return; }
  App.view = 'santuario';
  render();
  openSheet('foco', { ...result, demo, duos: [] });
}

// Encerrar funciona mesmo sem conexão: o tempo feito fica guardado no aparelho e entra depois.
async function endFocus() {
  if (ended.sending) return;
  const { startedAt } = App.state.focus;
  ended.save({ user: Net.userId || 'eu', startedAt, minutes: Math.floor(focusClock().elapsed / 60) });
  const slow = setTimeout(() => document.body.classList.add('is-busy'), 250);
  const sent = await sendEnded();
  clearTimeout(slow);
  document.body.classList.remove('is-busy');
  if (App.state.focus?.startedAt === startedAt) App.state.focus = null;
  App.view = 'focar';
  render();
  if (!sent) return openSheet('guardado', { minutes: ended.saved?.minutes || 0 });
  if (ended.result) openSheet('foco', { ...ended.result, demo: false, duos: duosToday() });
  refreshSocial();
}
const savedFocusSheet = ({ minutes }) => `<header class="sheet-head"><h2>Foco encerrado</h2></header><p class="big-gain"><b>${minutes}</b><span>min de foco</span></p>
    <p>Você está sem conexão. Este tempo ficou guardado neste aparelho, e a energia e o XP entram assim que a internet voltar.</p><button class="btn gold big" type="button" data-act="close">Entendi</button>`;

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
  const gold = G.focusCoins(App.minutes, G.minutesToday(App.state, context().today));
  const brilhos = G.focusBrilhos(App.minutes, G.minutesToday(App.state, context().today));
  const gain = (pic, value, label, sign = '+') => `<span>${pic}<b>${sign}${value}</b><small>${label}</small></span>`;
  // Quem está machucado recupera a vida primeiro e só depois treina: quando o XP não é igual para todos, vale o "até".
  const tired = G.restPlan(G.activeMonsters(App.state).filter(monster => G.lifeOf(monster) < 1), App.minutes);
  const xps = G.activeMonsters(App.state).filter(monster => monster.level < N.maxMonsterLevel).map(({ instanceId: id }) => Math.floor(App.minutes - (tired.find(entry => entry.instanceId === id)?.rested || 0) + 1e-6) * N.focus.xpPerMinute);
  const xp = Math.max(...xps);
  return `${gain(BOLT, energy, 'energia')}${xp > 0 ? gain('', `${xp} XP`, 'para cada monstro', Math.min(...xps) < xp ? 'até ' : '+') : ''}${gold ? gain(COIN, gold, 'ouro') : ''}${brilhos ? gain(BRILHO, brilhos, brilhos === 1 ? 'Brilho' : 'Brilhos') : ''}`;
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
  $('#focusGain').innerHTML = focusGainHtml();
  $('#focusMinutes').setAttribute('aria-valuetext', formatDuration(minutes));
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

// O cronômetro, o que o tempo escolhido dá e o botão (pedidos do dono). O resto do dia fica atrás do botão do canto.
const startFocusHtml = () => `<section class="start-focus"><h1 class="sr-only">Focar</h1>
    <button class="today-button" type="button" data-go="hoje" aria-label="Hoje e missões">${icon('list')}</button>
    ${focusDialHtml()}
    <p class="focus-gain" id="focusGain">${focusGainHtml()}</p>
    <button class="btn gold big" type="button" data-act="start-focus">Começar</button>${ended.saved ? `<p class="offline-note" role="status">Sem conexão: ${ended.saved.minutes} min de foco esperando para entrar.</p>` : ''}</section>`;

function todaySheet() {
  const today = G.minutesToday(App.state, context().today);
  const left = N.focus.streakMinutes - today;
  const tier = N.energy.tiers.find(item => item.untilMinute === null || today < item.untilMinute);
  return `${closeButton}<header class="sheet-head"><h2>Hoje</h2></header><p><b>${formatDuration(today)}</b> de foco</p>${left > 0 ? `<p>Faltam ${left} min para a sequência de hoje.</p>` : ''}
    ${nextPrizeHtml()}
    ${missionsHtml()}
    <p class="muted">Agora, cada ${N.energy.pointsPerEnergy / tier.points} minutos dão 1 de energia. Ela vem mais devagar conforme o foco do dia aumenta.</p>`;
}

// ---------- mapa desenhado (reserva da Jornada em 3D, js/jornada.js) ----------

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
  return `<h1 class="sr-only">Jornada</h1>${current ? '<button class="skip-link" type="button" data-act="skip-map">Ir para a parada atual</button>' : ''}<section class="map" aria-label="Jornada">${sceneryHtml()}${roadsHtml(C.region, done, open)}
    ${C.region.parts.map(partHtml).join('')}
    ${C.region.stops.map(stop => nodeHtml(stop, current)).join('')}${portalHtml(done(C.region.stops[C.region.stops.length - 1].id))}</section>`;
}

// Desenhos do mapa, artes do dono com fundo transparente.
const mapArt = name => `<img src="../MonCards2/art/${name}.webp" alt="">`;
const FRAME = '<img class="node-frame" src="../MonCards2/art/moldura-parada.webp" alt="">';
const UNKNOWN = `<span class="unknown">${mapArt('interrogacao')}</span>`;

function nodeHtml(stop, current) {
  const progress = G.progressOf(App.state, stop.id);
  const open = G.isOpen(App.state, stop);
  const place = placeOf(stop.id);
  const status = progress.done ? 'is-done' : open ? 'is-open' : 'is-locked';
  const boss = stop.kind === 'boss';
  const picture = {
    training: () => '<img src="./Assets/UI/boneco-treino.webp" alt="">', fight: () => mapArt('espadas'), tournament: () => mapArt('trofeu'), story: () => mapArt('livro'),
    chest: () => (progress.done ? symbolPic('bau-aberto') : '<img src="./Assets/Chests/basico.webp" alt="">'), egg: () => `<img src="./Assets/Eggs/basico${progress.done ? '-quebrado' : ''}.webp" alt="">`,
    boss: () => (progress.seen.length ? `<img src="${esc(art(stop.fights[0].foes[0].monsterId))}" alt="">` : UNKNOWN)
  }[stop.kind]();
  const pips = stop.kind === 'fight' && open && !progress.done ? `<span class="pips">${[0, 1, 2].map(index => `<i class="${index < progress.wins ? 'on' : ''}"></i>`).join('')}</span>` : '';
  const badge = progress.platinum ? `<span class="node-badge is-platinum">${GEM}</span>` : progress.done ? `<span class="node-badge">${icon('check')}</span>` : open ? '' : `<span class="node-badge is-lock">${icon('lock')}</span>`;
  const label = `${stop.id ? `Parada ${stop.id}: ` : ''}${KIND_NAMES[stop.kind]}${progress.done ? ', concluída' : open ? ', aberta' : ', fechada'}`;
  return `<button type="button" class="node node--${stop.kind}${stop.kind === 'tournament' ? ' node--boss' : ''} ${status}${current?.id === stop.id ? ' is-current' : ''}" style="left:${place.x}%;top:${topOf(place.y)}" data-stop="${stop.id}" aria-label="${label}">
    <span class="node-face">${FRAME}${picture}</span>${badge}${pips}${boss ? `<span class="node-crown">${icon('crown')}</span>` : ''}${ROUTE_NAMES[stop.route] && ![19, 31].includes(stop.id) ? `<small class="node-route${place.x > 50 ? ' is-right' : ' is-left'}">${ROUTE_NAMES[stop.route]}</small>` : ''}</button>`;
}

function scrollToCurrent(smooth = true) {
  if (journeyOn()) return;
  const node = $('.node.is-current') || $('.node.is-done:last-of-type') || $('[data-stop="33"]');
  if (!node) return;
  const box = node.getBoundingClientRect();
  window.scrollTo({ top: window.scrollY + box.top - innerHeight * .52, behavior: smooth ? 'smooth' : 'instant' });
}

// ---------- janelas ----------

function openSheet(kind, data = {}) {
  const sheet = $('#sheet');
  // Quem abriu a primeira janela recebe o foco de volta quando a última fechar.
  if (!sheet.open) App.opener = focusKey() || App.opener;
  App.sheet = { kind, ...data };
  if (SHEET_SOUNDS[kind]) Som.play(SHEET_SOUNDS[kind]);
  drawSheet();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

function drawSheet() {
  // A janela pode ter sido fechada enquanto a resposta do servidor não chegava.
  if (!App.sheet) return render();
  const sheet = $('#sheet');
  const build = { xptorneio: cupGiftSheet, obrigado: thanksSheet, anonovo: newYearSheet, conversa: chatSheet, denunciar: reportSheet, tema: themeSheet, confirmar: confirmSheet, parada: stopSheet, hoje: todaySheet, foco: focusSheet, monstro: monsterSheet, premio: rewardSheet, nivel: levelSheet, meunivel: myLevelSheet, ajuda: helpSheet, ovo: eggSheet, encerrar: stopFocusSheet, testes: devSheet, conta: accountSheet, heroi: heroSheet, portal: portalSheet, construcao: buildingSheet, terreno: landSheet, paradas: placesSheet, treinado: trainedSheet, recomecar: restartSheet, fala: talkSheet, icone: profileSheet, torcer: cheerSheet, duelo: duelSheet, espera: waitSheet, desafio: challengeSheet, desfazer: unfriendSheet, campeao: championSheet, guardado: savedFocusSheet, sequencia: streakSheet, conquistas: badgesSheet, protetor: freezeSheet, ganhos: gainsSheet, capa: coverSheet, capas: coversGiftSheet, convite: inviteSheet, convidar: addFriendSheet, nome: renameSheet, senha: passwordSheet, excluir: deleteSheet }[App.sheet.kind];
  const key = sheet.contains(document.activeElement) ? focusKey() : null;
  sheet.dataset.kind = App.sheet.kind;
  draw(sheet, build(App.sheet));
  const title = sheet.querySelector('h2');
  if (title) { title.id = 'sheetTitle'; sheet.setAttribute('aria-labelledby', 'sheetTitle'); } else sheet.removeAttribute('aria-labelledby');
  if (sheet.open && !refocus(key)) sheet.focus({ preventScroll: true });
  if (toastBox.style.display === 'block') sheet.append(toastBox);
}

function closeSheet() {
  const sheet = $('#sheet');
  if (App.sheet?.kind === 'ovo' && !App.sheet.open) return;
  App.sheet = null;
  document.body.append(toastBox);
  sheet.close();
  sheet.innerHTML = '';
  render();
  if (!App.pending.length) { const { opener } = App; if (!showNews()) { refocus(opener); App.opener = null; } return; }
  // Prêmios em fila (ex.: subir de nível depois de vencer).
  if (App.pending.length) { const [kind, data] = App.pending.shift(); openSheet(kind, data); }
}

const closeButton = '<button class="sheet-close" type="button" data-act="close" aria-label="Fechar">×</button>';
const costHtml = energy => `<span class="cost">${BOLT}${energy}</span>`;

const strongAgainst = element => [].concat(C.elements.advantages[element] || []);
const weakAgainst = element => Object.keys(C.elements.advantages).filter(other => strongAgainst(other).includes(element));
function foeHtml(foe, seen, boss = false) {
  if (!seen) return `<div class="foe is-unknown">${UNKNOWN}<b>Desconhecido</b></div>`;
  const monster = def(foe.monsterId);
  return `<div class="foe"><img src="${esc(art(foe.monsterId))}" alt=""><b>${esc(monster.name)}</b><small>${elementIcon(monster.element)} Nível ${foe.level}${boss ? ' · Chefe' : ''}</small>${weakAgainst(monster.element).length ? `<small class="foe-weak">Fraco contra ${weakAgainst(monster.element).map(elementIcon).join('')}</small>` : ''}</div>`;
}

// Vida que continua de uma luta para a outra. Os números são os mesmos da luta. `after`: até onde o descanso leva.
const maxHp = monster => Math.round(monsterStats(monster).hp);
const hpAt = (monster, life) => (life > 0 ? Math.max(1, Math.round(maxHp(monster) * life)) : 0);
const hpText = (monster, life = G.lifeOf(monster)) => `${hpAt(monster, life)}/${maxHp(monster)} HP`;
function lifeHtml(monster, after = null, label = true) {
  const life = G.lifeOf(monster);
  return `<div class="life" data-hp="${life <= .25 ? 'low' : life <= .5 ? 'mid' : 'high'}"><span class="hud-bar">${after ? `<i class="life-after" style="width:${100 * after}%"></i>` : ''}<i style="width:${100 * life}%"></i></span><small>${life || !label ? '' : '<b>Desmaiado</b> '}${after ? `${hpAt(monster, life)} → ` : ''}${hpText(monster, after || life)}</small></div>`;
}
// Curativo para quem está machucado, Reviver para quem desmaiou.
function careButton(monster) {
  const life = G.lifeOf(monster);
  if (life >= 1) return '';
  const item = N.care.find(entry => Boolean(entry.revive) === !life);
  const count = App.state.items[item.id] || 0;
  return `<button class="care-button" type="button" data-act="heal" data-id="${esc(monster.instanceId)}" data-item="${item.id}" ${count ? '' : 'disabled'} aria-label="Usar ${esc(item.name)} em ${esc(def(monster.id).name)}">${itemIcon(item.id)}<span><b>${esc(item.name)}</b> ×${count}</span></button>`;
}
// Quem pode lutar: desmaiado fica de fora.
const fighters = () => G.activeMonsters(App.state).filter(monster => G.lifeOf(monster) > 0);

// `duel`: nos duelos todos lutam com a vida cheia, então a vida e a cura do mapa não aparecem.
function teamOrderHtml({ duel = false } = {}) {
  const team = G.activeMonsters(App.state);
  return `<ol class="order">${team.map((monster, index) => `<li><img src="${esc(art(monster.id, monster.variant))}" alt=""><div><b>${esc(def(monster.id).name)}</b><small>${elementIcon(def(monster.id).element)} Nível ${monster.level}</small>${duel ? '' : lifeHtml(monster)}</div>
    <span class="order-side">${team.length > 1 ? `<span class="order-buttons"><button type="button" data-move="${index}" data-by="-1" ${index ? '' : 'disabled'} aria-label="${esc(def(monster.id).name)} luta antes">${icon('up')}</button><button type="button" data-move="${index}" data-by="1" ${index < team.length - 1 ? '' : 'disabled'} aria-label="${esc(def(monster.id).name)} luta depois">${icon('down')}</button></span>` : ''}${duel ? '' : careButton(monster)}</span></li>`).join('')}</ol>`;
}

const itemIcon = id => symbolPic(id, 'item-icon');
// As duas cartas do logotipo.
const TWO_CARDS = '<svg viewBox="3 2 26 27" aria-hidden="true" focusable="false"><rect x="5" y="5" width="16" height="22" rx="2" transform="rotate(-14 13 16)" fill="#b67d16"/><rect x="11" y="5" width="16" height="22" rx="2" transform="rotate(8 19 16)" fill="#ffc53a"/><path d="m14.6 20.6 1.2-9.3 3 3.9 4-2.9-1.3 9.3-2.5-.4.6-4.2-2 1.5-1.5-2-.6 4.2Z" fill="#0a3563"/></svg>';

// Atalhos no alto de uma página longa: levam até a parte escolhida e continuam à vista.
const jumpsHtml = list => `<nav class="jumps" aria-label="Ir para">${list.map(([id, label, picture]) => `<button type="button" data-act="jump-to" data-part="${id}">${picture}<span>${label}</span></button>`).join('')}</nav>`;

function shopHtml() {
  const state = App.state;
  const open = G.unlocked(state, 'shop');
  // O motivo de um botão apagado fica escrito ao lado dele.
  const missing = price => (open && state.gold < price ? `<small class="need">Faltam ${price - state.gold} de ouro</small>` : '');
  const rows = list => `<div class="shop">${list.map(item => `<article class="shop-item">${itemIcon(item.id)}<div><b>${esc(item.name)}</b><small>${esc(item.text)}</small>${state.items?.[item.id] ? `<small class="muted">Você tem ${state.items[item.id]}</small>` : ''}${missing(item.price)}</div>
      <button class="btn buy" type="button" data-act="buy" data-item="${item.id}" ${open && state.gold >= item.price ? '' : 'disabled'} aria-label="Comprar ${esc(item.name)} por ${item.price} de ouro">${COIN}${item.price}</button></article>`).join('')}</div>`;
  // Um assunto por vez, para a página ficar curta (pedido do dono).
  const page = html => `<section class="collection"><h1 class="sr-only">Loja</h1>${shopTabsHtml()}${open || shopPart() === 'santuario' ? '' : `<p class="need">${icon('lock')} A loja abre no seu nível ${N.player.unlocks.shop}.</p>`}${html}</section>`;
  if (shopPart() === 'santuario') return page(havenShopHtml());
  if (shopPart() === 'capas') return page(coversHtml(open));
  if (shopPart() === 'repetidas') return page(`<button class="friends-back" type="button" data-act="shop-part" data-part="itens">${icon('back')} Voltar</button>${repeatedHtml(open)}`);
  return page(`
    <div class="shop-top" id="ovo"><div><div class="shop">${state.specialEgg === 'fechado' ? '<article class="shop-item"><img class="shop-egg" src="./Assets/Eggs/costantheon.webp" alt=""><div><b>Ovo especial</b><small>Prêmio da sua sequência</small></div><button class="btn gold" type="button" data-act="special-egg" aria-label="Abrir ovo especial">Abrir</button></article>' : ''}<article class="shop-item"><img class="shop-egg" src="./Assets/Eggs/basico.webp" alt=""><div><b>Ovo</b><small>Um monstro sorteado, que pode vir repetido</small>${state.freeEggs > 0 ? '' : missing(N.shopEgg.price)}</div>
      ${state.freeEggs > 0 ? `<button class="btn gold" type="button" data-act="buy-egg" aria-label="Abrir ovo grátis">${state.freeEggs > 1 ? `Grátis ×${state.freeEggs}` : 'Grátis'}</button>` : `<button class="btn buy" type="button" data-act="buy-egg" ${open && state.gold >= N.shopEgg.price ? '' : 'disabled'} aria-label="Comprar Ovo por ${N.shopEgg.price} de ouro">${COIN}${N.shopEgg.price}</button>`}</article></div></div>
    <div>${freezeHtml(open, missing)}</div></div>
    <h2 id="cura">Cura</h2>${rows(N.care)}
    <h2 id="lutas">Para as lutas</h2><p class="muted">Cada item vale para uma luta.</p>${rows(N.items)}
    ${hasRepeated() ? `<div class="friends-more"><button class="more-row" type="button" data-act="shop-part" data-part="repetidas"><i class="more-pic">${TWO_CARDS}</i><b>Cartas repetidas</b>${icon('next')}</button></div>` : ''}`);
}
function freezeHtml(open, missing) {
  const { freezes, gold } = App.state;
  const full = freezes >= N.freeze.max;
  return `<h2 id="protetor">Sequência</h2><div class="shop"><article class="shop-item">${SHIELD}<div><b>Protetor de Sequência</b><small>Salva a sequência se você passar um dia sem focar</small>${freezes ? `<small class="muted">Você tem ${freezes}</small>` : ''}${full ? `<small class="need">${N.freeze.max} é o máximo</small>` : missing(N.freeze.price)}</div>
      <button class="btn buy" type="button" data-act="buy-freeze" ${open && !full && gold >= N.freeze.price ? '' : 'disabled'} aria-label="Comprar Protetor de Sequência por ${N.freeze.price} de ouro">${COIN}${N.freeze.price}</button></article></div>`;
}

// Cartas repetidas, como na Loja do MonCards: fica sempre uma de cada monstro, e as da equipe não entram.
const hasRepeated = () => new Set(App.state.monsters.map(monster => monster.id)).size < App.state.monsters.length;
function repeatedHtml(open) {
  if (!hasRepeated()) return '';
  const { state } = App;
  const count = id => state.monsters.filter(monster => monster.id === id).length;
  const list = state.monsters.filter(monster => count(monster.id) > 1).sort((a, b) => a.id.localeCompare(b.id) || b.level - a.level);
  const picked = App.repeated;
  for (const id of picked) if (state.team.includes(id) || !list.some(monster => monster.instanceId === id)) picked.delete(id);
  const entry = monster => {
    const id = monster.instanceId;
    const active = state.team.includes(id);
    const checked = picked.has(id);
    const last = !checked && list.filter(item => item.id === monster.id && !picked.has(item.instanceId)).length === 1;
    return `<div class="tile repeated-tile${checked ? ' is-picked' : ''}">${monsterCard(monster, 'small', { selectionId: id })}${active || last ? `<small class="tile-note">${active ? 'Na equipe' : 'Fica com você'}</small>` : `<button type="button" class="btn ${checked ? 'gold' : 'alt'}" data-act="pick-repeated" data-id="${esc(id)}" aria-pressed="${checked}" ${open ? '' : 'disabled'}>${checked ? 'Vai trocar' : 'Trocar esta'}</button>`}</div>`;
  };
  return `<h2 id="repetidas">Cartas repetidas</h2><p class="muted">Cada uma vale ${N.repeated.gold} de ouro.</p><div class="tiles">${list.map(entry).join('')}</div>
      ${picked.size ? `<div class="sell-bar"><button class="btn gold big" type="button" data-act="sell-repeated"><span>${picked.size === 1 ? 'Trocar 1 carta' : `Trocar ${picked.size} cartas`}</span> ${COIN}${picked.size * N.repeated.gold}</button></div>` : ''}`;
}

// Pergunta antes de algo que não se desfaz. `back`: janela que volta ao cancelar.
const confirmSheet = ({ question, note, label, image }) => `<header class="sheet-head"><h2>${esc(question)}</h2></header>${image ? `<div class="cover-show"><img src="${image}" alt=""></div>` : ''}<p>${esc(note)}</p>
  <div class="row"><button class="btn" type="button" data-act="confirm-no">Cancelar</button><button class="btn gold" type="button" data-act="confirm-yes">${esc(label)}</button></div>`;

// Escolha do item da próxima luta: toca no item e depois em quem vai usar.
function chosenItem() {
  const use = App.use;
  return use && App.state.items?.[use.id] > 0 && fighters().some(monster => monster.instanceId === use.instanceId) ? use : null;
}
// Dois iguais na equipe: o número é a ordem em que lutam.
function nameInTeam(monster) {
  const same = G.activeMonsters(App.state).filter(item => item.id === monster.id);
  return `${def(monster.id).name}${same.length > 1 ? ` ${same.indexOf(monster) + 1}` : ''}`;
}
function itemPickerHtml() {
  const owned = N.items.filter(item => App.state.items?.[item.id] > 0);
  const team = fighters();
  if (!owned.length || !team.length) return '';
  const use = chosenItem();
  return `<h3>Item <small>opcional</small></h3><div class="item-row">${owned.map(item => `<button type="button" data-act="pick-item" data-item="${item.id}" aria-pressed="${use?.id === item.id}">${itemIcon(item.id)}<span><b>${esc(item.name)}</b><small>${esc(item.text)} · ×${App.state.items[item.id]}</small></span></button>`).join('')}</div>
    ${use && team.length > 1 ? `<div class="item-row" role="group" aria-label="Quem vai usar">${team.map(monster => `<button type="button" data-act="item-user" data-id="${esc(monster.instanceId)}" aria-pressed="${use.instanceId === monster.instanceId}">${esc(nameInTeam(monster))}</button>`).join('')}</div>` : ''}
    ${use ? `<p class="item-note">O item é gasto mesmo se você perder.</p>` : ''}`;
}

// Rodapé fixo da janela: o motivo de não dar para seguir fica sempre junto do botão.
function payButton(label, cost, action, extra = '') {
  if (['fight', 'platinum'].includes(action) && !fighters().length) return '<div class="sheet-foot"><p class="need">Sua equipe está desmaiada. Use Reviver, troque a equipe ou comece um foco: ela se recupera nele.</p><button class="btn gold big" type="button" data-act="go-focus">Recuperar em um foco</button><button class="btn alt" type="button" data-act="go-team">Trocar a equipe</button></div>';
  const enough = G.energyOf(App.state) >= cost;
  return enough
    ? `<div class="sheet-foot"><button class="btn gold big" type="button" data-act="${action}" ${extra}>${label}${cost ? costHtml(cost) : ''}</button></div>`
    : `<div class="sheet-foot"><p class="need">${cost - G.energyOf(App.state) === 1 ? 'Falta 1' : `Faltam ${cost - G.energyOf(App.state)}`} de energia para isso.</p><button class="btn gold big" type="button" data-act="go-focus">Focar para ganhar energia</button></div>`;
}

// Botão por cima da luta na trilha: toca e assiste de novo à última tentativa.
function replayButton(id, key, name) {
  if (!G.hasReplay(App.state, id, key)) return '';
  return `<button class="track-replay" type="button" data-act="replay" data-id="${id}" data-key="${key}" aria-label="Rever ${esc(name)}">${icon('play')}</button>`;
}
const bossReplay = id => (G.hasReplay(App.state, id, 0) ? `<button class="btn alt boss-replay" type="button" data-act="replay" data-id="${id}" data-key="0" aria-label="Rever a luta">${icon('play')}<span>Rever a luta</span></button>` : '');

function stopSheet(data) {
  const stop = G.stopById(C.region, data.id);
  const fights = G.fightsOf(stop).length && G.isOpen(App.state, stop) && !G.progressOf(App.state, stop.id).done;
  return stopSheetHtml(data) + (fights ? devSkips(['win', 'Vencer a parada sem lutar', stop.id]) : '');
}
const closedStop = kind => `<span class="closed-stop"><img src="../MonCards2/art/moldura-parada.webp" alt="">${kind === 'chest' ? '<img src="./Assets/Chests/basico.webp" alt="">' : kind === 'egg' ? '<img src="./Assets/Eggs/basico.webp" alt="">' : mapArt({ story: 'livro', tournament: 'trofeu', boss: 'interrogacao' }[kind] || 'espadas')}</span>`;
function stopSheetHtml({ id }) {
  const stop = G.stopById(C.region, id);
  const state = App.state;
  const progress = G.progressOf(state, id);
  const open = G.isOpen(state, stop);
  const boss = stop.kind === 'boss';
  const head = `${closeButton}<header class="sheet-head"><h2>${esc(placeName(id))}</h2></header>`;
  if (!open) return `${head}<div class="closed">${closedStop(stop.kind)}<p><span>Abre depois de</span> ${stop.after.map(before => `<b>${esc(placeName(before))}</b>`).join(' <span>ou</span> ')}</p></div>`;
  if (stop.kind === 'training') {
    const [monster] = G.activeMonsters(state);
    return `${head}<div class="camp drill" id="drill" data-mode="${progress.done ? 'descanso' : 'espera'}"><div class="camper">${camperArt(monster)}<img class="camper-dummy" src="./Assets/UI/boneco-treino.webp" alt=""></div></div>
      ${progress.done ? '<p class="done-note">Treino concluído.</p>' : `<div class="drill-bar" id="drillBar" hidden><i style="animation-duration:${N.training.seconds}s"></i></div>
      <button class="btn gold big" type="button" data-act="train" data-id="${id}">Treinar</button>${devSkips(['train', 'Pular o treino', id])}`}`;
  }
  if (stop.kind === 'tournament') return tournamentSheet(stop, progress);
  if (stop.kind === 'story') {
    return `${head}<div class="story">${mapArt('livro')}<p>O caminho está livre por aqui.</p></div>
      ${progress.done ? '' : `<button class="btn gold big" type="button" data-act="story" data-id="${id}">Continuar</button>`}`;
  }
  if (stop.kind === 'chest' || stop.kind === 'egg') {
    const chest = stop.kind === 'chest';
    const newMonster = G.missingSpecies(state, { data: C }).length > 0;
    const picture = chest ? (progress.done ? '../MonCards2/art/icones/bau-aberto.webp?v=1' : './Assets/Chests/basico.webp') : `./Assets/Eggs/basico${progress.done ? '-quebrado' : ''}.webp`;
    return `${head}<img class="prize-art" src="${picture}" alt="">
      ${progress.done ? `<p class="done-note">${chest ? 'Você já abriu este baú.' : 'Você já abriu este ovo.'}</p>` : `<p>${chest ? (newMonster ? 'Traz ouro e uma carta de efeito. Com sorte, também um monstro.' : 'Traz ouro e uma carta de efeito.') : newMonster ? 'Traz um monstro novo para a sua coleção.' : 'Você já tem todos os monstros dos ovos. Este traz um repetido.'}</p>
      ${payButton(chest ? 'Abrir baú' : 'Abrir ovo', stop.cost, stop.kind, `data-id="${id}"`)}`}`;
  }
  const fights = stop.fights;
  const track = boss ? '' : `<ol class="track">${fights.map((_, index) => `<li class="${index < progress.wins ? 'is-won' : index === progress.wins ? 'is-now' : ''}">${index < progress.wins ? icon('check') : index + 1}<span>Luta ${index + 1}</span>${replayButton(id, index, `Luta ${index + 1}`)}</li>`).join('')}
    <li class="is-gem ${progress.platinum ? 'is-won' : progress.done ? 'is-now' : ''}">${GEM}<span>Platina</span>${replayButton(id, 'platinum', 'Platina')}</li></ol>`;
  if (!progress.done) {
    const index = progress.wins;
    const seen = progress.seen.includes(index);
    return `${head}${track}<div class="foes ${boss ? 'is-boss' : ''}">${fights[index].foes.map(foe => foeHtml(foe, seen, boss)).join('')}${boss ? bossReplay(id) : ''}</div>
      <h3>Sua equipe</h3>${teamOrderHtml()}${itemPickerHtml()}
      ${payButton('Lutar', stop.cost, 'fight', `data-id="${id}"`)}`;
  }
  if (boss) return `${head}<div class="foes is-boss">${foeHtml(fights[0].foes[0], true, true)}</div><p class="done-note">Chefe derrotado!</p>${bossReplay(id)}`;
  if (progress.platinum) return `${head}${track}<p class="done-note">Platina conquistada!</p>`;
  if (!G.unlocked(state, 'platinum')) return `${head}${track}<p class="done-note">Parada concluída.</p><p class="muted">A luta de platina abre quando você chegar ao nível ${N.player.unlocks.platinum}.</p>`;
  return `${head}${track}<p>O prêmio é uma carta de efeito Prata ou Ouro.</p>
    <div class="foes">${stop.platinum.foes.map(foe => foeHtml(foe, progress.platinumSeen)).join('')}</div>
    <h3>Sua equipe</h3>${teamOrderHtml()}${itemPickerHtml()}${payButton('Lutar pela platina', stop.platinum.cost, 'platinum', `data-id="${id}"`)}`;
}

// ---------- pessoas e conversas ----------

const npcOf = id => C.npcs.find(npc => npc.id === id);
const NPC_MYSTERY = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="M50 14c14 0 23 10 23 25 0 9-4 17-10 21 14 4 24 14 26 30H11c2-16 12-26 26-30-6-4-10-12-10-21 0-15 9-25 23-25Z"/><text x="50" y="50" text-anchor="middle">?</text></svg>';
const npcFace = npc => `<span class="npc-face">${npc.face ? `<img src="./Assets/${esc(npc.face)}" alt="">` : NPC_MYSTERY}</span>`;
// No torneio, a pessoa aparece recortada sobre o cenário da cidade. Fora dele, com a arte e o fundo de sempre.
const cupArt = npc => `<figure class="cup-scene">${npc.image ? `<img src="../MonCards2/art/torneio/${esc(npc.id)}.webp" alt="${esc(npc.name)}">` : NPC_MYSTERY}</figure>`;
const pickText = list => list[Math.floor(Math.random() * list.length)];
const fillText = text => text.replaceAll('{monstro}', () => def((G.activeMonsters(App.state)[0] || App.state.monsters[0]).id).name).replaceAll('{foco}', formatDuration(App.state.totalMinutes));

// Conversa curta, uma fala por vez. `then` roda no fim ou ao pular.
function openTalk(lines, label, then, cup = false) {
  openSheet('fala', { lines: lines.filter(line => !line.needsFocus || App.state.totalMinutes >= N.focus.minMinutes), index: 0, label, then, cup });
}
function talkSheet({ lines, index, label, cup }) {
  const line = lines[index];
  // Diante de monstros selvagens, quem fala é o jogador, e a imagem é a deles.
  const npc = line.wild ? { name: 'Você' } : npcOf(line.npc);
  const last = index === lines.length - 1;
  return `<div class="talk">${line.wild ? `<figure class="talk-art is-wild">${line.wild.map(id => `<img src="${esc(art(id))}" alt="${esc(def(id).name)}">`).join('')}</figure>` : cup ? cupArt(npc) : `<figure class="talk-art">${npc.image ? `<img src="./Assets/${esc(npc.image)}" alt="">` : NPC_MYSTERY}</figure>`}
    <div class="talk-box" aria-live="polite"><b>${esc(npc.name)}</b><p>${esc(fillText(line.text))}</p></div>
    <div class="row"><button class="btn gold big" type="button" data-act="talk-next">${last ? esc(label) : 'Continuar'}</button>${last ? '' : '<button class="btn alt" type="button" data-act="talk-skip">Pular</button>'}</div>${devSkips(...(App.state.demoDone ? [] : [SKIP_START]), ['talks', 'Não mostrar mais conversas'])}</div>`;
}

// ---------- história ----------

const heardNow = new Set();
// Conversa com variações é uma lista de versões: sorteia uma. As boas-vindas têm uma versão só, sempre a mesma.
const talkLines = id => { const talk = C.story.talks[id]; return Array.isArray(talk?.[0]) ? pickText(talk) : talk; };
const heard = id => heardNow.has(id) || App.state.talks.includes(id);
// Marca a conversa como vista e segue em frente, mesmo se a conexão falhar (aí ela volta na próxima visita).
async function hear(id) {
  if (heardNow.has(id)) return;
  heardNow.add(id);
  await act('talk.seen', { id });
}
// Boas-vindas ao entrar e, para quem está começando, a conversa depois de escolher o monstro.
function tellStory() {
  const state = App.state;
  if (App.sheet || App.scene || Battle.stage || state.focus || state.demoStartedAt) return;
  // Antes de tudo, quem é a pessoa. Quem já jogava antes de a escolha existir a vê uma vez.
  if (!state.hero && !Hero.asked) return chooseHero();
  const id = !heard('boas-vindas') ? 'boas-vindas' : state.starter && !state.demoDone && !heard('primeiro-monstro') ? 'primeiro-monstro' : null;
  if (!id) return;
  openTalk(talkLines(id), 'Continuar', async () => { await hear(id); closeSheet(); tellStory(); });
  App.sheet.must = true;
}
// O que abre ao tocar numa parada: a conversa dela, se ainda não foi vista, ou a própria parada.
function stopEntry(id) {
  const stop = G.stopById(C.region, id);
  const talk = `parada-${id}`;
  const lines = talkLines(talk);
  if (!lines || heard(talk) || !G.isOpen(App.state, stop) || G.progressOf(App.state, id).done) return ['parada', { id }];
  // Parada de história: a conversa é a própria parada. Se a conexão falhar no fim, a janela da parada deixa tentar de novo.
  return ['fala', { lines, index: 0, label: stop.kind === 'story' ? 'Seguir viagem' : 'Continuar', then: async () => { await hear(talk); if (stop.kind !== 'story' || !await handlers.story({ id })) openSheet('parada', { id }); } }];
}
const isWild = stop => stop.kind === 'fight' && stop.id <= C.story.until;
function wildLine(foes, monster) {
  const text = pickText(foes.length > 1 ? [...C.story.wild, ...C.story.wildPair] : C.story.wild);
  return { wild: foes.map(foe => foe.monsterId), text: text.replaceAll('{selvagem}', () => def(foes[0].monsterId).name).replaceAll('{monstro}', () => def(monster.id).name) };
}
function loseTip() {
  const tip = pickText(App.state.team.length > 1 ? [...C.story.lose, ...C.story.loseTeam] : C.story.lose);
  // A primeira dica já fala do descanso.
  return `<p class="lose-tip">${esc(tip)}</p>${tip === C.story.lose[0] ? '' : '<p>Os desmaiados voltam com Reviver ou descansando durante um foco.</p>'}`;
}

// ---------- torneio ----------

const ROUND_SHORT = ['1ª rodada', 'Oitavas', 'Quartas', 'Semi', 'Final'];
function openStopSheet(id) {
  const stop = G.stopById(C.region, id);
  const progress = G.progressOf(App.state, id);
  if (stop.kind === 'tournament' && G.isOpen(App.state, stop) && !progress.intro && !progress.done) {
    return openTalk(C.tournament.intro, 'Entrar no torneio', async () => { if (await act('stop.intro', { stop: id })) openSheet('parada', { id }); }, true);
  }
  openSheet(...stopEntry(id));
}

function tournamentSheet(stop, progress) {
  const index = progress.wins;
  const track = `<ol class="track track--cup">${stop.fights.map((fight, i) => `<li class="${i < index ? 'is-won' : i === index ? 'is-now' : ''}">${i <= index ? npcFace(npcOf(fight.npc)) : '<span class="npc-face is-next">?</span>'}${i < index ? `<i class="cup-check">${icon('check')}</i>` : ''}<span>${ROUND_SHORT[i]}</span>${replayButton(stop.id, i, ROUND_SHORT[i])}</li>`).join('')}</ol>`;
  const head = `${closeButton}<header class="sheet-head"><h2>${esc(stop.name)}</h2></header>${track}`;
  if (progress.done) return `${head}<div class="champion">${mapArt('trofeu')}<p class="done-note">Você venceu o torneio!</p></div>`;
  const fight = stop.fights[index];
  const seen = progress.seen.includes(index);
  return `${head}${cupArt(npcOf(fight.npc))}<p class="cup-round"><b>${esc(fight.round)}</b> contra <b>${esc(npcOf(fight.npc).name)}</b></p>
    <p>${index < stop.fights.length - 1 ? `<span>Esta vitória dá ${N.rewards.cupWin.xp} XP de jogador.</span> ` : ''}<span>Ao vencer a final: ${stop.reward.xp} XP de jogador, ${stop.reward.gold} de ouro, ${stop.reward.brilhos} Brilhos e uma carta ${stop.reward.card}.</span></p>
    <div class="foes">${fight.foes.map(foe => foeHtml(foe, seen)).join('')}</div>
    <h3>Sua equipe</h3>${teamOrderHtml()}${itemPickerHtml()}
    ${payButton('Lutar', stop.cost, 'fight', `data-id="${stop.id}"`)}`;
}

// A arena do torneio com o adversário da final atrás, a equipe na frente e o troféu.
function winSceneHtml() {
  const last = npcOf(C.region.stops.find(stop => stop.kind === 'tournament').fights.at(-1).npc);
  return `<figure class="win-scene">${last.image ? `<img class="win-foe" src="../MonCards2/art/torneio/${esc(last.id)}.webp" alt="${esc(last.name)}">` : ''}<span class="win-team">${G.activeMonsters(App.state).map(monster => `<img class="${def(monster.id).facing === 'right' ? '' : 'is-mirrored'}" src="${esc(art(monster.id, monster.variant))}" alt="${esc(def(monster.id).name)}">`).join('')}</span><img class="win-cup" src="../MonCards2/art/trofeu.webp" alt=""></figure>`;
}
const championSheet = ({ gold, xp, brilhos, cards = [] }) => `<header class="sheet-head"><h2>Você venceu!</h2></header>${winSceneHtml()}
    <p class="big-gain">${COIN}<b>+${gold}</b><span>de ouro</span></p><p class="focus-gold">${BRILHO}<b>+${brilhos}</b> <span>Brilhos</span></p>${cards.map(id => cardChip(cardDef(id))).join('')}<p>E mais <b>${xp} XP</b> de jogador.</p><div class="sheet-foot"><button class="btn gold big" type="button" data-act="close">Guardar prêmio</button></div>`;

const levelUpsHtml = list => (list?.length ? `<ul class="gains">${list.map(item => `<li>${esc(def(item.id).name)} subiu para o <b>nível ${item.to}</b></li>`).join('')}</ul>` : '');

function trainedSheet({ xp, levelUps }) {
  const [monster] = G.activeMonsters(App.state);
  return `<header class="sheet-head"><h2>Treino concluído!</h2></header><div class="camp drill" data-mode="treino"><div class="camper">${camperArt(monster)}<img class="camper-dummy" src="./Assets/UI/boneco-treino.webp" alt=""></div></div>
    ${trainedHtml(xp, levelUps)}<button class="btn gold big" type="button" data-act="first-fight">Ir para a primeira luta</button>`;
}

function portalSheet() {
  const last = C.region.stops[C.region.stops.length - 1];
  const reached = G.progressOf(App.state, last.id).done;
  return `${closeButton}<header class="sheet-head"><h2>Próximo mundo</h2></header><div class="closed">${symbolPic('proximo-mundo', 'prize-art')}
    <p>${reached ? 'Você venceu o último chefe! O próximo mundo ainda está sendo construído.' : 'Existe outro mundo depois deste. O último chefe guarda a passagem.'}</p></div>`;
}

// Quem treinou, na própria carta, com a barra de XP indo de onde estava até onde chegou.
function trainedHtml(gain, levelUps, rested = []) {
  const team = G.activeMonsters(App.state).filter(monster => !rested.some(item => item.instanceId === monster.instanceId));
  if (!gain || !team.length) return '';
  return `<ul class="trained">${team.map(monster => {
    const need = MC2Engine.xpForNext(monster.level);
    const max = monster.level >= N.maxMonsterLevel;
    const up = levelUps?.find(item => item.instanceId === monster.instanceId);
    const now = max ? 100 : 100 * monster.xp / need;
    return `<li class="${up ? 'is-up' : ''}"><span class="trained-art"><img src="./Assets/${esc(cardArt({ monster: monster.id, variant: monster.variant }).replace(/^\.\/Assets\//, ''))}" alt=""><i>N${monster.level}</i></span><b>${esc(def(monster.id).name)}</b>
      <span class="trained-xp"><i style="--from:${up ? 0 : Math.max(0, 100 * (monster.xp - gain) / need)}%;width:${now}%"></i></span>${max && !up ? '<small>Nível máximo</small>' : `<small>+${gain} XP</small>`}${up ? '<small>Subiu de nível</small>' : ''}</li>`;
  }).join('')}</ul>`;
}

function focusSheet(data) {
  return `<header class="sheet-head"><h2>${data.demo ? 'Muito bem!' : data.complete ? 'Foco concluído!' : 'Foco encerrado'}</h2></header>
    <p class="big-gain">${BOLT}<b>+${data.energy}</b><span>de energia</span></p>
    ${data.gold ? `<p class="focus-gold">${COIN}<b>+${data.gold}</b> <span>de ouro</span>${data.brilhos ? `${BRILHO}<b>+${data.brilhos}</b> <span>${data.brilhos === 1 ? 'Brilho' : 'Brilhos'}</span>` : ''}</p>` : ''}
    ${data.demo ? '' : `<p>${formatDuration(data.minutes)} de foco.</p>`}${trainedHtml(data.xp, data.levelUps, data.rested)}
    ${data.rested?.length ? `<div class="heal-now is-summary">${data.rested.map(item => { const monster = App.state.monsters.find(own => own.instanceId === item.instanceId) || { id: item.id }; const up = data.levelUps?.some(level => level.instanceId === item.instanceId); return `<figure>${healCard(monster, item.to < 1 ? 'rest' : 'full', item.to, item.from)}<figcaption><b>${esc(def(item.id).name)}</b><small>HP ${Math.round(item.from * 100)}% → ${Math.round(item.to * 100)}%</small>${item.xp && (up || monster.level < N.maxMonsterLevel) ? `<small class="rest-xp">+${item.xp} XP</small>` : ''}</figcaption></figure>`; }).join('')}</div>` : ''}${levelUpsHtml(data.levelUps?.filter(item => data.rested?.some(tired => tired.instanceId === item.instanceId)))}
    ${data.streakGrew ? `<p class="streak-line">${FLAME} Sequência: <b>${data.streak} ${data.streak === 1 ? 'dia' : 'dias'}</b></p>` : ''}
    ${data.duos?.length ? `<ul class="duo-gains">${data.duos.slice(0, 4).map(duo => `<li>${avatarHtml(duo.person.profile)}<span>Em dupla com ${nameHtml(duo.person)}</span>${DUO_FLAME}<b>${daysText(duo.count)}</b></li>`).join('')}</ul>` : ''}
    <div class="sheet-foot">${data.demo ? '<button class="btn gold big" type="button" data-act="to-haven">Ir para o Santuário</button>' : `<div class="foot-pair">${[App.world, App.world === 'mapa' ? 'santuario' : 'mapa'].map((view, index) => `<button class="btn ${index ? 'alt' : 'gold'}" type="button" data-act="${view === 'mapa' ? 'to-map' : 'to-haven'}">${icon(view === 'mapa' ? 'map' : 'grove')}<span>${WORLD_NAMES[view]}</span></button>`).join('')}</div>`}${data.demo || (social()?.friends.length || 0) > 2 ? '' : `<button class="btn alt" type="button" data-act="share-link">${icon('friends')} Convide alguém para focar com você</button>`}</div>`;
}

function stopFocusSheet() {
  return `<header class="sheet-head"><h2>Encerrar o foco agora?</h2></header><p>Você ganha energia e XP pelos minutos que já completou.</p>
    <div class="row"><button class="btn" type="button" data-act="close">Continuar focando</button><button class="btn alt" type="button" data-act="confirm-stop">Encerrar</button></div>`;
}

const UNLOCK_TEXT = {
  effectCards: `Cartas de efeito, para monstros do nível ${N.cardSlotLevels[0]} em diante`, secondSlot: '2º lugar na equipe', platinum: 'Lutas de platina nas paradas concluídas',
  thirdSlot: '3º lugar na equipe', shop: 'Loja, com ovos, cura, itens para as lutas e capas', freeEgg: '1 ovo grátis, esperando na Loja'
};
// Aberta pelo nível, no alto da tela.
function myLevelSheet() {
  const { xp } = App.state;
  const level = G.playerLevel(xp);
  const next = N.player.levels[level];
  const base = N.player.levels[level - 1];
  const coming = Object.entries(N.player.unlocks).filter(([, at]) => at > level).sort((a, b) => a[1] - b[1]);
  return `${closeButton}<header class="sheet-head"><h2>Nível ${level}</h2></header>
    <div class="xp"><span class="hud-bar"><i style="width:${next ? 100 * (xp - base) / (next - base) : 100}%"></i></span></div>
    <p>${next ? `${xp}/${next} XP para o nível ${level + 1}` : 'Nível máximo desta versão'}</p><p class="muted">Você ganha XP de jogador vencendo lutas.</p>
    ${coming.length ? `<h3>O que vem depois</h3><ul class="unlocks">${coming.map(([name, at]) => `<li><b>Nível ${at}</b><span>${UNLOCK_TEXT[name]}</span></li>`).join('')}</ul>` : ''}`;
}

// Regras que a pessoa precisa para montar a equipe. Os elementos vêm dos mesmos dados da luta.
function helpSheet() {
  return `${closeButton}<header class="sheet-head"><h2>Como funciona</h2></header><div class="help">
    <h3>Foco</h3><p>O tempo continua contando com o app fechado. Quem está machucado recupera a vida primeiro e depois treina.</p>
    <h3>Elementos</h3><p>Cada elemento bate mais forte em alguns e mais fraco em quem leva vantagem sobre ele.</p>
    <ul class="help-elements">${Object.keys(C.elements.advantages).map(element => `<li>${elementIcon(element)}<b>${esc(element)}</b><span>vence</span>${strongAgainst(element).map(other => `${elementIcon(other)}<b>${esc(other)}</b>`).join('')}</li>`).join('')}</ul>
    <h3>Lutas</h3><p>Os monstros atacam sozinhos. Você escolhe a hora de usar o poder e de trocar de monstro.</p><p>Quem entra numa troca perde o primeiro ataque, e a próxima troca só abre depois de 3 ataques. Quem entra porque o outro desmaiou não perde nada.</p><p>No Auto, os poderes saem sozinhos, mas usar na hora certa rende mais. Pular termina a luta no Auto.</p><p>Nos duelos com amigos, os dois lados lutam no Auto.</p>
    <h3>Atributos</h3><dl class="help-stats"><div><dt>HP</dt><dd>Quanto dano o monstro aguenta.</dd></div><div><dt>ATQ</dt><dd>Força dos golpes.</dd></div><div><dt>DEF</dt><dd>Reduz o dano recebido.</dd></div><div><dt>VEL</dt><dd>Mais chance de agir primeiro e de acertar golpes críticos em quem é mais lento.</dd></div></dl>
    <h3>Vida</h3><p>A vida continua de uma luta para a outra. Vencer devolve metade, descansar durante um foco recupera e, a cada dia novo, todos acordam com a vida cheia.</p></div>`;
}

function levelSheet({ to, unlocks }) {
  return `<header class="sheet-head"><h2>Você subiu de nível</h2></header><p class="level-plate"><s aria-hidden="true">${to - 1}</s><b aria-label="Nível ${to}">${to}</b></p>
    ${unlocks.length ? `<p>Você desbloqueou:</p><ul class="unlocks">${unlocks.map(name => `<li>${UNLOCK_TEXT[name]}</li>`).join('')}</ul>` : ''}
    <button class="btn gold big" type="button" data-act="close">Continuar</button>`;
}

const RARITY_CLASS = { Bronze: 'bronze', Prata: 'prata', Ouro: 'ouro' };
const BONUS_NAMES = { attack: 'ATQ', defense: 'DEF', hp: 'HP', speed: 'VEL', elementDamage: 'Dano elemental', resistance: 'Resistência' };
const bonusText = card => Object.entries(card.bonus).map(([key, value]) => `+${value}${['elementDamage', 'resistance'].includes(key) ? '%' : ''} ${BONUS_NAMES[key]}`).join(' · ');
const cardChip = (card, inner = '') => `<div class="card-chip is-${RARITY_CLASS[card.rarity]}"><img src="./Assets/${esc(card.image)}" alt=""><div><b>${esc(card.name)}</b><small>${esc(bonusText(card))}</small></div>${inner}</div>`;

function rewardSheet({ title, gold, brilhos, cards = [], monster, item, chest }) {
  return `<header class="sheet-head"><h2>${esc(title)}</h2></header>
    ${chest ? `<figure class="chest-scene">${symbolPic('bau-aberto')}${gold ? `<figcaption>${COIN}<b>+${gold}</b><span>de ouro</span></figcaption>` : ''}</figure>` : gold ? `<p class="big-gain">${COIN}<b>+${gold}</b><span>de ouro</span></p>` : ''}${brilhos ? `<p class="focus-gold">${BRILHO}<b>+${brilhos}</b> <span>Brilhos</span></p>` : ''}
    ${cards.map(id => cardChip(cardDef(id))).join('')}
    ${item ? `<div class="card-chip">${itemIcon(item)}<div><b>${esc(G.itemById(item).name)}</b>${G.itemById(item).bonus ? `<small>${esc(G.itemById(item).text)}, em uma luta</small>` : `<small>${esc(G.itemById(item).text)}</small>`}</div></div>` : ''}
    ${monster ? `<div class="reveal-card">${monsterCard(monster, 'medium')}</div>` : ''}
    ${cards.length && !G.unlocked(App.state, 'effectCards') ? `<p class="muted">Você poderá equipar cartas no nível ${N.player.unlocks.effectCards}.</p>` : ''}${cards.length ? cardSlotNote() : ''}
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="close">Guardar prêmio</button></div>`;
}

// Sem nenhum monstro com espaço, a carta ainda não serve: a tela diz quando vai servir.
const cardSlotNote = () => (App.state.monsters.some(monster => G.cardSlots(monster.level)) ? '' : `<p class="muted">Cada monstro abre o primeiro espaço para cartas no nível ${N.cardSlotLevels[0]} dele.</p>`);

// O ovo abre com toques, como no MonCards.
const EGG_TAPS = 4;
function eggSheet({ monster, taps = 0, open = false, special = false }) {
  if (open) {
    return `<header class="sheet-head"><small>${App.state.monsters.some(item => item.id === monster.id && item.instanceId !== monster.instanceId) ? 'Mais um deste monstro' : 'Monstro novo'}</small><h2>${esc(def(monster.id).name)}</h2></header><div class="reveal-card">${monsterCard(monster, 'medium')}</div>
      <p>${App.state.team.includes(monster.instanceId) ? 'Ele já entrou na sua equipe.' : 'Ele está na reserva.'}</p><div class="sheet-foot"><button class="btn gold big" type="button" data-act="close">Continuar</button></div>`;
  }
  return `<header class="sheet-head"><h2>Toque para abrir!</h2></header><button class="egg-tap" type="button" data-act="tap-egg" data-taps="${taps}" aria-label="Tocar no ovo"><img src="./Assets/Eggs/${special ? 'costantheon' : 'basico'}.webp" alt=""></button>`;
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

// Nas listas, o XP é só a linha dourada embaixo da vida; os números ficam na carta aberta.
function xpLine(monster) {
  const need = MC2Engine.xpForNext(monster.level);
  const max = monster.level >= N.maxMonsterLevel;
  return `<span class="xp-line" role="img" aria-label="${max ? 'Nível máximo' : `${monster.xp}/${need} XP`}"><i style="width:${max ? 100 : 100 * monster.xp / need}%"></i></span>`;
}

function monstersHtml() {
  const state = App.state;
  const slots = G.teamSlots(state);
  const reserve = state.monsters.filter(monster => !state.team.includes(monster.instanceId));
  const empty = Array.from({ length: 3 - state.team.length }, (_, index) => {
    const slot = state.team.length + index + 1;
    return `<div class="slot-empty">${slot > slots ? `${icon('lock')}<small>Abre no seu nível ${slot === 2 ? N.player.unlocks.secondSlot : N.player.unlocks.thirdSlot}</small>` : '<small>Lugar livre</small>'}</div>`;
  }).join('');
  const tile = monster => `<div class="tile${G.lifeOf(monster) ? '' : ' is-faint'}"><div class="tile-card">${monsterCard(monster, 'small', { selectionId: monster.instanceId })}${G.lifeOf(monster) ? '' : '<b class="faint-tag">Desmaiado</b>'}</div>${lifeHtml(monster, null, false)}${xpLine(monster)}</div>`;
  return `<section class="collection"><h1>Sua equipe</h1><div class="tiles is-team">${G.activeMonsters(state).map(tile).join('')}${empty}</div>
    ${reserve.length ? `<h2>Na reserva</h2><div class="tiles">${reserve.map(tile).join('')}</div>` : ''}
    ${Object.keys(state.cards).length ? `<h2>Cartas de efeito</h2><div class="chips">${Object.entries(state.cards).map(([id, count]) => cardChip(cardDef(id), count > 1 ? `<span class="count">×${count}</span>` : '')).join('')}</div>${cardSlotNote()}` : ''}</section>`;
}

function monsterSheet({ id }) {
  const state = App.state;
  const monster = state.monsters.find(item => item.instanceId === id);
  const active = state.team.includes(id);
  // Com a equipe cheia, quem entra ocupa o lugar do último: o botão diz de quem.
  const full = state.team.length >= G.teamSlots(state);
  const last = G.activeMonsters(state).at(-1);
  const slots = G.cardSlots(monster.level);
  const free = slots - monster.equipment.length;
  const nextSlot = N.cardSlotLevels.find(level => level > monster.level);
  const canUse = G.unlocked(state, 'effectCards');
  return `${closeButton}<div class="monster-layout"><div class="monster-life"><h3>Vida</h3>${lifeHtml(monster)}${careButton(monster)}</div><div class="reveal-card">${monsterCard(monster, 'large')}${xpHtml(monster)}</div><div>
    <button class="btn ${active ? 'alt' : 'gold'}" type="button" data-act="toggle-team" data-id="${esc(id)}">${active ? 'Tirar da equipe' : full ? `Entrar no lugar de ${esc(def(last.id).name)}` : 'Pôr na equipe'}</button>
    ${moodRow(monster)}
    <h3>Cartas de efeito <small>${monster.equipment.length}/${slots}</small></h3>
    ${monster.equipment.map((cardId, index) => cardChip(cardDef(cardId), `<button type="button" data-act="unequip" data-id="${esc(id)}" data-index="${index}">Tirar</button>`)).join('')}
    ${!canUse ? `<p class="muted">Abrem no seu nível ${N.player.unlocks.effectCards}.</p>` : free > 0
      ? (Object.keys(state.cards).length ? `${Object.keys(state.cards).map(cardId => cardChip(cardDef(cardId), `<button type="button" data-act="equip" data-id="${esc(id)}" data-card="${esc(cardId)}">Equipar</button>`)).join('')}` : '<p class="muted">Você não tem cartas livres.</p>')
      : nextSlot ? `<p class="muted">Um espaço abre no nível ${nextSlot} deste monstro.</p>` : ''}
    ${feedHtml(monster)}
  </div></div>`;
}

// Outras cartas do mesmo monstro que podem virar XP para esta (opcional), como no MonCards.
function feedHtml(monster) {
  const others = App.state.monsters.filter(item => item.id === monster.id && item !== monster);
  if (!others.length) return '';
  const maxed = monster.level >= N.maxMonsterLevel;
  return `<h3>Dar XP com outra carta</h3><p class="muted">${maxed ? 'Esta carta já está no nível máximo.' : 'A carta usada some, e as cartas de efeito equipadas nela voltam para a sua coleção.'}</p>
    ${maxed ? '' : `<div class="feed-list">${others.map(item => `<div class="card-chip"><img src="${esc(art(item.id, item.variant))}" alt=""><div><b>${esc(def(item.id).name)}</b><small>Nível ${item.level}</small>${App.state.team.includes(item.instanceId) ? '<small>Na equipe</small>' : ''}</div><button type="button" data-act="feed" data-id="${esc(monster.instanceId)}" data-source="${esc(item.instanceId)}">+${G.feedXpOf(item)} XP</button></div>`).join('')}</div>`}`;
}

// ---------- lutas ----------

const cupSides = cup => ({ me: { icon: avatarHtml(myProfile()), name: social()?.me.displayName || MonCardsI18n.tr('Você') }, foe: { icon: npcFace(npcOf(cup.npc)), name: npcOf(cup.npc).name } });
const fightTitle = (stop, key) => (stop.kind === 'tournament' ? stop.fights[key].round : stop.kind === 'boss' ? 'Chefe' : key === 'platinum' ? 'Platina' : `Luta ${key + 1}`);

async function fight(id, platinum = false) {
  const result = await act(platinum ? 'stop.platinum' : 'stop.fight', { stop: id, item: chosenItem(), live: true });
  if (!result) { if (App.state.fight && !App.stale) resumeFight(true); return; }
  App.use = null;
  playFight(result.fight);
}
// Joga a luta que está aberta no servidor (`state.fight`). A energia já foi gasta; o resultado sai no fim, com os toques da pessoa.
function playFight(live, resume = null) {
  const { stop: id, key } = live;
  const stop = G.stopById(C.region, id);
  const platinum = key === 'platinum';
  const [first] = live.mine;
  const cup = stop.kind === 'tournament' ? { ...stop.fights[key], lines: C.tournament.fights[key] } : null;
  const start = () => {
    $('#sheet').close();
    App.sheet = null;
    openLive({
      cup: Boolean(cup), stop: id, person: cup && npcOf(cup.npc).name, sides: cup && cupSides(cup), title: fightTitle(stop, key), teams: G.fightTeams(live, C), seed: live.seed, resume,
      async finish(commands) {
        for (let i = 0; App.busy && i < 100; i++) await new Promise(done => { setTimeout(done, 100); });
        const result = await act('fight.finish', { seed: live.seed, commands });
        if (result) return { winner: result.winner, ...fightResult(stop, cup, platinum, result) };
        if (App.state.fight) return null;
        // O servidor já tinha confirmado esta luta (a resposta se perdeu, ou ela terminou em outro aparelho).
        const winner = G.replayOf(App.state, id, key, C)?.winner ?? null;
        return { winner, resultHtml: winner === 0 ? '<p>Esta luta já estava guardada. O que você ganhou já está na sua conta.</p>' : '<p>Esta luta já estava guardada.</p>', actionsHtml: '<button class="btn gold" type="button" data-act="leave">Voltar à Jornada</button>' };
      }
    });
  };
  // A frase vem depois de a luta já valer: antes, ela mostraria quem é o "?" sem gastar energia.
  if (resume || !isWild(stop) || platinum) return start();
  openTalk([wildLine(stop.fights[key].foes, { id: first.monsterId })], 'Lutar!', start);
  App.sheet.must = true;
}
// Uma luta ficou aberta (o site fechou no meio, ou a resposta do servidor se perdeu): ela volta para a tela e continua de onde parou.
// `force`: mesmo com uma janela aberta, que é fechada quando a luta começa.
function resumeFight(force = false) {
  const live = App.state?.fight;
  if (!live || App.scene === 'treino' || Battle.stage || App.busy || (App.sheet && (!force || App.sheet.must))) return false;
  if (App.view === 'santuario') App.view = 'mapa';
  playFight(live, Live.saved(live.seed));
  return true;
}
// Por garantia: com uma luta aberta e nada na frente, ela aparece sozinha.
setInterval(() => { if (!document.hidden && !App.stale && Date.now() - Live.left > 20000) resumeFight(); }, 3000);

function fightResult(stop, cup, platinum, result) {
  const { id } = stop;
  const draw = result.winner === null;
  const { won, rewards, done } = result;
  if (result.levelUp) App.pending.push(['nivel', result.levelUp]);
  if (won && platinum) App.pending.push(['premio', { title: 'Platina conquistada!', gold: rewards.gold, brilhos: rewards.brilhos, cards: rewards.cards }]);
  if (cup && done) {
    App.pending.unshift(['fala', { lines: C.tournament.champion, index: 0, label: 'Receber o prêmio', then: closeSheet, cup: true }], ['campeao', rewards]);
  }
  // O presente vem por último, depois do nível e dos prêmios.
  if (rewards?.cover) App.pending.push(['capa', { cover: rewards.cover }]);
  const cupLine = cup ? `<div class="npc-line">${npcFace(npcOf(cup.npc))}<p><b>${esc(npcOf(cup.npc).name)}:</b> ${esc(fillText(pickText(won ? cup.lines.win : cup.lines.lose)))}</p></div>` : '';
  const again = G.energyOf(App.state) >= (platinum ? stop.platinum.cost : stop.cost);
  const resultHtml = cup ? `${cupLine}${won && !done ? `<p>Você avançou! Próxima luta: ${esc(stop.fights[result.index + 1].round.toLowerCase())}.</p>` : ''}` : won
    ? `<ul class="bf-prizes">${rewards.gold ? `<li class="is-gold">${COIN}<b>+${rewards.gold}</b><span>de ouro</span></li>` : ''}${rewards.brilhos ? `<li class="is-gold">${BRILHO}<b>+${rewards.brilhos}</b><span>${rewards.brilhos === 1 ? 'Brilho' : 'Brilhos'}</span></li>` : ''}${rewards.item ? `<li>${itemIcon(rewards.item)}<b>${esc(G.itemById(rewards.item).name)}</b><span>+1</span></li>` : ''}${platinum ? '' : (rewards.cards || []).map(id => `<li class="is-card"><img src="./Assets/${esc(cardDef(id).image)}" alt=""><b>${esc(cardDef(id).name)}</b><span>Carta de efeito</span></li>`).join('')}</ul>`
    : draw ? '<p>Ninguém venceu a tempo. A luta não conta como vitória.</p>' : isWild(stop) && !platinum ? loseTip() : '<p>Os desmaiados voltam com Reviver ou descansando durante um foco.</p>';
  // Quem já estava quase cheio recupera menos: a frase diz o que aconteceu de verdade.
  const healed = !won ? '' : G.activeMonsters(App.state).every(monster => G.lifeOf(monster) >= 1) ? 'Sua equipe está com a vida cheia.' : 'Sua equipe recuperou metade da vida.';
  const wonHtml = !won ? '' : `<p>${cup && done ? '' : `<span>+${rewards.xp} XP de jogador</span><br>`}<span>${healed}</span></p>`;
  const actionsHtml = won
    ? (platinum || done ? '<button class="btn gold" type="button" data-act="leave">Voltar à Jornada</button>'
      : `<button class="btn gold" type="button" data-act="next" data-id="${id}">Próxima luta</button><button class="btn alt" type="button" data-act="leave">Jornada</button>`)
    : `<button class="btn gold" type="button" data-act="next" data-id="${id}">${again ? 'Preparar de novo' : 'Ver a parada'}</button><button class="btn alt" type="button" data-act="leave">Jornada</button>`;
  return { resultHtml: resultHtml + wonHtml, actionsHtml };
}

// Assiste de novo a uma luta do mapa. Só mostra: não gasta energia, não dá prêmio e não fala com o servidor.
function watchReplay(id, key) {
  const result = G.replayOf(App.state, id, key, C);
  if (!result) return toast('As regras mudaram desde esta luta, e ela não pode mais ser mostrada como foi.');
  const stop = G.stopById(C.region, id);
  const cup = stop.kind === 'tournament' ? stop.fights[key] : null;
  $('#sheet').close();
  App.sheet = null;
  (result.live ? openLive : openBattle)({
    ...(result.live ? { teams: result.input, seed: result.seed, commands: result.commands } : { result }), cup: Boolean(cup), stop: id, person: cup && npcOf(cup.npc).name, sides: cup && cupSides(cup), back: id, title: fightTitle(stop, key),
    resultHtml: '', actionsHtml: `<button class="btn gold" type="button" data-act="next" data-id="${id}">Voltar à parada</button>`
  });
}

function closeBattle() { if (Battle.replay?.back !== undefined) leaveBattle(Battle.replay.back); else if ($('#bfResult').hidden) (Battle.replay.live ? skipLive : skipToEnd)(); else leaveBattle(); }
function leaveBattle(nextStop) {
  Live.left = Date.now();
  closeReplay();
  render();
  if (App.view === 'mapa' && !nextStop) scrollToCurrent();
  if (!nextStop && !App.pending.length) { refocus(App.opener); App.opener = null; showNews(); }
  if (nextStop) App.pending.push(['parada', { id: nextStop }]);
  if (App.pending.length) { const [kind, data] = App.pending.shift(); openSheet(kind, data); }
}

// ---------- conta ----------

// ---------- temas ----------
const THEME_NAMES = { azul: 'Azul', claro2: 'Claro', cinza: 'Cinza' };
const themesHtml = () => `<div class="themes" role="group" aria-label="Tema">${N.themes.map(id => `<button type="button" data-act="theme" data-theme="${id}" aria-pressed="${MC2Tema.now === id}"><i class="theme-pic is-${id}" aria-hidden="true"></i><span>${THEME_NAMES[id]}</span></button>`).join('')}</div>`;
// Aparece uma vez, até a pessoa escolher. Tocar já mostra como fica.
const themeSheet = () => `<header class="sheet-head"><h2>Escolha o tema</h2></header>${themesHtml()}<p class="muted">Dá para trocar depois, na Conta.</p><div class="sheet-foot"><button class="btn gold big" type="button" data-act="theme-done">Usar este tema</button></div>`;
// O agradecimento do dono a quem já jogava (N.thanks).
const thanksSheet = () => `<header class="sheet-head"><h2>Obrigado por estar aqui!</h2></header><div class="thanks">
  <p>Oi! Aqui é o Isaac. Muito obrigado por usar o MonCards. Você está me ajudando em um projeto muito importante para mim.</p>
  <p>Desculpe pela mudança tão grande no visual. O jogo ainda é uma versão de testes, então mudanças assim podem acontecer com frequência.</p>
  <p>Para agradecer a sua ajuda, separei um presente para você.</p></div>
  <div class="sheet-foot"><button class="btn gold big" type="button" data-act="take-thanks">${`Receber ${N.thanks.gold} de ouro`} ${COIN}</button></div>`;

// O presente de Ano Novo (N.newYear).
const newYearSheet = () => `<header class="sheet-head"><h2>Feliz Ano Novo!</h2></header><div class="thanks">
  <p>Que 2027 seja um ano de muito foco e de grandes vitórias.</p>
  <p>Para começar bem, aqui está um presente para você.</p></div>
  <ul class="given"><li>${COIN}<b>+${N.newYear.gold}</b><span>de ouro</span></li><li>${BRILHO}<b>+${N.newYear.brilhos}</b><span>Brilhos</span></li></ul>
  <div class="sheet-foot"><button class="btn gold big" type="button" data-act="take-newyear">Receber presente</button></div>`;

function accountSheet() {
  const me = App.social?.me || {};
  const local = Net.mode === 'local';
  const part = App.accountPart || 'jogo';
  const parts = {
    perfil: () => `<button class="btn alt" type="button" data-go="nome">Mudar o nome</button>
    <button class="btn alt" type="button" data-act="choose-hero">Trocar de personagem</button>
    ${local ? '' : '<button class="btn alt" type="button" data-go="senha">Alterar senha</button><button class="btn alt" type="button" data-act="sign-out">Sair desta conta</button>'}
    <div class="account-danger"><button class="btn danger" type="button" data-act="reset-account">Recomeçar o jogo</button>${local ? '' : '<button class="btn danger" type="button" data-go="excluir">Excluir conta</button>'}</div>`,
    jogo: () => `<label class="notice-hour">Idioma <select id="language"><option value="pt" translate="no" ${MonCardsI18n.lang === 'pt' ? 'selected' : ''}>Português</option><option value="en" translate="no" ${MonCardsI18n.lang === 'en' ? 'selected' : ''}>English</option></select></label>
    <h3>Tema</h3>${themesHtml()}
    ${soundHtml()}
    ${graphicsHtml()}
    ${noticesHtml()}`,
    ajuda: () => `<button class="btn alt" type="button" data-go="ajuda">Como funciona</button>
    <a class="btn alt" href="../MonCards/privacidade${MonCardsI18n.lang === 'en' ? '-en' : ''}.html" target="_blank" rel="noopener">Política de Privacidade</a>
    ${devOn() ? '<button class="btn alt" type="button" data-go="testes">Testes</button>' : ''}`
  };
  return `${closeButton}<header class="sheet-head"><h2>Conta</h2>${me.username ? `<small translate="no">${esc(me.displayName)} · @${esc(me.username)}</small>` : ''}</header>
    <div class="segmented" role="group" aria-label="Partes da Conta">${[['perfil', 'Perfil'], ['jogo', 'Jogo'], ['ajuda', 'Ajuda']].map(([id, label]) => `<button type="button" data-act="account-part" data-part="${id}" aria-pressed="${part === id}">${label}</button>`).join('')}</div>
    <div class="account-links">${parts[part]()}</div>`;
}
const renameSheet = () => `${closeButton}<header class="sheet-head"><h2>Mudar o nome</h2></header><form id="renameForm" class="account-form"><label for="newName">Nome que os amigos veem</label><input id="newName" name="displayName" maxlength="30" required autocomplete="off" value="${esc(App.social?.me.displayName)}"><p class="field-error" role="alert"></p><button class="btn gold big">Salvar</button></form>`;
const passwordSheet = () => `${closeButton}<header class="sheet-head"><h2>Alterar senha</h2></header><form id="passwordForm" class="account-form"><label for="newPassword">Nova senha (mínimo 8 caracteres)</label><input id="newPassword" name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" required><p class="field-error" role="alert"></p><button class="btn gold big">Salvar nova senha</button></form>`;
const deleteSheet = () => `${closeButton}<header class="sheet-head"><h2>Excluir a conta?</h2></header><p>Isto apaga para sempre o seu perfil, os monstros, as capas, as conquistas, os amigos, as mensagens e tudo o que você tinha no MonCards antigo. Não dá para desfazer.</p>
  <form id="deleteForm" class="account-form"><label for="deleteWord">Para confirmar, digite EXCLUIR</label><input id="deleteWord" name="word" autocomplete="off" autocapitalize="characters" spellcheck="false" required><p class="field-error" role="alert"></p><button class="btn danger big">Excluir minha conta</button></form>`;
// Nome, senha e exclusão são da conta, a mesma do cadastro.
async function submitAccount(form) {
  const fields = Object.fromEntries(new FormData(form));
  const problem = form.querySelector('.field-error');
  const button = form.querySelector('.btn');
  problem.textContent = '';
  if (form.id === 'deleteForm' && !['EXCLUIR', MonCardsI18n.tr('EXCLUIR')].includes(fields.word.trim().toUpperCase())) { problem.textContent = 'Digite EXCLUIR para confirmar.'; return; }
  button.disabled = true;
  try {
    if (form.id === 'renameForm') { App.social.me.displayName = (await Net.rename(fields.displayName.trim())) || fields.displayName.trim(); toast('Nome atualizado.'); openSheet('conta'); return; }
    if (form.id === 'passwordForm') { await Net.password(fields.password); toast('Senha atualizada.'); openSheet('conta'); return; }
    await Net.deleteAccount();
    await PushNotices.disable();
    await Net.signOut().catch(() => {});
    location.replace(MC2Net.LOGIN);
  } catch (error) { problem.textContent = error.code ? error.message : 'Algo deu errado aqui. Tente de novo.'; button.disabled = false; }
}

// ---------- ferramentas de teste (só no modo local) ----------

// Compara a nitidez da Jornada, das lutas e do Santuário (mundo/src/1base.js).
const SHARP = { nitido: 'Imagem: nítida', medio: 'Imagem: média', pixel: 'Imagem: pixelada' };
const sharpness = () => stored('moncards2-nitidez') || 'nitido';
function devSheet() {
  const { state } = App;
  return `${closeButton}<header class="sheet-head"><small>Só nesta versão</small><h2>Testes</h2></header>
    <div class="dev"><h3>Ganhar</h3><button class="btn" type="button" data-dev="energy">+10 de energia</button><button class="btn" type="button" data-dev="xp">+60 XP para a equipe</button><button class="btn" type="button" data-dev="gold">+150 de ouro</button><button class="btn" type="button" data-dev="brilhos">+20 Brilhos</button><button class="btn" type="button" data-dev="santuario">Santuário completo</button><button class="btn" type="button" data-dev="capa">Uma capa surpresa</button><button class="btn" type="button" data-dev="card">Uma carta de efeito</button><button class="btn" type="button" data-dev="hurt">Machucar a equipe</button>
    <h3>Mundo em 3D</h3><button class="btn" type="button" data-dev="sharp">${SHARP[sharpness()]}</button>
    <h3>Pular</h3><button class="btn" type="button" data-dev="start" ${state.demoDone ? 'disabled' : ''}>Pular todo o começo</button>${state.demoDone ? '<p class="muted">Você já passou do começo. Para ver de novo, recomece.</p>' : ''}<button class="btn" type="button" data-dev="talks">Não mostrar mais conversas</button>
    <h3>Tempo</h3>${Net.mode === 'local' ? '<button class="btn" type="button" data-dev="day">Avançar 1 dia</button>' : ''}<button class="btn" type="button" data-dev="focus">Fazer 20 minutos de foco</button>
    <h3>Ir para uma parada</h3><p class="muted">Monta uma equipe parecida com a de quem chega lá focando 45 minutos por dia. Troca o seu progresso atual.</p>
    <select id="devStop" aria-label="Parada">${C.region.stops.map(stop => `<option value="${stop.id}">${stop.id ? `Parada ${stop.id} · ` : ''}${KIND_NAMES[stop.kind]}${ROUTE_NAMES[stop.route] ? ` (${ROUTE_NAMES[stop.route].toLowerCase()})` : ''}</option>`).join('')}</select><button class="btn" type="button" data-dev="jump">Ir</button>
    <h3>Recomeçar</h3><button class="btn alt" type="button" data-dev="restart">Apagar tudo e recomeçar</button></div>`;
}
const restartSheet = () => `<header class="sheet-head"><h2>Recomeçar do zero?</h2></header><p>O progresso desta versão de teste será apagado.</p>
  <div class="row"><button class="btn" type="button" data-act="close">Cancelar</button><button class="btn alt" type="button" data-dev="restart-yes">Recomeçar</button></div>`;

async function devAction(name, id) {
  if (!devOn() || App.busy) return;
  const state = App.state;
  if (name === 'energy') state.energyPoints += 10 * N.energy.pointsPerEnergy;
  if (name === 'gold') state.gold += 150;
  if (name === 'brilhos') state.brilhos += 20;
  if (name === 'capa') {
    const cover = N.covers.list.find(item => !state.covers.owned.includes(item));
    if (!cover) return toast('Você já tem todas as capas.');
    state.covers.owned.push(cover); state.covers.open = state.covers.open.filter(item => item !== cover); save();
    return openSheet('capa', { cover });
  }
  if (name === 'santuario') fillHaven(state);
  if (name === 'hurt') G.activeMonsters(state).forEach((monster, index) => { monster.life = [.3, 0, .6][index]; });
  if (name === 'xp') for (const monster of G.activeMonsters(state)) { monster.xp += 60; while (monster.xp >= MC2Engine.xpForNext(monster.level)) { monster.xp -= MC2Engine.xpForNext(monster.level); monster.level++; } }
  if (name === 'card') { const pool = C.cards.filter(card => card.compatibility === 'universal'); const card = pool[Math.floor(Math.random() * pool.length)]; state.cards[card.id] = (state.cards[card.id] || 0) + 1; toast(`Você ganhou ${card.name}.`); }
  if (name === 'day') { Net.offset += 86400000; save(); await reload(); render(); return toast('Passou um dia.'); }
  if (name === 'focus') { if (!await act('focus.start', { minutes: 20 })) return; App.state.focus.startedAt -= 20 * 60000; save(); return finishFocus(); }
  if (name === 'demo-end') { state.demoStartedAt -= N.demo.seconds * 1000; save(); return finishFocus(); }
  if (name === 'focus-end') { state.focus.startedAt = nowMs() - state.focus.minutes * 60000; save(); return finishFocus(); }
  if (name === 'train') { endDrill(); const result = await act('stop.training', { stop: id }); if (result) openSheet('treinado', result); return; }
  if (name === 'arrive') { if (Jornada.going !== null) Jornada.api?.ir(Jornada.going, true); return; }
  if (name === 'sharp') { const all = Object.keys(SHARP); store('moncards2-nitidez', all[(all.indexOf(sharpness()) + 1) % all.length]); endGrove(); restartWorld(); return drawSheet(); }
  if (name === 'start') return skipStart();
  if (name === 'talks') {
    state.talks = [...G.TALKS]; save();
    if (App.sheet?.kind === 'fala') return App.sheet.then();
    return toast('Pronto.');
  }
  if (name === 'win') { passStop(state, G.stopById(C.region, id)); save(); App.pending = []; closeSheet(); render(); toast('Pronto.'); return walkOn(); }
  if (name === 'restart') return openSheet('recomecar');
  if (name === 'restart-yes') { const { timeZone, timeZoneChangedAt, settings, gifts } = App.state; App.state = Object.assign(G.createState(context()), { timeZone, timeZoneChangedAt, settings, gifts }); Jornada.here = null; Object.assign(App, { view: 'focar', world: 'santuario', shop: null }); App.person = null; }
  if (name === 'jump') jumpTo(Number($('#devStop').value));
  save();
  if (name === 'restart-yes' || name === 'jump') { App.pending = []; closeSheet(); if (name === 'jump') scrollToCurrent(false); else { heardNow.clear(); Hero.asked = false; tellStory(); } } else { render(); if (name !== 'day') toast('Pronto.'); }
}

const save = () => Net.put(App.state);
// Tudo do Santuário liberado e posto, e um monstro de cada espécie comum, para ver como fica.
function fillHaven(state) {
  const { sanctuary } = state;
  sanctuary.lands = Haven.LANDS.slice(1).map(land => land.id);
  const add = (kind, x, z, extra) => { const item = { id: sanctuary.next++, kind, turn: 0, placed: false, ...extra }; const spot = Haven.freeSpot(sanctuary, kind, x, z); if (spot) sanctuary.items.push(Object.assign(item, spot, { placed: true })); };
  for (const [kind, x, z] of [['casa', -9.5, -1], ['poco', 4, 5], ['moinho', 17, -9], ['horta', 17, 3], ['treino', -7, 7.5], ['fonte', 1, -16], ['acampamento', -22, -2]]) if (!buildingItem(kind)) add(kind, x, z, { level: 3, styles: ['1', '2', '3'], look: { level: 3, style: '1' } });
  for (const [kind, x, z] of [['cerejeira', 9, 2], ['flores', 1, 9], ['banco', 8, 7], ['poste', 0, 1.5], ['cristal', -20, 5]]) add(kind, x, z);
  for (const id of ['Ignis', 'Aquilo', 'Sylvi', 'Voltik', 'Bronti']) if (def(id) && !state.monsters.some(monster => monster.id === id)) state.monsters.push({ instanceId: crypto.randomUUID(), id, level: 3, xp: 0, variant: '1', equipment: [] });
}

// Escolhe o monstro (se faltar), faz a demonstração e o treino pelas regras de verdade e abre a Jornada.
async function skipStart() {
  endHero();
  if (!App.state.hero && !await act('hero.choose', { hero: 'Ele' })) return;
  if (!App.state.starter && !await act('starter.choose', { id: N.starters[0] })) return;
  App.state.talks = [...new Set([...App.state.talks, 'boas-vindas', 'primeiro-monstro', 'tutorial'])];
  if (!App.state.demoDone) { App.state.demoStartedAt = nowMs() - N.demo.seconds * 1000; save(); if (!await act('demo.finish')) return; }
  if (!G.progressOf(App.state, 0).done) await act('stop.training', { stop: 0 });
  save();
  App.pending = [];
  App.view = 'mapa';
  Jornada.here = null;
  closeSheet();
  painted = '';
  render();
}
// Dá como vencidas as lutas que faltam numa parada, com o XP e o ouro delas (sem os prêmios sorteados).
function passStop(state, stop) {
  const fights = G.fightsOf(stop).length;
  const progress = G.progressOf(state, stop.id);
  const reward = stop.reward || N.rewards.fight;
  const times = stop.reward ? 1 : fights - (progress.wins || 0);
  state.stops[stop.id] = { platinum: false, platinumSeen: false, ...progress, wins: fights, seen: [...Array(fights).keys()], done: true };
  state.xp += times * reward.xp + (stop.kind === 'tournament' ? Math.max(0, fights - 1 - (progress.wins || 0)) * N.rewards.cupWin.xp : 0);
  state.gold += times * (reward.gold ?? 6);
}

// Conclui as paradas anteriores usando as regras de verdade para montar monstros e cartas.
function jumpTo(id) {
  const rules = (action, payload) => { App.state = G.applyAction(App.state, action, payload, { ...context(), data: C, uuid: () => crypto.randomUUID(), randomInt: max => Math.floor(Math.random() * max) }).state; };
  const starter = App.state.starter || N.starters[0];
  const { sanctuary, hero, timeZone, timeZoneChangedAt, settings, gifts } = App.state;
  App.state = G.createState(context());
  Object.assign(App.state, { timeZone, timeZoneChangedAt, settings, gifts, hero, sanctuary: { ...sanctuary, mood: {} } });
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
      passStop(App.state, stop);
    }
    for (const monster of App.state.monsters) if (App.state.team.length < G.teamSlots(App.state) && !App.state.team.includes(monster.instanceId)) App.state.team.push(monster.instanceId);
  }
  for (const monster of App.state.monsters) monster.level = Math.max(monster.level, target.level);
  App.state.energyPoints = 10 * N.energy.pointsPerEnergy;
  App.view = 'mapa';
  Jornada.here = target.id;
  painted = '';
}

// ---------- eventos ----------

const handlers = {
  // Na Conta, a escolha já fica guardada; na pergunta, só ao confirmar.
  async theme({ theme }) { MC2Tema.apply(theme); drawSheet(); if (App.sheet?.kind === 'conta') await act('settings.theme', { theme }); },
  async 'theme-done'() { if (await act('settings.theme', { theme: MC2Tema.now })) closeSheet(); },
  async 'take-newyear'() { if (await act('gift.newyear')) { Som.play('coin'); closeSheet(); } },
  async 'take-thanks'() { if (await act('gift.thanks')) { Som.play('coin'); closeSheet(); } },
  'account-part'(data) { App.accountPart = data.part; drawSheet(); },
  'jump-to'(data) { document.getElementById(data.part)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  close: closeSheet,
  'skip-map'() { scrollToCurrent(false); $('.node.is-current')?.focus({ preventScroll: true }); },
  ...friendHandlers,
  ...duelHandlers,
  ...noticeHandlers,
  ...goalHandlers,
  ...journeyHandlers,
  ...havenHandlers, ...drillHandlers,
  async 'sign-out'() { if (PushNotices.subscribed) await PushNotices.disable(); Net.signOut().catch(error => toast(error.message)); },
  async demo() { if (await act('demo.start')) render(); },
  async 'start-focus'() { G.newDay(App.state, context().today, C); if (await act('focus.start', { minutes: App.minutes })) { Som.play('focus'); render(); } },
  async heal(data) {
    const result = await act('item.use', { item: data.item, instanceId: data.id });
    if (!result) return;
    if (App.sheet) drawSheet(); else render();
    toast(`${def(App.state.monsters.find(monster => monster.instanceId === data.id).id).name}: vida em ${Math.round(result.to * 100)}%.`);
  },
  'choose-hero': chooseHero,
  'confirm-no'() { const { back } = App.sheet; if (back) openSheet(...back); else closeSheet(); },
  'confirm-yes'() { App.sheet?.yes?.(); },
  'reset-account'() {
    openSheet('confirmar', {
      question: 'Recomeçar o jogo do zero?', label: 'Apagar e recomeçar', back: ['conta'],
      note: 'Você perde os monstros, as cartas, o ouro, os Brilhos, as capas, as conquistas, a energia, o nível, a sequência, o Santuário e o caminho na Jornada. Não dá para desfazer. A sua conta e os seus amigos não mudam.',
      async yes() {
        if (!await act('account.reset', { confirm: 'RECOMECAR' })) return;
        heardNow.clear();
        Hero.asked = false;
        Jornada.here = null;
        Object.assign(App, { view: 'focar', world: 'santuario', shop: null, person: null, people: [], pending: [], use: null });
        App.repeated.clear();
        closeSheet();
        tellStory();
      }
    });
  },
  feed(data) {
    const source = App.state.monsters.find(monster => monster.instanceId === data.source);
    openSheet('confirmar', {
      question: `Usar esta carta de ${def(source.id).name} (nível ${source.level}) para dar ${G.feedXpOf(source)} XP?`, note: 'Ela vai sumir da sua coleção. Não dá para desfazer.', label: 'Usar carta', back: ['monstro', { id: data.id }],
      async yes() {
        const result = await act('monster.feed', { targetId: data.id, sourceId: data.source });
        openSheet('monstro', { id: data.id });
        if (result) toast(result.levelUp ? `+${result.xp} XP! Subiu para o nível ${result.level}.` : `+${result.xp} XP!`);
      }
    });
  },
  'pick-repeated'(data) { if (!App.repeated.delete(data.id)) App.repeated.add(data.id); render(); document.querySelector(`[data-act="pick-repeated"][data-id="${CSS.escape(data.id)}"]`)?.focus({ preventScroll: true }); },
  'sell-repeated'() {
    const ids = [...App.repeated];
    const gold = ids.length * N.repeated.gold;
    openSheet('confirmar', {
      question: ids.length === 1 ? `Trocar 1 carta repetida por ${gold} de ouro?` : `Trocar ${ids.length} cartas repetidas por ${gold} de ouro?`,
      note: 'Elas somem da sua coleção, com o nível e o XP que têm. As cartas de efeito equipadas voltam para você. Não dá para desfazer.', label: 'Trocar',
      async yes() { const result = await act('monster.sellRepeated', { instanceIds: ids }); if (result) App.repeated.clear(); closeSheet(); if (result) toast(`+${result.gold} de ouro!`); }
    });
  },
  'go-team'() { App.view = 'monstros'; App.pending = []; closeSheet(); },
  async 'special-egg'() { const result = await act('egg.special'); if (result) { render(); openSheet('ovo', { monster: result.monster, special: true }); } },
  async 'buy-egg'() { const result = await act('shop.egg'); if (result) { render(); openSheet('ovo', { monster: result.monster }); } },
  'stop-focus'() { openSheet('encerrar'); },
  'confirm-stop'() { App.sheet = null; $('#sheet').close(); finishFocus(); },
  'first-fight'() {
    const { id } = C.region.stops.find(stop => stop.kind === 'fight');
    App.view = 'mapa';
    closeSheet();
    if (!App.sheet) walkTo(id, () => openStopSheet(id));
  },
  'to-map'() { App.view = 'mapa'; closeSheet(); },
  'to-haven'() { App.view = 'santuario'; closeSheet(); },
  'go-focus'() { App.view = 'focar'; App.pending = []; closeSheet(); },
  fight(data) {
    const id = Number(data.id);
    const stop = G.stopById(C.region, id);
    if (stop.kind !== 'tournament') return fight(id);
    const progress = G.progressOf(App.state, id);
    const lines = C.tournament.fights[progress.wins];
    const seen = progress.seen.includes(progress.wins);
    openTalk(seen ? [{ npc: stop.fights[progress.wins].npc, text: pickText(lines.again) }] : lines.before, 'Lutar!', () => fight(id), true);
  },
  'talk-next'() { if (!App.sheet?.lines) return; if (App.sheet.index < App.sheet.lines.length - 1) { App.sheet.index++; drawSheet(); } else App.sheet.then(); },
  'talk-skip'() { App.sheet?.then?.(); },
  platinum: data => fight(Number(data.id), true),
  replay: data => watchReplay(Number(data.id), data.key === 'platinum' ? 'platinum' : Number(data.key)),
  next: data => leaveBattle(Number(data.id)),
  leave: () => leaveBattle(),
  async story(data) { const done = await act('stop.story', { stop: data.id }); if (done) { closeSheet(); if (!App.sheet) walkOn(); } return Boolean(done); },
  async train(data) {
    if (await drill3d(Number(data.id)) || App.sheet?.kind !== 'parada') return;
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
  async chest(data) { const result = await act('stop.chest', { stop: data.id }); if (result) openSheet('premio', { title: 'Baú aberto!', chest: true, ...result }); },
  async egg(data) { const result = await act('stop.egg', { stop: data.id }); if (result) openSheet('ovo', { monster: result.monster }); },
  'tap-egg'() {
    if (App.sheet?.kind !== 'ovo' || App.sheet.open) return;
    const taps = (App.sheet.taps || 0) + 1;
    App.sheet.taps = taps;
    Som.play(taps >= EGG_TAPS ? 'hatch' : 'crack', taps);
    if (taps >= EGG_TAPS) { App.sheet.open = true; return drawSheet(); }
    const egg = $('.egg-tap');
    egg.dataset.taps = String(taps);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) egg.firstElementChild.animate([0, -1, 1, -.7, .7, 0].map(turn => ({ transform: `rotate(${turn * (4 + taps * 3)}deg)` })), { duration: 380 });
  },
  async buy(data) { const result = await act('shop.buy', { item: data.item }); if (result) { Som.play('coin'); render(); toast(`Você comprou: ${G.itemById(result.item).name}.`); } },
  'pick-item'(data) { App.use = chosenItem()?.id === data.item ? null : { id: data.item, instanceId: chosenItem()?.instanceId || fighters()[0].instanceId }; drawSheet(); },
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
  if (event.target.id === 'sheet' && App.sheet?.kind !== 'ovo' && !App.sheet?.must) { const box = event.target.getBoundingClientRect(); if (event.clientY < box.top || event.clientY > box.bottom || event.clientX < box.left || event.clientX > box.right) return closeSheet(); }
  const target = event.target.closest('button, [data-monster-select]');
  if (!target || !App.state) return;
  const data = target.dataset;
  // Durante a luta, o primeiro toque em Fechar leva ao resultado; o segundo sai.
  if (target.id === 'bfClose') return closeBattle();
  if (data.act) return handlers[data.act]?.(data, target);
  if (data.cross) return crossTo(data.cross);
  if (data.person) return openPerson(data.person);
  if (data.view) { App.view = data.view; App.people = []; App.person = null; painted = ''; render(); if (data.view === 'amigos') refreshSocial(); return; }
  if (data.hero) return pickHero(data.hero);
  if (data.starter) { if (await act('starter.choose', { id: data.starter })) { render(); tellStory(); } return; }
  if (data.stop) return openStopSheet(Number(data.stop));
  if (data.walk) { if (App.sheet) closeSheet(); return App.sheet || visitStop(Number(data.walk)); }
  // Na conta de desenvolvedor, o relógio do servidor não muda: quem anda para trás é o começo do foco.
  if (data.skip && Net.mode !== 'local') { if (devOn() && App.state.focus) { App.state.focus.startedAt -= Number(data.skip) * 60000; save(); updateFocus(); } return; }
  if (data.skip) { Net.offset += Number(data.skip) * 60000; App.clockOffset = Net.offset; Net.persist(); return updateFocus(); }
  if (data.go) return openSheet(data.go);
  if (data.dev) return devAction(data.dev, Number(data.id));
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
document.addEventListener('submit', event => { event.preventDefault(); if (event.target.id === 'addFriend') addFriend(new FormData(event.target).get('username')); if (event.target.id === 'chatForm') sendChat(event.target); if (event.target.matches('.account-form')) submitAccount(event.target); });
document.addEventListener('input', event => { if (event.target.id === 'focusMinutes') setFocusMinutes(event.target.value); });
// Fileiras que rolam para o lado (Arrumar e atalhos). No celular, o dedo já rola; no computador, vale arrastar com o mouse ou girar a rodinha.
// A borda some aos poucos do lado em que há mais coisas (`data-more`).
const STRIPS = '.haven-strip, .jumps';
let strip = null;
function stripEdges(box) {
  const left = box.scrollLeft > 4;
  const right = box.scrollLeft < box.scrollWidth - box.clientWidth - 4;
  box.dataset.more = `${left ? 'l' : ''}${right ? 'r' : ''}`;
}
const allStrips = () => document.querySelectorAll(STRIPS).forEach(stripEdges);
document.addEventListener('scroll', event => { if (event.target.matches?.(STRIPS)) stripEdges(event.target); }, true);
addEventListener('resize', allStrips);
document.addEventListener('pointerdown', event => {
  const box = event.pointerType === 'mouse' && event.button === 0 && event.target.closest?.(STRIPS);
  strip = box ? { box, x: event.clientX, from: box.scrollLeft, moved: false } : null;
});
document.addEventListener('pointermove', event => {
  if (!strip) return;
  if (!event.buttons) { strip = null; return; }
  const far = event.clientX - strip.x;
  if (Math.abs(far) > 6) strip.moved = true;
  if (strip.moved) strip.box.scrollLeft = strip.from - far;
});
// Quem arrastou não quis tocar no item em que soltou.
document.addEventListener('click', event => { if (strip?.moved) { event.preventDefault(); event.stopPropagation(); } strip = null; }, true);
document.addEventListener('dragstart', event => { if (event.target.closest?.(STRIPS)) event.preventDefault(); });
document.addEventListener('wheel', event => {
  const box = event.target.closest?.(STRIPS);
  if (!box || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  const before = box.scrollLeft;
  box.scrollLeft += event.deltaMode ? event.deltaY * 30 : event.deltaY;
  if (box.scrollLeft !== before) event.preventDefault();
}, { passive: false });

let dialPointer = null;
document.addEventListener('pointerdown', event => {
  if (dialPointer !== null || event.button || !event.target.closest?.('.dial-hit')) return;
  event.preventDefault();
  dialPointer = event.pointerId;
  dragFocusDial(event, true);
});
document.addEventListener('pointermove', event => { if (event.pointerId === dialPointer) dragFocusDial(event); });
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, event => { if (event.pointerId === dialPointer) dialPointer = null; });
$('#sheet').addEventListener('cancel', event => { event.preventDefault(); if (App.sheet?.must) return App.sheet.then(); if (App.sheet?.kind === 'ovo' && !App.sheet.open) return; if (App.sheet?.kind === 'foco') App.view = App.sheet.demo ? 'mapa' : App.view; closeSheet(); });
setInterval(() => { if (App.state && (App.state.focus || App.state.demoStartedAt) && !App.sheet && !App.busy) updateFocus(); }, 250);

async function boot() {
  MonCardsMonsterCard.fitCardText(document);
  const names = ['monsters', 'abilities', 'cards', 'elements', 'combat_rules', 'battle_effects', 'region-1', 'npcs', 'torneio', 'historia', 'jornada', ...(MC2Net.isLocal() ? ['pessoas-teste'] : [])];
  const [monsters, abilities, cards, elements, rules, battleEffects, region, npcs, tournament, story, journey, social] = await Promise.all(names.map(async name => {
    const response = await fetch(`../MonCards2/data/${name}.json`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Não foi possível carregar ${name}.`);
    return response.json();
  }));
  for (const ability of abilities.abilities) ability.describe = level => powerText(ability, level);
  C = { monsters: monsters.monsters, abilities: abilities.abilities, cards: cards.cards, elements, rules, battleEffects, region, npcs: npcs.npcs, tournament, story, journey };
  try { App.minutes = clampMinutes(localStorage.getItem('moncards2-minutos')); } catch { /* fica em 30 */ }
  Net = MC2Net.create(C, social);
  if (!Net) throw new Error('o servidor não está configurado.');
  if (!await Net.start()) return location.replace(MC2Net.LOGIN);
  ended.load();
  try { await reload(); } catch (error) {
    if (['unauthorized', 'no_profile'].includes(error.code)) return location.replace(MC2Net.LOGIN);
    throw error;
  }
  saveInvite(new URLSearchParams(location.search).get('amigo'));
  await firstImages().catch(() => {});
  // Na primeira vez, a Jornada abre no Santuário; depois, onde a pessoa a deixou.
  try { if (heard('tutorial') && localStorage.getItem('moncards2-mundo') === 'mapa') App.world = 'mapa'; } catch { /* fica no Santuário */ }
  if (App.state.demoDone && !App.state.focus) App.view = viewBefore() || App.view;
  // Quem fechou o jogo antes de ver o tutorial volta para ele.
  if (App.state.hero && App.state.demoDone && !App.state.focus && !heard('tutorial')) App.view = 'santuario';
  render();
  PushNotices.sync();
  syncAccount();
  retryEnded();
  openSection(new URLSearchParams(location.search).get('secao'));
  if (!resumeFight()) tellStory();
  openInvite();
  // Ao voltar para o app, busca o que mudou em outro aparelho, sem atrapalhar uma luta ou uma janela aberta.
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || App.busy || App.sheet || Battle.stage || Date.now() - App.loadedAt < 30000) return;
    try { await reload(); } catch { return; }
    if (!App.sheet && !Battle.stage) { render(); resumeFight(); }
  });
  // Recarrega sozinho durante a construção (scripts/mc2-dev.mjs), mas nunca no meio de uma luta.
  if (location.port === '8010') new EventSource('/mc2-recarregar').onmessage = function reload() { if (Battle.stage || App.sheet) return setTimeout(reload, 1500); location.reload(); };
}
boot().catch(error => { console.error(error); App.offlineScreen = error.code === 'network' || error instanceof TypeError; $('#app').innerHTML = `<div class="mc2-loading" role="alert"><p>Não foi possível abrir o MonCards: ${esc(error.message)}</p><button class="btn gold" type="button" id="retry">Tentar de novo</button></div>`; $('#retry').onclick = () => location.reload(); });
