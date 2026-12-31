'use strict';

// O Santuário: o lugar dos monstros, com o mesmo mundo em 3D da Jornada (mundo/santuario.html, numa página própria atrás das telas).
// O mundo só mostra e avisa o que a pessoa tocou. Compras, lugares e humor passam sempre pelo servidor (rules/sanctuary.js).
// Só um dos dois mundos fica aberto por vez. Ele só existe em 3D, sempre com o mesmo visual: se não abrir, a tela avisa.

const Haven = MC2Sanctuary;
const Rooms = MC2Rooms;
const Grove = { api: null, frame: null, timer: 0, running: false, sent: '', ready: Promise.resolve(), size: '', off: false, lost: 0, arrange: null, reason: null, room: null, edits: new Map(), saving: 0, scroll: {} };
const groveOn = () => !Grove.off && has3d();
const isWorld = view => view === 'mapa' || view === 'santuario';
const WORLD_NAMES = { mapa: 'Jornada', santuario: 'Santuário' };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const havenPic = (kind, look = null) => `../MonCards2/art/santuario/${kind}${look ? `-${look.level}-${look.style}` : Haven.isBuilding(kind) ? '-1-1' : ''}.webp?v=2`;
const landPic = id => `../MonCards2/art/santuario/terra-${id}.webp?v=4`;
const havenItem = id => App.state.sanctuary.items.find(item => item.id === id);
const buildingItem = kind => App.state.sanctuary.items.find(item => item.kind === kind);
const storedItems = () => App.state.sanctuary.items.filter(item => !item.placed);
// Os interiores: Grove.room é o cômodo em que a pessoa está. Lá dentro, "arrumar" mexe nos móveis, com os mesmos botões.
const roomNow = () => { if (Grove.room && !Rooms.isOpen(App.state.sanctuary, Grove.room)) Grove.room = null; return Grove.room && Rooms.roomOf(Grove.room); };
const thingOf = id => (Grove.room ? App.state.sanctuary.furniture.find(item => item.id === id) : havenItem(id));
const thingName = kind => (Rooms.pieceOf(kind) || Haven.defOf(kind)).name;
const inPlace = item => (Grove.room ? item.room === Grove.room : item.placed);
const trayThings = () => (Grove.room ? App.state.sanctuary.furniture.filter(item => !item.room) : storedItems());
const moodFor = monster => { const value = Haven.moodOf(App.state.sanctuary, monster.instanceId, context().today); return { value, ...Haven.moodName(value) }; };

// ---------- passar de um mundo para o outro ----------

const PORTAL_TURN = 15000; // uma volta do redemoinho, igual no CSS; a tela refeita continua do mesmo ponto
const portalButton = to => `<button class="portal-button" type="button" data-cross="${to}" aria-label="${to === 'mapa' ? 'Ir para a Jornada' : 'Ir para o Santuário'}"><span class="portal-pic">${symbolPic('portal-santuario')}<i style="animation-delay:-${Date.now() % PORTAL_TURN}ms"></i></span><span class="portal-word" aria-hidden="true">${WORLD_NAMES[to]}</span></button>`;

// Passar de um mundo para o outro, sem animação de portal (pedido do dono, 29/12/2026): só o mundo muda, de leve, e o resto da tela fica.
// Ao sair, guarda o que se vê. Quem volta vê na hora a última imagem de lá, que ganha vida quando o 3D termina de montar.
// Na primeira vez não há imagem: a do lugar de onde a pessoa sai fica até o outro abrir, com o nome dele.
const Crossing = { busy: false, photos: {} };
const worldReady = view => (view === 'mapa' ? !journeyOn() || Jornada.api?.aberto() : !groveOn() || Grove.api?.aberto());
const screenSize = () => `${innerWidth}x${innerHeight}`;
function takePhoto(view) {
  try {
    const seen = (view === 'mapa' ? Jornada : Grove).api?.foto();
    if (view === 'santuario') Grove.place = Grove.api?.lugar() || null;
    if (!seen) return;
    const photo = Object.assign(document.createElement('canvas'), { width: seen.width, height: seen.height });
    photo.getContext('2d').drawImage(seen, 0, 0);
    Crossing.photos[view] = { photo, size: screenSize() };
  } catch { /* sem a imagem, só não há a passagem suave */ }
}
const photoOf = view => (Crossing.photos[view]?.size === screenSize() ? Crossing.photos[view].photo : null);
async function crossTo(view) {
  if (App.view === view || App.sheet || Battle.stage || App.busy || Crossing.busy) return;
  if (touring()) hear('tutorial');
  Crossing.busy = true;
  Som.play('tab');
  const from = App.view;
  takePhoto(from);
  const cover = Object.assign(document.createElement('div'), { className: 'world-cover' });
  cover.setAttribute('aria-hidden', 'true');
  const [before, after] = [photoOf(from), photoOf(view)];
  if (before) cover.append(before);
  try {
    const awake = Boolean(worldReady(view));
    if (before || after || !awake) $('#app').before(cover);
    // Enquanto o outro lugar carrega, o nome dele e três pontos mostram que o jogo não travou (pedido do dono). Só `transform` e
    // `opacity`: continuam andando mesmo com o aparelho ocupado em montar o 3D. Um quadro antes, para já estarem na tela.
    if (!awake) {
      cover.insertAdjacentHTML('beforeend', `<div class="world-going"><b>${MonCardsI18n.tr(WORLD_NAMES[view])}</b><span><i></i><i></i><i></i></span></div>`);
      await new Promise(done => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 120); });
    }
    App.view = view;
    painted = '';
    render();
    if (!awake && after) {
      cover.prepend(after);
      if (before) cover.prepend(before);
      if (!calm()) after.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }
    const limit = performance.now() + 15000;
    do await new Promise(done => { setTimeout(done, 40); }); while (App.view === view && !worldReady(view) && performance.now() < limit);
    if (App.view === view && !calm()) await cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }).finished;
  } finally { cover.remove(); Crossing.busy = false; }
}

