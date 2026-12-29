'use strict';

// A Jornada: o mundo em 3D (MonCards2/mundo/, numa página própria, atrás das telas) e o painel por cima dele.
// O mundo só mostra: quem decide o que está feito ou aberto continua sendo o servidor. No aparelho fica só o lugar onde a pessoa
// parou. Se o 3D não abrir (aparelho sem WebGL, erro), a tela usa o mapa desenhado de antes (js/map.js).

const Jornada = { api: null, frame: null, here: null, going: null, arrive: null, off: false, sent: '', lost: 0, size: '' };
const PLACE_KEY = 'moncards2-jornada';
const GRAPHICS_KEY = 'moncards2-graficos';
const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* sem armazenamento, só não lembra */ } };
const graphicsChoice = () => (['leve', 'completo'].includes(stored(GRAPHICS_KEY)) ? stored(GRAPHICS_KEY) : 'auto');

// Só abre em 3D quem tem WebGL 2 de verdade.
const has3d = (() => { let answer = null; return () => { if (answer === null) try { const gl = document.createElement('canvas').getContext('webgl2'); answer = Boolean(gl); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { answer = false; } return answer; }; })();
const journeyOn = () => !Jornada.off && has3d();

const placeName = id => C.journey.places[id];
const stopDone = id => G.progressOf(App.state, id).done;
const stopOpen = id => G.isOpen(App.state, G.stopById(C.region, id));
// Paradas abertas e ainda não concluídas, com a do caminho principal primeiro.
function nextStops() {
  const main = currentStop();
  return main ? [main, ...C.region.stops.filter(stop => stop !== main && stopOpen(stop.id) && !stopDone(stop.id))] : [];
}

// Onde o herói está: o lugar guardado no aparelho, se ainda valer, ou a parada atual.
function herePlace() {
  const valid = id => Number.isInteger(id) && G.stopById(C.region, id) && (stopOpen(id) || stopDone(id));
  if (!valid(Jornada.here)) {
    let saved = null;
    try { saved = JSON.parse(stored(PLACE_KEY)); } catch { /* guardado estragado */ }
    const last = C.region.stops.filter(stop => stopDone(stop.id)).at(-1);
    Jornada.here = saved && saved.who === (App.social?.me?.username || '') && valid(saved.stop) ? saved.stop : currentStop()?.id ?? last?.id ?? 0;
  }
  return Jornada.here;
}
const keepPlace = () => store(PLACE_KEY, JSON.stringify({ who: App.social?.me?.username || '', stop: Jornada.here }));

// Leva o herói até uma parada. `then` roda quando ele chega. Sem o mundo pronto, ele já está lá.
function walkTo(id, then = null) {
  if (!journeyOn()) { if (then) then(); else scrollToCurrent(); return; }
  Jornada.arrive = then;
  if (id !== herePlace() && Jornada.api?.ir(id)) { Jornada.going = id; if (App.view === 'mapa') render(); return; }
  if (Jornada.going !== null && Jornada.going !== id) return;
  arrived(id);
}
function arrived(id) {
  Object.assign(Jornada, { here: id, going: null });
  keepPlace();
  const { arrive } = Jornada;
  Jornada.arrive = null;
  if (App.view === 'mapa' && !App.sheet && !Battle.stage) { render(); arrive?.(); }
}
// Depois de concluir algo que só abre caminho (história), segue para a próxima.
function walkOn() { const [stop] = nextStops(); if (journeyOn() && stop) walkTo(stop.id); else scrollToCurrent(); }

// ---------- painel ----------

const STOP_ACTIONS = { training: 'Treinar', fight: 'Preparar a luta', boss: 'Preparar a luta', tournament: 'Ver o torneio', chest: 'Ver o baú', egg: 'Ver o ovo', story: 'Conversar' };
const winPips = (stop, wins) => (stop.fights?.length > 1 ? `<span class="journey-pips" role="img" aria-label="${wins} de ${stop.fights.length} lutas vencidas">${stop.fights.map((_, index) => `<i class="${index < wins ? 'on' : ''}"></i>`).join('')}</span>` : '');

function journeyHtml() {
  const here = herePlace();
  const stop = G.stopById(C.region, Jornada.going ?? here);
  const progress = G.progressOf(App.state, stop.id);
  const next = nextStops();
  let actions;
  if (Jornada.going !== null) actions = '<button class="btn alt" type="button" data-act="hurry">Apressar o passo</button>' + devSkips(['arrive', 'Chegar agora']);
  else if (!progress.done) actions = `<button class="btn gold" type="button" data-stop="${stop.id}">${STOP_ACTIONS[stop.kind]}</button>`;
  else {
    // Onde a estrada se divide, os dois lados aparecem.
    const fork = next.filter(item => item === next[0] || item.after.includes(stop.id)).slice(0, 2);
    actions = fork.map((item, index) => `<button class="btn ${index ? 'alt' : 'gold'} journey-go" type="button" data-walk="${item.id}">${fork.length > 1 && (ROUTE_NAMES[item.route] || item.route === 'longo') ? `<small>${ROUTE_NAMES[item.route] || 'Caminho longo'}</small>` : ''}<span>${esc(placeName(item.id))}</span></button>`).join('')
      || '<p class="journey-end">Você concluiu todas as paradas!</p>';
    if (stop === C.region.stops.at(-1)) actions += '<button class="btn alt" type="button" data-go="portal">Próximo mundo</button>';
  }
  const review = Jornada.going === null && progress.done && ['fight', 'boss', 'tournament'].includes(stop.kind);
  return `<h1 class="sr-only">Jornada</h1>${portalButton('santuario')}<section class="journey" aria-label="Jornada">
    <div class="journey-top"><div class="journey-place" aria-live="polite"><h2>${esc(placeName(stop.id))}</h2></div>
      ${Jornada.going === null && progress.done ? (progress.platinum ? `<span class="journey-done is-platinum" role="img" aria-label="Platina conquistada">${GEM}</span>` : '') : winPips(stop, progress.wins)}
      ${review ? `<button class="journey-icon" type="button" data-stop="${stop.id}" aria-label="Ver esta parada">${icon('swords')}</button>` : ''}
      <button class="journey-icon is-team" type="button" data-view="monstros" aria-label="Monstros">${teamFace()}</button><button class="journey-icon" type="button" data-go="paradas" aria-label="Todas as paradas">${icon('map')}</button></div>
    <div class="journey-actions">${actions}</div></section>`;
}

// Todas as paradas em lista: outro jeito de andar, sem precisar tocar no mundo.
function placesSheet() {
  const here = herePlace();
  const row = stop => {
    const progress = G.progressOf(App.state, stop.id);
    const open = G.isOpen(App.state, stop);
    const status = progress.platinum ? 'Platina' : progress.done ? 'Concluída' : open ? 'Aberta' : 'Fechada';
    return `<li><button type="button" class="place-row${open || progress.done ? '' : ' is-locked'}${stop.id === here ? ' is-here' : ''}" ${stop.id === here ? 'aria-current="location"' : ''} data-walk="${stop.id}"><b>${stop.id}</b><span><strong>${esc(placeName(stop.id))}</strong><small><span>${KIND_NAMES[stop.kind]}</span>${ROUTE_NAMES[stop.route] ? ` · <span>${ROUTE_NAMES[stop.route]}</span>` : ''}</small></span><em>${stop.id === here ? 'Você está aqui' : status}</em></button></li>`;
  };
  return `${closeButton}<header class="sheet-head"><h2>Todas as paradas</h2></header>
    ${C.journey.regions.map(region => `<h3>${esc(region.name)}</h3><ol class="places">${C.region.stops.filter(stop => stop.id >= region.from && stop.id <= region.to).map(row).join('')}</ol>`).join('')}
    <button class="btn alt" type="button" data-go="portal">Próximo mundo</button>`;
}

const graphicsHtml = () => (has3d() ? `<label class="notice-hour">Gráficos em 3D <select id="graphics">${[['auto', 'Automático'], ['leve', 'Leve'], ['completo', 'Completo']].map(([value, label]) => `<option value="${value}" ${graphicsChoice() === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>` : '');

// ---------- o mundo ----------

const beastOf = (id, variant) => ({ id, arte: new URL(art(id, variant), document.baseURI).href, olha: def(id).facing, tamanho: def(id).battleScale || 1 });
// Quem espera em cada parada. O que a pessoa ainda não viu aparece como "?", igual ao resto do jogo.
function guards() {
  const list = { 0: { id: 'Boneco' } };
  const unknown = { id: '?', arte: new URL('../MonCards2/art/interrogacao.webp', document.baseURI).href, olha: 'right', tamanho: 1 };
  for (const stop of C.region.stops) {
    if (!['fight', 'boss'].includes(stop.kind) || stopDone(stop.id)) continue;
    const { wins, seen } = G.progressOf(App.state, stop.id);
    list[stop.id] = seen.includes(wins) ? beastOf(stop.fights[wins].foes[0].monsterId) : unknown;
  }
  return list;
}
function worldState() {
  const tr = MonCardsI18n.tr;
  const { stops } = C.region;
  const [first] = G.activeMonsters(App.state);
  return {
    feitas: stops.filter(stop => stopDone(stop.id)).map(stop => stop.id), abertas: stops.filter(stop => stopOpen(stop.id)).map(stop => stop.id),
    tipos: Object.fromEntries(stops.map(stop => [stop.id, stop.kind])), nomes: { ...Object.fromEntries(stops.map(stop => [stop.id, tr(placeName(stop.id))])), portal: tr('Próximo mundo') },
    falas: Object.fromEntries(Object.entries(C.journey.people).map(([who, lines]) => [who, lines.map(tr)])),
    heroi: App.state.hero, guardas: guards(), companheiro: first ? beastOf(first.id, first.variant) : null
  };
}

window.MC2Mundo = {
  pronto(api) { clearTimeout(Jornada.timer); Jornada.api = api; Jornada.sent = ''; Jornada.size = ''; syncWorld(Boolean(Battle.stage)); },
  chegou: arrived,
  passo: () => Som.play('step'),
  tocou({ parada, portal }) {
    if (App.sheet || Battle.stage || App.busy) return;
    if (Jornada.going !== null) return Jornada.api.correr();
    if (portal) openSheet('portal'); else visitStop(parada);
  },
  falhou() { endWorld(); Jornada.off = true; if (App.state) { painted = ''; if (!Battle.stage) render(); } },
  // O aparelho não acompanhou o modo completo: passa para o leve, se a pessoa não escolheu o contrário.
  pesado() { if (graphicsChoice() !== 'auto') return; store(`${GRAPHICS_KEY}-auto`, 'leve'); restartWorld(); },
  // O sistema tomou a memória do vídeo (comum no iPhone ao trocar de app). Na terceira vez, fica o mapa desenhado.
  perdido() { if (++Jornada.lost > 2) return window.MC2Mundo.falhou(); if (Jornada.lost === 2 && graphicsChoice() === 'auto') store(`${GRAPHICS_KEY}-auto`, 'leve'); setTimeout(restartWorld, 400); }
};
// Toque numa parada: na que já está, abre; numa aberta, anda até lá; numa fechada, explica quando abre.
function visitStop(id) {
  if (id === herePlace() || !(stopOpen(id) || stopDone(id))) openStopSheet(id);
  else walkTo(id);
}
function endWorld() { Luta3d.drop(); clearTimeout(Jornada.timer); Jornada.frame?.remove(); Object.assign(Jornada, { here: Jornada.going ?? Jornada.here, running: false, frame: null, api: null, going: null, arrive: null, sent: '', size: '' }); }
function restartWorld() { endWorld(); if (App.state && !Battle.stage) render(); }
// A página de um mundo (Jornada ou Santuário), atrás das telas.
function worldFrame(id, title, page) {
  const mode = graphicsChoice() === 'auto' ? stored(`${GRAPHICS_KEY}-auto`) : graphicsChoice();
  const frame = document.createElement('iframe');
  Object.assign(frame, { id, title, tabIndex: -1, src: `../MonCards2/mundo/${page}?v=${JOURNEY_VERSION}${mode ? `&g=${mode}` : ''}${App.state?.hero ? `&h=${App.state.hero}` : ''}${Crossing.busy ? '&s=1' : ''}${MC2Tema.now === 'claro' ? '' : `&t=${MC2Tema.now}`}` });
  frame.setAttribute('aria-hidden', 'true');
  // Os toques dentro do mundo também liberam o som.
  // O uso dentro do mundo também conta para a pessoa aparecer online.
  frame.addEventListener('load', () => { try { for (const type of ['pointerdown', 'pointermove', 'keydown']) frame.contentWindow.addEventListener(type, event => Presence.touch(event), true); } catch { /* só o resto da página conta */ } });
  frame.addEventListener('load', () => { try { for (const type of ['pointerdown', 'pointerup']) frame.contentWindow.addEventListener(type, () => Som.wake(), true); } catch { /* sem som no mundo */ } });
  document.body.prepend(frame);
  return frame;
}
function startWorld() {
  Jornada.frame = worldFrame('mundo', 'Jornada', 'index.html');
  Jornada.timer = setTimeout(() => window.MC2Mundo.falhou(), 60000);
}
// Celular e tablet: um mundo 3D por vez, porque a memória do iPhone não aguenta dois. No computador, o outro fica dormindo, e voltar a ele é na hora.
const roomForTwo = () => (graphicsChoice() === 'auto' ? stored(`${GRAPHICS_KEY}-auto`) : graphicsChoice()) !== 'leve' && !matchMedia('(any-pointer: coarse)').matches && (navigator.deviceMemory || 8) >= 8 && (navigator.hardwareConcurrency || 8) > 4;
const JOURNEY_VERSION = document.currentScript.src.split('?v=')[1] || '0';

// Manda ao mundo só o que mudou, e o espaço que o painel ocupa.
function syncWorld(fight = false) {
  const on = journeyOn();
  document.body.classList.toggle('has-journey', on);
  if (App.view === 'santuario' && Jornada.frame && !roomForTwo()) endWorld();
  // Durante uma luta, o cenário é dela.
  if (!on || !App.state?.starter || App.state.focus || (Battle.stage && !fight)) return;
  if (!Jornada.frame) { if (App.view === 'mapa') startWorld(); return; }
  if (!Jornada.api) return;
  const state = worldState();
  if (Jornada.going === null) state.atual = herePlace();
  const text = JSON.stringify(state);
  if (text !== Jornada.sent) { Jornada.sent = text; Jornada.api.definir(state); }
  measureWorld();
  pulseWorld();
}
// Quanto o topo, o painel e (com a tela deitada) o lado esquerdo cobrem do mundo.
function panelSpace() {
  // No Santuário livre não há painel, só botões soltos nos cantos: o mundo ocupa a tela toda, até o menu.
  const panel = $('.journey') || ($('.world-tools') && $('#tabs'));
  if (!panel) return null;
  // Com a tela deitada, o painel fica ao lado do herói, não embaixo.
  const box = panel.getBoundingClientRect();
  const aside = box.left < 40 && box.right < innerWidth * .6;
  return [$('#hud').offsetHeight, aside ? $('#tabs').offsetHeight : innerHeight - box.top, aside ? box.right : 0].map(Math.round);
}
function measureWorld() {
  const size = Jornada.api && App.view === 'mapa' && panelSpace();
  if (size && String(size) !== Jornada.size) { Jornada.size = String(size); Jornada.api.espaco(...size); }
}
// O mundo só trabalha quando está à vista.
function pulseWorld() {
  if (!Jornada.api) return;
  const seen = !document.hidden && (Luta3d.on || App.scene === 'treino' || (document.body.dataset.view === 'mapa' && !App.sheet && !Battle.stage));
  if (seen === Jornada.running) return;
  Jornada.running = seen;
  if (seen) Jornada.api.ligar(); else Jornada.api.desligar();
}
setInterval(pulseWorld, 300);
addEventListener('resize', () => requestAnimationFrame(measureWorld));

document.addEventListener('change', event => { if (event.target.id === 'graphics') { store(GRAPHICS_KEY, event.target.value); endGrove(); restartWorld(); } });

const journeyHandlers = { hurry() { Jornada.api?.correr(); } };