// ---------- tutorial ----------
// Curto, na primeira vez que a pessoa abre o Santuário. O mundo continua vivo: dá para andar e fazer carinho enquanto lê.

const TOUR = [
  { title: 'Seu Santuário', text: 'Seus monstros moram aqui. Toque no chão para andar até lá.' },
  { title: 'Faça carinho', text: 'Toque num monstro para fazer carinho. O humor dele melhora.' },
  { title: 'Foque', text: 'Na aba Focar, o seu tempo de foco vira energia para você e XP para os seus monstros.', show: 'focar' },
  { title: 'Vá para a Jornada', text: 'Este portal leva às lutas e à história. Use a energia lá.', show: 'portal' }
];
let tourStep = 0;
const touring = () => groveOn() && App.view === 'santuario' && !App.scene && App.state.demoDone && !App.state.focus && !heard('tutorial');
function tourHtml() {
  const { title, text } = TOUR[tourStep];
  const last = tourStep === TOUR.length - 1;
  return `<section class="journey haven tour" aria-label="Como funciona"><div class="journey-place" aria-live="polite"><small>${tourStep + 1} de ${TOUR.length}</small><h2>${title}</h2><p>${text}</p></div>
    <div class="haven-actions">${last ? '<button class="btn alt" type="button" data-act="tour-end">Ficar aqui</button><button class="btn gold" type="button" data-act="tour-go">Ir para a Jornada</button>' : '<button class="btn alt" type="button" data-act="tour-end">Pular</button><button class="btn gold" type="button" data-act="tour-next">Continuar</button>'}</div></section>`;
}
async function endTour() { tourStep = 0; await hear('tutorial'); render(); }

// ---------- painel ----------

const REASONS = { mato: 'Aqui é mato. Leve para a parte aberta.', agua: 'Na água não dá.', portal: 'Muito perto do portal.', objeto: 'Muito perto de outra coisa.', parede: 'Não cabe aqui.', porta: 'Deixe a entrada livre.', janela: 'Aqui fica a janela.', arvore: 'A árvore cobriria a construção. Afaste um pouco.' };
const reasonText = () => REASONS[Grove.reason] || '';

function sanctuaryHtml() {
  const tour = touring() && !Grove.arrange;
  document.body.dataset.tour = tour ? TOUR[tourStep].show || '' : '';
  if (!groveOn()) return lostHtml();
  if (tour) return `<h1 class="sr-only">Santuário</h1>${portalButton('mapa')}${tourHtml()}`;
  if (roomNow() && !Grove.arrange) return `<h1 class="sr-only">Santuário</h1>${roomHtml(roomNow())}`;
  return `<h1 class="sr-only">Santuário</h1>${Grove.arrange ? arrangeHtml() : `${portalButton('mapa')}<div class="world-tools">${cameraButton()}${arrangeButton()}</div>`}`;
}
// O lugar fica à vista: só dois botões pequenos nos cantos de baixo (pedido do dono).
const arrangeButton = () => `<button class="world-tool" type="button" data-act="haven-arrange">${icon('move')}<span>Arrumar</span></button>`;
// A câmera do Santuário: fixa, como sempre, ou 360, que gira em volta do herói. A escolha fica no aparelho.
const freeCamera = () => { if (Grove.free === undefined) try { Grove.free = localStorage.getItem('moncards2-camera') === 'livre'; } catch { Grove.free = false; } return Grove.free; };
const cameraButton = () => `<button class="world-tool" type="button" data-act="haven-camera" aria-pressed="${freeCamera()}" aria-label="Câmera 360">${icon('orbit')}<span>360°</span></button>`;
const roomHtml = room => `<div class="world-tools" role="group" aria-label="${esc(room.name)}"><button class="world-tool" type="button" data-act="room-leave">${icon('door')}<span>Sair</span></button>${cameraButton()}${arrangeButton()}<button class="sr-only" type="button" data-act="room-door">${App.state.sanctuary.shut.includes(room.id) ? 'Abrir a porta' : 'Fechar a porta'}</button></div>`;

// Estradas: a pessoa escolhe o tipo e passa o dedo no chão. A mão só move a vista.
const ROAD_TOOLS = [...Haven.ROADS, { id: 'apagar', name: 'Apagar' }, { id: 'mover', name: 'Mover' }];
const roadTools = tool => `<div class="haven-tray road-tools" role="group" aria-label="Tipo de estrada">${ROAD_TOOLS.map(({ id, name }) => `<button type="button" data-act="road-tool" data-tool="${id}" aria-pressed="${tool === id}">${id === 'apagar' ? icon('erase') : id === 'mover' ? icon('move') : `<i class="road-pic is-${id}"></i>`}<span>${name}</span></button>`).join('')}</div>`;
const useRoadTool = tool => { Grove.arrange.road = tool; Grove.ready.then(() => { if (Grove.arrange) Grove.api?.estrada(!tool || tool === 'mover' ? null : { tipo: tool === 'apagar' ? null : tool }); }); render(); };
// O que foi desenhado aparece na hora e vai para o servidor em lotes. `Grove.edits`: o que ele ainda não confirmou.
function roadsNow() { const roads = { ...App.state.sanctuary.roads }; for (const [cell, kind] of Grove.edits) if (kind) roads[cell] = kind; else delete roads[cell]; return roads; }
async function saveRoads() {
  clearTimeout(Grove.saving);
  if (!Grove.edits.size || !App.state) return;
  if (App.busy) { Grove.saving = setTimeout(saveRoads, 500); return; }
  const sent = [...Grove.edits].slice(0, 500);
  const ok = await act('sanctuary.roads', { cells: sent.map(([cell, kind]) => [...cell.split(',').map(Number), kind]) });
  for (const [cell, kind] of sent) if (!ok || Grove.edits.get(cell) === kind) Grove.edits.delete(cell);
  if (!ok) Grove.sent = '';
  render();
  if (Grove.edits.size) Grove.saving = setTimeout(saveRoads, 300);
}

// O modo Arrumar: tudo o que dá para pôr fica numa fileira embaixo, com o lugar à vista. Tocou, a peça aparece no chão, ainda
// sem pagar; "Colocar" compra e põe, e a próxima igual já vem. `arrange`: { tab, id (o que já é da pessoa), kind (o que ela
// está experimentando), road (o pincel da estrada) }.
const arrangeTabs = () => (Grove.room ? [['sala', 'Desta sala'], ['todas', 'Básicos'], ['outras', 'Outras salas']] : [['enfeites', 'Enfeites'], ['construcoes', 'Construções'], ['estradas', 'Estradas']]).concat([['guardados', 'Guardados']]);
const goodsOf = tab => ({ enfeites: Haven.DECOR, construcoes: Haven.BUILDINGS, sala: Rooms.FURNITURE.filter(entry => entry.room === Grove.room), todas: Rooms.FURNITURE.filter(entry => !entry.room), outras: Rooms.FURNITURE.filter(entry => entry.room && entry.room !== Grove.room) }[tab] || []);
const priceOf = kind => { const entry = Rooms.pieceOf(kind) || Haven.defOf(kind); return entry.price ? [entry.price[0], 'gold'] : entry.gold ? [entry.gold, 'gold'] : [entry.brilhos, 'brilhos']; };
const isFull = kind => (Rooms.pieceOf(kind) ? App.state.sanctuary.furniture.length >= Rooms.LIMIT : !Haven.isBuilding(kind) && App.state.sanctuary.items.filter(item => !item.look).length >= Haven.LIMITS.decor);
const heldThing = () => { const { id, kind } = Grove.arrange; return kind ? { id: 0, kind, look: Haven.isBuilding(kind) ? { level: 1, style: '1' } : undefined } : thingOf(id); };
function goodsCard(entry) {
  const owned = Haven.isBuilding(entry.id) && buildingItem(entry.id);
  const pic = `<img src="${havenPic(entry.id, owned?.look)}" alt="">`;
  if (owned) return owned.placed ? `<button type="button" data-act="haven-open" data-kind="${entry.id}" aria-label="Ver ${esc(entry.name)}">${pic}<small>Nível ${owned.level}</small></button>` : `<button type="button" data-act="haven-pick" data-id="${owned.id}" aria-label="Colocar ${esc(entry.name)}">${pic}<small>Guardado</small></button>`;
  const [price, currency] = priceOf(entry.id);
  return `<button type="button" class="${App.state[currency] < price ? 'is-poor' : ''}" data-act="haven-try" data-kind="${entry.id}" aria-label="${currency === 'gold' ? `${esc(entry.name)}, ${price} de ouro` : `${esc(entry.name)}, ${price} Brilhos`}">${pic}<small>${priceText(price, currency)}</small></button>`;
}
function storedCards() {
  const groups = {};
  for (const item of trayThings()) (groups[item.kind] ||= []).push(item);
  return Object.entries(groups).map(([kind, items]) => `<button type="button" data-act="haven-pick" data-id="${items[0].id}" aria-label="Colocar ${esc(thingName(kind))}"><img src="${havenPic(kind, items[0].look)}" alt="">${items.length > 1 ? `<b>×${items.length}</b>` : ''}</button>`).join('');
}
function arrangeHtml() {
  const held = heldThing();
  if (held) return heldHtml(held);
  const { road } = Grove.arrange;
  const tab = arrangeTabs().some(([id]) => id === Grove.arrange.tab) ? Grove.arrange.tab : arrangeTabs()[0][0];
  const count = trayThings().length;
  const cards = tab === 'guardados' ? storedCards() : goodsOf(tab).map(goodsCard).join('');
  queueMicrotask(() => { const strip = $('.haven-strip'); if (strip) { strip.scrollLeft = Grove.scroll[strip.dataset.tab] || 0; stripEdges(strip); } });
  return `<button class="btn gold arrange-done" type="button" data-act="haven-done">${icon('check')} <span>Pronto</span></button><section class="journey haven is-arranging" aria-label="Arrumar">
    <div class="segmented" role="group" aria-label="O que colocar">${arrangeTabs().map(([id, label]) => `<button type="button" data-act="arrange-tab" data-tab="${id}" aria-pressed="${tab === id}">${label}${id === 'guardados' && count ? ` <b>${count}</b>` : ''}</button>`).join('')}</div>
    ${road ? roadTools(road) : cards ? `<div class="haven-tray haven-strip" role="group" aria-label="${tab === 'guardados' ? 'Guardados' : 'À venda'}" data-tab="${tab}">${cards}</div>` : '<p class="strip-empty">Nada guardado.</p>'}</section>`;
}
function heldHtml(held) {
  const buying = Boolean(Grove.arrange.kind);
  const [price, currency] = buying ? priceOf(held.kind) : [];
  const poor = buying && App.state[currency] < price;
  return `<section class="journey haven is-arranging" aria-label="Arrumar"><div class="journey-top"><div class="journey-place" aria-live="polite"><small id="havenReason" class="${Grove.reason || poor ? 'is-bad' : ''}">${poor ? missingText(price, currency) : reasonText()}</small><h2>${esc(thingName(held.kind))}</h2></div>
      <button class="journey-icon" type="button" data-act="haven-drop" aria-label="${buying ? 'Voltar sem comprar' : 'Deixar como estava'}">${icon('close')}</button></div>
      <div class="haven-actions">${Rooms.pieceOf(held.kind)?.layer === 'parede' ? '' : `<button class="btn alt" type="button" data-act="haven-turn">${icon('turn')}<span>Girar</span></button>`}${!buying && inPlace(held) ? `<button class="btn alt" type="button" data-act="haven-store">${icon('box')}<span>Guardar</span></button>` : ''}<button class="btn gold" id="havenPut" type="button" data-act="haven-put" ${Grove.reason || poor ? 'disabled' : ''}>${buying ? `<span class="price">${priceText(price, currency)}</span><span>Comprar</span>` : `${icon('check')}<span>Pôr aqui</span>`}</button></div></section>`;
}
document.addEventListener('scroll', event => { if (event.target.dataset?.tab) Grove.scroll[event.target.dataset.tab] = event.target.scrollLeft; }, true);

// O Santuário só existe em 3D (decisão do dono): se não abrir, a tela diz isso e deixa tentar de novo. Não há outra versão dele.
const lostHtml = () => `<h1 class="sr-only">Santuário</h1>${portalButton('mapa')}<section class="haven-lost"><h2>O Santuário não abriu</h2>
    <p>${has3d() ? 'Seus monstros continuam lá. Tente abrir de novo.' : 'Este aparelho ou navegador não mostra gráficos em 3D. Tente em outro.'}</p>${has3d() ? '<button class="btn gold big" type="button" data-act="haven-retry">Tentar de novo</button>' : ''}</section>`;

// ---------- janelas ----------

const priceText = (amount, currency) => `${currency === 'gold' ? COIN : BRILHO}${amount}`;
const missingText = (amount, currency) => { const missing = amount - App.state[currency]; return currency === 'gold' ? `Faltam ${missing} de ouro` : missing === 1 ? 'Falta 1 Brilho' : `Faltam ${missing} Brilhos`; };
const lacks = (amount, currency) => (App.state[currency] < amount ? `<small class="need">${missingText(amount, currency)}</small>` : '');
const payFoot = (label, amount, currency, action, extra) => `<div class="sheet-foot">${App.state[currency] < amount ? `<p class="need">${missingText(amount, currency)}</p>` : ''}<button class="btn gold big" type="button" data-act="${action}" ${extra} ${App.state[currency] < amount ? 'disabled' : ''}><span>${label}</span> <span class="price">${priceText(amount, currency)}</span></button></div>`;

// Uma construção: dá para ver todas as aparências antes de pagar. `see`: a que está sendo olhada.
function buildingSheet({ what: kind, see }) {
  const building = Haven.defOf(kind);
  const item = buildingItem(kind);
  const look = see || item?.look || { level: 1, style: '1' };
  const level = item?.level || 0;
  const styles = item?.styles || ['1'];
  const using = item && item.look.level === look.level && item.look.style === look.style;
  const option = (next, label, owned, on) => `<button type="button" data-act="haven-see" data-level="${next.level}" data-style="${next.style}" aria-pressed="${on}" class="${owned ? '' : 'is-locked'}"><img src="${havenPic(kind, next)}" alt=""><b>${label}</b>${owned ? '' : icon('lock')}</button>`;
  const inside = item?.placed && groveOn() && Rooms.roomOf(kind);
  let foot;
  if (!item) foot = `${look.level > 1 || look.style !== '1' ? '<p class="muted">Toda construção começa no nível 1, na versão Clássica.</p>' : ''}${payFoot(groveOn() ? 'Escolher o lugar' : 'Comprar', building.price[0], 'gold', 'haven-buy', `data-kind="${kind}"`)}`;
  else if (look.level > level + 1) foot = `<div class="sheet-foot"><p class="need">Primeiro, aprimore para o nível ${level + 1}.</p></div>`;
  else if (look.level > level) foot = payFoot('Aprimorar', Haven.upgradePrice(item), 'gold', 'haven-upgrade', `data-id="${item.id}"`);
  else if (!styles.includes(look.style)) foot = payFoot(`Comprar a versão ${Haven.STYLES.find(style => style.id === look.style).name}`, Haven.PRICES.style, 'brilhos', 'haven-style', `data-id="${item.id}" data-style="${look.style}"`);
  else foot = `<div class="sheet-foot">${using ? '<p class="done-note">Esta é a aparência em uso.</p>' : `<button class="btn gold big" type="button" data-act="haven-look" data-id="${item.id}" data-level="${look.level}" data-style="${look.style}">Usar esta aparência</button>`}</div>`;
  return `${closeButton}<header class="sheet-head">${item ? `<small>Nível ${level} de ${Haven.LIMITS.levels}</small>` : ''}<h2>${esc(building.name)}</h2></header>
    <img class="haven-hero" src="${havenPic(kind, look)}" alt="">
    <div class="haven-looks" role="group" aria-label="Nível">${[1, 2, 3].map(number => option({ level: number, style: look.style }, `Nível ${number}`, number <= level, number === look.level)).join('')}</div>
    <div class="haven-looks" role="group" aria-label="Versão">${Haven.STYLES.map(style => option({ level: look.level, style: style.id }, style.name, Boolean(item) && styles.includes(style.id), style.id === look.style)).join('')}</div>
    ${inside && level < inside.level ? `<p class="muted">A tenda chega no nível ${inside.level}. Aí você poderá entrar e decorar.</p>` : ''}
    ${item && groveOn() ? `<div class="row haven-row"><button class="btn alt" type="button" data-act="haven-move" data-id="${item.id}">${item.placed ? 'Mudar de lugar' : 'Colocar no Santuário'}</button>${item.placed ? `<button class="btn alt" type="button" data-act="haven-store" data-id="${item.id}">Guardar</button>` : ''}</div>` : ''}${foot}`;
}

// Um enfeite na Loja: o botão leva ao Santuário, com ele na mão; só paga quem colocar.
function pieceCard(entry, count, full) {
  const currency = entry.gold ? 'gold' : 'brilhos';
  const price = entry[currency];
  return `<article class="haven-card"><span class="haven-pic"><img src="${havenPic(entry.id)}" alt="" loading="lazy"></span><b>${esc(entry.name)}</b>${count ? `<small>Você tem ${count}</small>` : ''}${full ? '' : lacks(price, currency)}
      <button class="btn buy" type="button" data-act="haven-buy" data-kind="${entry.id}" ${full || App.state[currency] < price ? 'disabled' : ''} aria-label="${currency === 'gold' ? `Comprar ${esc(entry.name)} por ${price} de ouro` : `Comprar ${esc(entry.name)} por ${price} Brilhos`}">${priceText(price, currency)}</button></article>`;
}

function landSheet({ id }) {
  const land = Haven.LANDS.find(item => item.id === id);
  return `${closeButton}<header class="sheet-head"><h2>${esc(land.name)}</h2></header><img class="land-hero" src="${landPic(id)}" alt="">
    <p>Lugar para mais ${Haven.LIMITS.walkingPerLand} monstro: de ${Haven.walkingLimit(App.state.sanctuary)} para ${Haven.walkingLimit(App.state.sanctuary) + Haven.LIMITS.walkingPerLand}.</p>${payFoot('Liberar', Haven.landPrice(App.state.sanctuary), 'gold', 'haven-land', `data-id="${id}"`)}`;
}

// Humor e carinho de quem mora no Santuário, na carta aberta do monstro.
function moodRow(monster) {
  if (!Haven.walkers(App.state).includes(monster)) return '';
  const mood = moodFor(monster);
  return `<div class="mood-row" data-mood="${mood.id}"><span>Humor</span><b>${mood.name}</b>${groveOn() ? `<button class="heart-button" type="button" data-act="haven-pet" data-id="${esc(monster.instanceId)}" aria-label="Fazer carinho em ${esc(def(monster.id).name)}">${icon('heart')}</button>` : ''}</div>`;
}

// ---------- Loja ----------

const shopPart = () => (App.shop === 'repetidas' && !hasRepeated() ? 'itens' : App.shop) || (G.unlocked(App.state, 'shop') || App.state.specialEgg === 'fechado' ? 'itens' : 'santuario');
const shopTabsHtml = () => `<div class="segmented" role="group" aria-label="Partes da Loja">${[['itens', 'Itens'], ['capas', 'Capas'], ['santuario', 'Santuário']].map(([part, label]) => `<button type="button" data-act="shop-part" data-part="${part}" aria-pressed="${shopPart() === part || part === 'itens' && shopPart() === 'repetidas'}">${label}</button>`).join('')}</div>`;
// Preço no botão: tocar compra. Construções e terrenos: a peça inteira é o botão e abre a janela, que mostra tudo antes de pagar.
function havenShopHtml() {
  const { sanctuary } = App.state;
  const landPrice = Haven.landPrice(sanctuary);
  const decor = sanctuary.items.filter(item => !item.look);
  const full = decor.length >= Haven.LIMITS.decor;
  const building = entry => {
    const item = buildingItem(entry.id);
    const upgrade = item && Haven.upgradePrice(item);
    const price = item ? upgrade : entry.price[0];
    return `<button class="haven-card is-open" type="button" data-act="haven-open" data-kind="${entry.id}" ${item && upgrade ? 'data-next="1"' : ''}><span class="haven-pic"><img src="${havenPic(entry.id, item?.look)}" alt=""></span><b>${esc(entry.name)}</b>
      ${item ? `<small>${upgrade ? `Nível ${item.level} → ${item.level + 1}` : `Nível ${item.level} de ${Haven.LIMITS.levels}`}</small>` : ''}${price ? `<span class="price">${priceText(price, 'gold')}</span>` : ''}</button>`;
  };
  const piece = entry => pieceCard(entry, decor.filter(item => item.kind === entry.id).length, full);
  const land = entry => {
    const owned = sanctuary.lands.includes(entry.id);
    const look = `<img src="${landPic(entry.id)}" alt=""><b>${esc(entry.name)}</b>`;
    return owned ? `<article class="haven-card is-land">${look}<small class="done-note">Já é seu</small></article>`
      : `<button class="haven-card is-land is-open" type="button" data-act="land-open" data-id="${entry.id}">${look}<span class="price">${priceText(landPrice, 'gold')}</span></button>`;
  };
  const parts = { construcoes: ['Construções', havenPic('casa')], terrenos: ['Terrenos', landPic('jardim')], enfeites: ['Enfeites', havenPic('cerejeira')] };
  const now = parts[App.havenPart] ? App.havenPart : 'construcoes';
  const lists = {
    construcoes: () => `<div class="haven-grid">${Haven.BUILDINGS.map(building).join('')}</div>`,
    terrenos: () => `${landPrice ? `<p class="muted">Cada terreno abre lugar para mais ${Haven.LIMITS.walkingPerLand} monstro. Hoje cabem ${Haven.walkingLimit(sanctuary)}.</p>` : ''}<div class="haven-grid is-lands">${Haven.LANDS.filter(entry => entry.id !== 'inicio').map(land).join('')}</div>`,
    enfeites: () => `${full ? `<p class="need">O Santuário aceita até ${Haven.LIMITS.decor} enfeites.</p>` : ''}<div class="haven-grid is-decor">${Haven.DECOR.map(piece).join('')}</div>`
  };
  return `<nav class="jumps" aria-label="Partes do Santuário">${Object.entries(parts).map(([id, [label, picture]]) => `<button type="button" data-act="haven-part" data-part="${id}" ${id === now ? 'aria-current="true"' : ''}><img ${id === 'terrenos' ? 'class="is-cover"' : ''} src="${picture}" alt=""><span>${label}</span></button>`).join('')}</nav><h2 class="sr-only">${parts[now][0]}</h2>${lists[now]()}`;
}

// ---------- o mundo ----------

function groveState() {
  const tr = MonCardsI18n.tr;
  const { lands, items } = App.state.sanctuary;
  const room = roomNow();
  const comodo = room && { id: room.id, style: App.state.sanctuary.items.find(item => item.kind === room.id).look.style, fechada: App.state.sanctuary.shut.includes(room.id), nome: tr(room.name), items: App.state.sanctuary.furniture };
  const bichos = Haven.walkers(App.state).map(monster => {
    const { id, ...look } = beastOf(monster.id, monster.variant);
    const mood = moodFor(monster);
    return { ...look, id: monster.instanceId, especie: id, nada: def(id).element === 'Água', humor: mood.id, rotulo: `${def(id).name} · ${tr(mood.name)}` };
  });
  return { heroi: App.state.hero, lands, items, bichos, roads: roadsNow(), comodo, textos: { titulo: tr('Santuário'), sair: tr('Sair'), abrir: tr('Abrir a porta'), fechar: tr('Fechar a porta'), portal: tr('Jornada'), ...Object.fromEntries(Haven.LANDS.filter(land => land.id !== 'inicio').map(land => [land.id, tr(land.name)])) } };
}

window.MC2Santuario = {
  pronto(api) { clearTimeout(Grove.timer); Object.assign(Grove, { api, sent: '', size: '' }); api.camera(freeCamera()); if (Grove.place) api.voltar(Grove.place); Grove.place = null; syncGrove(); const { arrange } = Grove; if (arrange) Grove.ready.then(() => { api.arrumar(true); if (arrange.id) api.pegar(arrange.id); if (arrange.kind) api.experimentar(heldThing()); if (arrange.road) useRoadTool(arrange.road); }); },
  tocou({ portal, terra }) {
    if (App.sheet || Battle.stage || App.busy || App.view !== 'santuario') return;
    if (portal) crossTo('mapa');
    else if (terra) openSheet('terreno', { id: terra });
  },
  // O portal do mundo já aparece, com o nome: o botão que faz o mesmo só volta quando ele sai da tela.
  portalNaTela(seen) { document.body.classList.toggle('portal-seen', seen); },
  carinho(id) { Som.play('pet'); petMonster(id); },
  passo: chao => Som.play('step', chao),
  saiu() { if (App.view === 'santuario' && !App.sheet && !Grove.arrange) leaveRoom(); },
  // Passou pela porta de uma construção: entra.
  entrar(kind) { if (!App.sheet && !Battle.stage && !App.busy && App.view === 'santuario' && !Grove.arrange && !touring() && Rooms.isOpen(App.state.sanctuary, kind)) enterRoom(kind); },
  bloqueada() { toast('A porta está bloqueada. Abra espaço na frente dela.'); },
  porta() { if (!App.sheet && !App.busy && !Grove.arrange) toggleDoor(); },
  estrada(cells) { for (const [x, z, kind] of cells) Grove.edits.set(`${x},${z}`, kind); clearTimeout(Grove.saving); Grove.saving = setTimeout(saveRoads, 400); },
  estradaCheia() { toast(`O Santuário aceita até ${Haven.LIMITS.roads} blocos de estrada.`); },
  // Em Arrumar, tocar numa construção mostra as opções dela; os enfeites e os móveis vêm direto para a mão.
  // `dragging`: a pessoa já está arrastando; ao soltar, `soltou` guarda o lugar novo. Devolve true se pode pegar.
  pegou(id, dragging = false) {
    if (App.busy || App.sheet || !Grove.arrange || Grove.arrange.kind) return false;
    if (dragging) { if (Grove.arrange.id) return false; Object.assign(Grove.arrange, { id }); Grove.reason = null; render(); return true; }
    const building = !Grove.room && havenItem(id);
    settleHeld().then(() => { if (!Grove.arrange || App.sheet) return; if (building?.look) openSheet('construcao', { what: building.kind }); else Grove.ready.then(() => { if (Grove.arrange) holdItem(id); }); });
    return true;
  },
  soltou() { if (!Grove.reason) settleHeld(); },
  lugar(reason) {
    Grove.reason = reason;
    const line = $('#havenReason');
    if (!line) return;
    line.textContent = reasonText();
    line.classList.toggle('is-bad', Boolean(reason));
    $('#havenPut').disabled = Boolean(reason);
  },
  falhou() { endGrove(); Object.assign(Grove, { off: true, arrange: null }); if (App.state) { painted = ''; render(); } },
  // Perdeu o vídeo: abre de novo, igual. Depois de três vezes, a tela avisa.
  perdido() { if (++Grove.lost > 2) return window.MC2Santuario.falhou(); setTimeout(restartGrove, 400); }
};
function endGrove() { clearTimeout(Grove.timer); document.body.classList.remove('portal-seen'); Grove.frame?.remove(); Object.assign(Grove, { frame: null, api: null, running: false, sent: '', size: '', ready: Promise.resolve() }); }
function restartGrove() { endGrove(); if (App.state) render(); }

// Manda ao mundo só o que mudou. `ready`: termina quando o mundo já mostra o último estado.
function syncGrove() {
  const on = groveOn();
  document.body.classList.toggle('has-grove', on);
  if (App.view !== 'santuario') { if (Grove.arrange) leaveArrange(); if (App.view === 'mapa' && Grove.frame && !roomForTwo()) endGrove(); }
  if (!on || !App.state?.demoDone || App.state.focus) return pulseGrove();
  if (!Grove.frame) { if (App.view === 'santuario') { Grove.frame = worldFrame('recanto', 'Santuário', 'santuario.html'); Grove.timer = setTimeout(() => window.MC2Santuario.falhou(), 60000); } return; }
  if (!Grove.api) return;
  const state = groveState();
  const text = JSON.stringify(state);
  if (text !== Grove.sent) { Grove.sent = text; Grove.ready = Promise.resolve(Grove.api.definir(state)); }
  measureGrove();
  pulseGrove();
}
function measureGrove() {
  const size = Grove.api && App.view === 'santuario' && panelSpace();
  if (size && String(size) !== Grove.size) { Grove.size = String(size); Grove.api.espaco(...size); }
}
function pulseGrove() {
  if (!Grove.api) return;
  const seen = document.body.dataset.view === 'santuario' && !App.sheet && !Battle.stage && !document.hidden;
  if (seen === Grove.running) return;
  Grove.running = seen;
  if (seen) Grove.api.ligar(); else Grove.api.desligar();
}
setInterval(pulseGrove, 300);
addEventListener('resize', () => requestAnimationFrame(measureGrove));
// Setas ou WASD andam (ou movem o que está na mão).
for (const [type, down] of [['keydown', true], ['keyup', false]]) document.addEventListener(type, event => {
  if (App.view !== 'santuario' || !Grove.running || event.ctrlKey || event.metaKey || event.altKey || event.target.matches?.('input, select, textarea')) return;
  if (Grove.api.tecla(event.key, down)) event.preventDefault();
});

// ---------- arrumar ----------

function startArrange({ id = null, kind = null, tab = null } = {}) { Grove.arrange = { id: null, kind: null, tab }; Grove.api?.arrumar(true); if (id) holdItem(id); else if (kind) tryPiece(kind); else render(); }
function holdItem(id, beside = null) { Grove.reason = null; Object.assign(Grove.arrange, { id, kind: null }); Grove.api?.pegar(id, beside); render(); }
// Experimenta algo da fileira: aparece no chão antes de pagar.
function tryPiece(kind, beside = null) { Grove.reason = null; Object.assign(Grove.arrange, { id: null, kind }); render(); Grove.ready.then(() => { if (Grove.arrange?.kind === kind) Grove.api?.experimentar(heldThing(), beside); }); }
function dropItem() { Object.assign(Grove.arrange, { id: null, kind: null }); render(); Grove.ready.then(() => { if (Grove.arrange && !Grove.arrange.id && !Grove.arrange.kind) Grove.api?.largar(); }); }
// Solta o que está na mão. O que já era do lugar fica onde a pessoa deixou, se couber; o que não foi comprado some.
async function settleHeld() {
  const spot = Grove.api?.posicao();
  const item = Grove.arrange?.id && thingOf(Grove.arrange.id);
  if (!item && !Grove.arrange?.kind) return;
  if (item && spot?.id === item.id && !spot.motivo && inPlace(item) && (spot.x !== item.x || spot.z !== item.z || spot.turn !== item.turn)) { await act(Grove.room ? 'room.place' : 'sanctuary.place', { ...(Grove.room ? { room: Grove.room } : {}), id: item.id, x: spot.x, z: spot.z, turn: spot.turn }); }
  if (Grove.arrange) dropItem();
}
// Da Loja ou da janela de uma construção para o lugar: a peça já vem na mão.
function goPlace(what) { Grove.room = null; App.view = 'santuario'; if (App.sheet) closeSheet(); painted = ''; startArrange(what); }
function enterRoom(id) { if (Grove.arrange) leaveArrange(); Grove.room = id; App.view = 'santuario'; closeSheet(); painted = ''; render(); }
function leaveRoom() { Grove.room = null; painted = ''; render(); }
async function toggleDoor() { const room = Grove.room; const shut = !App.state.sanctuary.shut.includes(room); if (await act('room.door', { room, shut })) { Som.play('door', shut); render(); } }
function leaveArrange() { saveRoads(); Grove.arrange = null; Grove.ready.then(() => Grove.api?.arrumar(false)); }

// ---------- carinho ----------

// Só os primeiros do dia mudam o humor; os outros ficam só no aparelho, sem pedido ao servidor.
async function petMonster(id, tries = 3) {
  if (!App.state.monsters.some(monster => monster.instanceId === id) || Haven.petsLeft(App.state.sanctuary, id, context().today) <= 0) return;
  if (App.busy) { if (tries) setTimeout(() => petMonster(id, tries - 1), 700); return; }
  if (!await act('sanctuary.pet', { id })) return;
  if (App.view === 'santuario' && !App.sheet) render();
}

const havenHandlers = {
  'haven-retry'() { Object.assign(Grove, { off: false, lost: 0 }); painted = ''; render(); },
  'tour-next'() { tourStep++; render(); },
  'tour-end': endTour,
  async 'tour-go'() { await endTour(); crossTo('mapa'); },
  'haven-arrange': () => startArrange(),
  'haven-camera'() {
    const free = !freeCamera();
    Grove.free = free;
    try { localStorage.setItem('moncards2-camera', free ? 'livre' : 'fixa'); } catch { /* navegação privada: vale só agora */ }
    Grove.api?.camera(free);
    render();
    const mouse = matchMedia('(pointer: fine)').matches;
    toast(free ? (mouse ? 'Arraste para girar, clique para andar. A rodinha dá zoom.' : 'Arraste para girar, toque para andar. Dois dedos dão zoom.') : (mouse ? 'Câmera fixa. A rodinha dá zoom.' : 'Câmera fixa. Dois dedos dão zoom.'));
  },
  async 'haven-done'() { await settleHeld(); if (Grove.arrange) leaveArrange(); render(); },
  'haven-pick': data => holdItem(Number(data.id)),
  'haven-drop': dropItem,
  'haven-turn': () => Grove.api?.girar(),
  'arrange-tab'(data) { Grove.arrange.tab = data.tab; useRoadTool(data.tab === 'estradas' ? 'terra' : null); if (data.tab !== 'estradas') saveRoads(); },
  'haven-try'({ kind }) {
    const [price, currency] = priceOf(kind);
    if (isFull(kind)) return toast(Rooms.pieceOf(kind) ? `Você já tem ${Rooms.LIMIT} móveis, o máximo.` : `O Santuário aceita até ${Haven.LIMITS.decor} enfeites.`);
    if (App.state[currency] < price) return toast(missingText(price, currency));
    tryPiece(kind);
  },
  async 'haven-put'() {
    const spot = Grove.api?.posicao();
    if (!spot || spot.motivo || App.busy || !Grove.arrange) return;
    const { room, arrange: { kind: buying } } = Grove;
    const place = { ...(room ? { room } : {}), x: spot.x, z: spot.z, turn: spot.turn };
    if (!buying) {
      const { kind } = thingOf(spot.id);
      const fresh = !inPlace(thingOf(spot.id));
      if (!await act(room ? 'room.place' : 'sanctuary.place', { ...place, id: spot.id }) || !Grove.arrange) return;
      // Vários iguais guardados: o próximo já vem para a mão.
      const next = fresh && trayThings().find(item => item.kind === kind);
      dropItem();
      if (next) Grove.ready.then(() => { if (Grove.arrange && !Grove.arrange.id && !Grove.arrange.kind) holdItem(next.id, spot); });
      return;
    }
    const result = await act(room ? 'room.buy' : 'sanctuary.buy', { ...place, kind: buying });
    if (!result) return;
    Som.play('coin');
    if (!Grove.arrange) return;
    // A próxima igual já vem encaixada, enquanto houver com que pagar. Construção é uma só.
    const [price, currency] = priceOf(buying);
    if (Haven.isBuilding(buying)) { dropItem(); Grove.ready.then(() => Grove.api?.brilhar(result.id)); } else if (isFull(buying) || App.state[currency] < price) { dropItem(); if (!isFull(buying)) toast(missingText(price, currency)); } else tryPiece(buying, spot);
  },
  async 'haven-store'(data) {
    const id = Number(data.id) || Grove.arrange?.id;
    if (!await act(Grove.room && !App.sheet ? 'room.store' : 'sanctuary.store', { id })) return;
    if (App.sheet) closeSheet(); else dropItem();
    toast('Guardado. Está em Arrumar, para quando você quiser.');
  },
  async 'haven-move'(data) {
    const id = Number(data.id);
    Grove.room = null;
    if (groveOn()) return goPlace({ id });
    App.view = 'santuario';
    const spot = Haven.freeSpot(App.state.sanctuary, havenItem(id).kind, 0, 1, id);
    if (!spot) { closeSheet(); return toast('Não há mais espaço. Libere outro terreno ou guarde algo.'); }
    await act('sanctuary.place', { id, ...spot, turn: 0 });
    closeSheet();
  },
  'room-leave': leaveRoom,
  'room-door': toggleDoor,
  'road-tool': data => useRoadTool(data.tool),
  'shop-part'(data) { App.shop = data.part; render(); scrollTo(0, 0); },
  'haven-part'(data) { App.havenPart = data.part; render(); scrollTo(0, 0); },
  'haven-open'(data) { const item = buildingItem(data.kind); openSheet('construcao', { what: data.kind, see: data.next && item ? { level: item.level + 1, style: item.look.style } : null }); },
  'land-open'(data) { openSheet('terreno', { id: data.id }); },
  'haven-see'(data) { App.sheet.see = { level: Number(data.level), style: data.style }; drawSheet(); },
  // Sem o 3D, a compra vai para os guardados.
  async 'haven-buy'({ kind }) { if (groveOn()) return goPlace({ kind, tab: Haven.isBuilding(kind) ? 'construcoes' : 'enfeites' }); if (await act('sanctuary.buy', { kind })) { if (App.sheet) closeSheet(); render(); toast('Guardado. Está em Arrumar, para quando você quiser.'); } },
  async 'haven-upgrade'(data) { changed(Number(data.id), await act('sanctuary.upgrade', { id: Number(data.id) }), 'Ficou mais bonito!', 'coin'); },
  async 'haven-style'(data) { changed(Number(data.id), await act('sanctuary.style', { id: Number(data.id), style: data.style }), 'Versão nova!', 'coin'); },
  async 'haven-look'(data) { changed(Number(data.id), await act('sanctuary.look', { id: Number(data.id), level: Number(data.level), style: data.style }), 'Aparência trocada.'); },
  async 'haven-land'(data) {
    if (!await act('sanctuary.land', { id: data.id })) return;
    App.view = 'santuario';
    if (App.sheet) closeSheet(); else { painted = ''; render(); }
    Som.play('coin');
    toast(`Terreno liberado! Agora cabem ${Haven.walkingLimit(App.state.sanctuary)} monstros.`);
  },
  // O carinho só acontece no Santuário, com o herói indo até o monstro (pedido do dono); quem não está lá não recebe.
  'haven-pet'({ id }) {
    if (!groveOn() || !Haven.walkers(App.state).some(monster => monster.instanceId === id)) return;
    Grove.room = null;
    App.view = 'santuario';
    closeSheet();
    Grove.ready.then(() => { if (!App.sheet) Grove.api?.visitar(id); });
  }
};
// Depois de mudar uma construção: no Santuário, a janela fecha para a pessoa ver o resultado; na Loja, ela continua aberta.
function changed(id, result, message, sound) {
  if (!result) return;
  if (sound) Som.play(sound);
  const item = havenItem(id);
  if (App.view === 'santuario' && item.placed && Grove.api) { closeSheet(); Grove.ready.then(() => { Grove.api?.mostrar(id); Grove.api?.brilhar(id); }); } else { App.sheet.see = null; render(); drawSheet(); }
  toast(message);
}
