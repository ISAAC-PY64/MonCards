'use strict';

// O Santuário: o lugar dos monstros, com o mesmo mundo em 3D da Jornada (mundo/santuario.html, numa página própria atrás das telas).
// O mundo só mostra e avisa o que a pessoa tocou. Compras, lugares e humor passam sempre pelo servidor (rules/sanctuary.js).
// Só um dos dois mundos fica aberto por vez. Ele só existe em 3D, sempre com o mesmo visual: se não abrir, a tela avisa.

const Haven = MC2Sanctuary;
const Grove = { api: null, frame: null, timer: 0, running: false, sent: '', ready: Promise.resolve(), size: '', off: false, lost: 0, arrange: null, reason: null };
const groveOn = () => !Grove.off && has3d();
const isWorld = view => view === 'mapa' || view === 'santuario';
const WORLD_NAMES = { mapa: 'Jornada', santuario: 'Santuário' };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const havenPic = (kind, look = null) => `../MonCards2/art/santuario/${kind}${look ? `-${look.level}-${look.style}` : Haven.isBuilding(kind) ? '-1-1' : ''}.webp`;
const landPic = id => `../MonCards2/art/santuario/terra-${id}.webp`;
const havenItem = id => App.state.sanctuary.items.find(item => item.id === id);
const buildingItem = kind => App.state.sanctuary.items.find(item => item.kind === kind);
const storedItems = () => App.state.sanctuary.items.filter(item => !item.placed);
const moodFor = monster => { const value = Haven.moodOf(App.state.sanctuary, monster.instanceId, context().today); return { value, ...Haven.moodName(value) }; };

// ---------- passar de um mundo para o outro ----------

// As duas imagens da passagem: o interior do portal (scripts/portal-passagem.mjs) e o portal do dono, grande.
const PASSAGE = ['portal-dentro', 'portal-grande'].map(name => `../MonCards2/art/icones/${name}.webp?v=1`);
const PORTAL_TURN = 9000; // uma volta do redemoinho, igual no CSS; a tela refeita continua do mesmo ponto
const portalButton = to => `<button class="portal-button" type="button" data-cross="${to}" aria-label="${to === 'mapa' ? 'Ir para a Jornada' : 'Ir para o Santuário'}"><span class="portal-pic">${symbolPic('portal')}<i style="animation-delay:-${Date.now() % PORTAL_TURN}ms"></i></span><span class="portal-word" aria-hidden="true">${WORLD_NAMES[to]}</span></button>`;

// A pessoa entra no portal: ele se abre a partir do botão, cresce até ela passar por dentro, o redemoinho de luz cobre a
// tela, e o outro mundo aparece no fim. Só `transform` e `opacity`, para continuar liso enquanto o mundo novo carrega.
async function crossTo(view) {
  if (App.view === view || App.sheet || Battle.stage || App.busy || crossTo.busy) return;
  if (touring()) hear('tutorial');
  crossTo.busy = true;
  Som.play('portal');
  const box = $('.portal-button')?.getBoundingClientRect();
  const x = box ? box.left + box.width / 2 : innerWidth / 2;
  const y = box ? box.top + 34 : innerHeight / 2;
  const wipe = calm() ? null : Object.assign(document.createElement('div'), { className: 'portal-wipe', innerHTML: `<img class="passage-swirl" src="${PASSAGE[0]}" alt=""><img class="passage-gate" src="${PASSAGE[1]}" alt=""><i></i>` });
  try {
    if (wipe) {
      document.body.append(wipe);
      const [swirl, gate, light] = wipe.children;
      const last = { fill: 'both' };
      swirl.animate([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(-150deg) scale(1.5)' }], { duration: 1700, easing: 'cubic-bezier(.4,0,.6,1)', ...last });
      gate.animate([{ transform: 'scale(.45)', opacity: 0 }, { transform: 'scale(.82)', opacity: 1, offset: .22 }, { transform: 'scale(1)', opacity: 1, offset: .5, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: 'scale(3)', opacity: 1, offset: .86 }, { transform: 'scale(5)', opacity: 0 }], { duration: 1000, ...last });
      light.animate([{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: 1500, ...last });
      wipe.animate([{ clipPath: `circle(26px at ${x}px ${y}px)` }, { clipPath: `circle(150vmax at ${x}px ${y}px)` }], { duration: 480, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' });
      await new Promise(done => { setTimeout(done, 1040); });
    }
    App.view = view;
    painted = '';
    render();
    if (wipe) await wipe.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 140, fill: 'forwards' }).finished;
  } finally { wipe?.remove(); crossTo.busy = false; }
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

const REASONS = { mato: 'Aqui é mato. Leve para a parte aberta.', agua: 'Na água não dá.', portal: 'Muito perto do portal.', objeto: 'Muito perto de outra coisa.' };
const reasonText = () => REASONS[Grove.reason] || 'Arraste para escolher o lugar.';

function havenLine() {
  const missing = Haven.walkers(App.state).find(monster => moodFor(monster).id === 'saudade');
  if (missing) return `${esc(def(missing.id).name)} está com saudade de você.`;
  return storedItems().length ? 'Você tem coisas guardadas para colocar.' : 'Toque no chão para andar e nos monstros para fazer carinho.';
}
function sanctuaryHtml() {
  const tour = touring() && !Grove.arrange;
  document.body.dataset.tour = tour ? TOUR[tourStep].show || '' : '';
  if (!groveOn()) return lostHtml();
  if (tour) return `<h1 class="sr-only">Santuário</h1>${portalButton('mapa')}${tourHtml()}`;
  return `<h1 class="sr-only">Santuário</h1>${Grove.arrange ? arrangeHtml() : `${portalButton('mapa')}<section class="journey haven" aria-label="Santuário">
    <div class="journey-place"><small>${havenLine()}</small><h2>Santuário</h2></div>${havenButtons()}</section>`}`;
}
const havenButtons = (arrange = true) => `<div class="haven-actions">${arrange ? `<button class="btn gold" type="button" data-act="haven-arrange">${icon('move')}<span>Arrumar</span></button>` : ''}<button class="btn alt" type="button" data-go="passeio">${icon('paw')}<span>Monstros</span></button><button class="btn alt" type="button" data-act="haven-shop">${icon('shop')}<span>Loja</span></button></div>`;

function arrangeHtml() {
  const held = havenItem(Grove.arrange.id);
  if (held) {
    return `<section class="journey haven is-arranging" aria-label="Arrumar o Santuário"><div class="journey-top"><div class="journey-place" aria-live="polite"><small id="havenReason" class="${Grove.reason ? 'is-bad' : ''}">${reasonText()}</small><h2>${esc(Haven.defOf(held.kind).name)}</h2></div>
      <button class="journey-icon" type="button" data-act="haven-drop" aria-label="Deixar como estava">${icon('close')}</button></div>
      <div class="haven-actions"><button class="btn alt" type="button" data-act="haven-turn">${icon('turn')}<span>Girar</span></button>${held.placed ? `<button class="btn alt" type="button" data-act="haven-store">${icon('box')}<span>Guardar</span></button>` : ''}<button class="btn gold" id="havenPut" type="button" data-act="haven-put" ${Grove.reason ? 'disabled' : ''}>${icon('check')}<span>Pôr aqui</span></button></div></section>`;
  }
  const groups = Object.entries(Object.groupBy ? Object.groupBy(storedItems(), item => item.kind) : storedItems().reduce((all, item) => { (all[item.kind] ||= []).push(item); return all; }, {}));
  return `<section class="journey haven is-arranging" aria-label="Arrumar o Santuário"><div class="journey-place"><small>${groups.length ? 'Toque em algo guardado para colocar, ou no que já está no chão para mudar.' : 'Toque no que quer mudar de lugar. Arraste para olhar em volta.'}</small><h2>Arrumar</h2></div>
    ${groups.length ? `<div class="haven-tray" role="group" aria-label="Guardados">${groups.map(([kind, items]) => `<button type="button" data-act="haven-pick" data-id="${items[0].id}" aria-label="Colocar ${esc(Haven.defOf(kind).name)}"><img src="${havenPic(kind, items[0].look)}" alt="">${items.length > 1 ? `<b>×${items.length}</b>` : ''}</button>`).join('')}</div>` : ''}
    <div class="haven-actions"><button class="btn alt" type="button" data-act="haven-shop">${icon('shop')}<span>Loja</span></button><button class="btn gold" type="button" data-act="haven-done">${icon('check')}<span>Pronto</span></button></div></section>`;
}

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
  let foot;
  if (!item) foot = `${look.level > 1 || look.style !== '1' ? '<p class="muted">Toda construção começa no nível 1, na versão Clássica.</p>' : ''}${payFoot('Comprar', building.price[0], 'gold', 'haven-buy', `data-kind="${kind}"`)}`;
  else if (look.level > level + 1) foot = `<div class="sheet-foot"><p class="need">Primeiro, aprimore para o nível ${level + 1}.</p></div>`;
  else if (look.level > level) foot = payFoot('Aprimorar', Haven.upgradePrice(item), 'gold', 'haven-upgrade', `data-id="${item.id}"`);
  else if (!styles.includes(look.style)) foot = payFoot(`Comprar a versão ${Haven.STYLES.find(style => style.id === look.style).name}`, Haven.PRICES.style, 'brilhos', 'haven-style', `data-id="${item.id}" data-style="${look.style}"`);
  else foot = `<div class="sheet-foot">${using ? '<p class="done-note">Esta é a aparência em uso.</p>' : `<button class="btn gold big" type="button" data-act="haven-look" data-id="${item.id}" data-level="${look.level}" data-style="${look.style}">Usar esta aparência</button>`}</div>`;
  return `${closeButton}<header class="sheet-head"><small>${item ? `Nível ${level} de ${Haven.LIMITS.levels}` : 'Construção'}</small><h2>${esc(building.name)}</h2></header>
    <img class="haven-hero" src="${havenPic(kind, look)}" alt="">
    <div class="haven-looks" role="group" aria-label="Nível">${[1, 2, 3].map(number => option({ level: number, style: look.style }, `Nível ${number}`, number <= level, number === look.level)).join('')}</div>
    <div class="haven-looks" role="group" aria-label="Versão">${Haven.STYLES.map(style => option({ level: look.level, style: style.id }, style.name, Boolean(item) && styles.includes(style.id), style.id === look.style)).join('')}</div>
    ${item && groveOn() ? `<div class="row haven-row"><button class="btn alt" type="button" data-act="haven-move" data-id="${item.id}">${item.placed ? 'Mudar de lugar' : 'Colocar no Santuário'}</button>${item.placed ? `<button class="btn alt" type="button" data-act="haven-store" data-id="${item.id}">Guardar</button>` : ''}</div>` : ''}${foot}`;
}

function landSheet({ id }) {
  const land = Haven.LANDS.find(item => item.id === id);
  return `${closeButton}<header class="sheet-head"><small>Terreno novo</small><h2>${esc(land.name)}</h2></header><img class="land-hero" src="${landPic(id)}" alt="">
    <p>Mais espaço para construir, e mais ${Haven.LIMITS.walkingPerLand} monstro passeando: de ${Haven.walkingLimit(App.state.sanctuary)} para ${Haven.walkingLimit(App.state.sanctuary) + Haven.LIMITS.walkingPerLand}.</p>${payFoot('Liberar', Haven.landPrice(App.state.sanctuary), 'gold', 'haven-land', `data-id="${id}"`)}`;
}

const boughtSheet = ({ id }) => { const item = havenItem(id); return `<header class="sheet-head"><small>Agora é seu</small><h2>${esc(Haven.defOf(item.kind).name)}</h2></header><img class="haven-hero" src="${havenPic(item.kind, item.look)}" alt="">
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="haven-move" data-id="${id}">Colocar no Santuário</button><button class="btn alt" type="button" data-act="close">Continuar na Loja</button></div>`; };

const LAND_GAIN = `Cada terreno novo leva mais ${Haven.LIMITS.walkingPerLand} monstro para passear.`;
function walkSheet() {
  const walking = Haven.walkers(App.state).map(monster => monster.instanceId);
  const limit = Haven.walkingLimit(App.state.sanctuary);
  const full = walking.length >= limit;
  const more = Haven.landPrice(App.state.sanctuary) !== null;
  const list = [...App.state.monsters].sort((a, b) => walking.includes(b.instanceId) - walking.includes(a.instanceId) || b.level - a.level);
  return `${closeButton}<header class="sheet-head"><h2>Quem passeia</h2></header><p class="muted">${full ? more ? `${limit} já estão passeando, o máximo para este tamanho. Tire um para levar outro.` : `${limit} já estão passeando, o máximo. Tire um para levar outro.` : `Até ${limit} monstros passeiam ao mesmo tempo.`}</p>
    ${more ? `<p class="walk-more"><span>${LAND_GAIN}</span><button class="btn alt" type="button" data-act="haven-lands">Ver terrenos</button></p>` : ''}
    <ul class="walk-list">${list.map(monster => {
    const id = esc(monster.instanceId);
    const name = esc(def(monster.id).name);
    const mood = moodFor(monster);
    const on = walking.includes(monster.instanceId);
    return `<li data-mood="${mood.id}"><img src="${esc(art(monster.id, monster.variant))}" alt=""><div><b>${name}</b><span class="hud-bar" role="img" aria-label="Humor: ${mood.value} de 100"><i style="width:${mood.value}%"></i></span><small>${mood.name}</small></div>
      <button class="heart-button" type="button" data-act="haven-pet" data-id="${id}" aria-label="Fazer carinho em ${name}">${icon('heart')}</button>
      <button class="btn ${on ? 'gold' : 'alt'}" type="button" data-act="haven-walk" data-id="${id}" aria-pressed="${on}" ${!on && full ? 'disabled' : ''}>${on ? 'Passeando' : 'Levar'}</button></li>`;
  }).join('')}</ul><p class="muted">O humor sobe quando você foca e com os ${Haven.MOOD.petsPerDay} primeiros carinhos do dia em cada um. Ele muda o jeito de passear, não as lutas.</p>`;
}

// ---------- Loja ----------

const shopPart = () => App.shop || (G.unlocked(App.state, 'shop') ? 'itens' : 'santuario');
const shopTabsHtml = () => `<div class="segmented" role="group" aria-label="Partes da Loja">${[['itens', 'Itens'], ['santuario', 'Santuário']].map(([part, label]) => `<button type="button" data-act="shop-part" data-part="${part}" aria-pressed="${shopPart() === part}">${label}</button>`).join('')}</div>`;
function havenShopHtml() {
  const { sanctuary } = App.state;
  const landPrice = Haven.landPrice(sanctuary);
  const decor = sanctuary.items.filter(item => !item.look);
  const full = decor.length >= Haven.LIMITS.decor;
  const building = entry => {
    const item = buildingItem(entry.id);
    const upgrade = item && Haven.upgradePrice(item);
    return `<article class="haven-card"><button class="haven-pic" type="button" data-act="haven-open" data-kind="${entry.id}" aria-label="Ver ${esc(entry.name)}"><img src="${havenPic(entry.id, item?.look)}" alt=""></button><b>${esc(entry.name)}</b>
      <small>${item ? `Nível ${item.level} de ${Haven.LIMITS.levels}` : '3 níveis e 3 versões'}</small>${item ? (upgrade ? lacks(upgrade, 'gold') : '') : lacks(entry.price[0], 'gold')}
      <button class="btn ${item && !upgrade ? 'alt' : 'gold'}" type="button" data-act="haven-open" data-kind="${entry.id}" ${item && upgrade ? 'data-next="1"' : ''}>${!item ? `<span>Ver</span> <span class="price">${priceText(entry.price[0], 'gold')}</span>` : upgrade ? `<span>Aprimorar</span> <span class="price">${priceText(upgrade, 'gold')}</span>` : 'Ver versões'}</button></article>`;
  };
  const piece = entry => {
    const currency = entry.gold ? 'gold' : 'brilhos';
    const price = entry[currency];
    const count = decor.filter(item => item.kind === entry.id).length;
    return `<article class="haven-card"><span class="haven-pic"><img src="${havenPic(entry.id)}" alt=""></span><b>${esc(entry.name)}</b><small>Você tem ${count}</small>${full ? '' : lacks(price, currency)}
      <button class="btn gold" type="button" data-act="haven-buy" data-kind="${entry.id}" ${full || App.state[currency] < price ? 'disabled' : ''} aria-label="${currency === 'gold' ? `Comprar ${esc(entry.name)} por ${price} de ouro` : `Comprar ${esc(entry.name)} por ${price} Brilhos`}">${priceText(price, currency)}</button></article>`;
  };
  const land = entry => {
    const owned = sanctuary.lands.includes(entry.id);
    return `<article class="haven-card is-land"><img src="${landPic(entry.id)}" alt=""><b>${esc(entry.name)}</b>${owned ? '<small class="done-note">Já é seu</small>' : `${lacks(landPrice, 'gold')}<button class="btn gold" type="button" data-act="haven-land" data-id="${entry.id}" ${App.state.gold < landPrice ? 'disabled' : ''} aria-label="Liberar ${esc(entry.name)} por ${landPrice} de ouro">${priceText(landPrice, 'gold')}</button>`}</article>`;
  };
  return `<h2>Construções</h2><p class="muted">Aprimore para ficarem mais bonitas e troque de aparência quando quiser. Nada aqui muda as lutas.</p><div class="haven-grid">${Haven.BUILDINGS.map(building).join('')}</div>
    <h2 id="terrenos">Terrenos</h2><p class="muted">${landPrice ? `Cada terreno novo leva mais ${Haven.LIMITS.walkingPerLand} monstro para passear. Hoje, passeiam até ${Haven.walkingLimit(sanctuary)}. O preço sobe a cada terreno.` : 'Você liberou todos os terrenos.'}</p><div class="haven-grid is-lands">${Haven.LANDS.filter(entry => entry.id !== 'inicio').map(land).join('')}</div>
    <h2>Enfeites</h2>${full ? `<p class="need">O Santuário aceita até ${Haven.LIMITS.decor} enfeites.</p>` : `<p class="muted">Compre quantos quiser, até ${Haven.LIMITS.decor} no total.</p>`}<div class="haven-grid">${Haven.DECOR.map(piece).join('')}</div>`;
}

// ---------- o mundo ----------

function groveState() {
  const tr = MonCardsI18n.tr;
  const { lands, items } = App.state.sanctuary;
  const bichos = Haven.walkers(App.state).map(monster => {
    const { id, ...look } = beastOf(monster.id, monster.variant);
    const mood = moodFor(monster);
    return { ...look, id: monster.instanceId, especie: id, humor: mood.id, rotulo: `${def(id).name} · ${tr(mood.name)}` };
  });
  return { heroi: App.state.hero, lands, items, bichos, textos: { titulo: tr('Santuário'), portal: tr('Jornada'), ...Object.fromEntries(Haven.LANDS.filter(land => land.id !== 'inicio').map(land => [land.id, tr(land.name)])) } };
}

window.MC2Santuario = {
  pronto(api) { clearTimeout(Grove.timer); Object.assign(Grove, { api, sent: '', size: '' }); syncGrove(); const { arrange } = Grove; if (arrange) Grove.ready.then(() => { api.arrumar(true); if (arrange.id) api.pegar(arrange.id); }); },
  tocou({ portal, terra, item }) {
    if (App.sheet || Battle.stage || App.busy || App.view !== 'santuario') return;
    if (portal) crossTo('mapa');
    else if (terra) openSheet('terreno', { id: terra });
    else if (havenItem(item)?.look) openSheet('construcao', { what: havenItem(item).kind });
  },
  carinho(id) { Som.play('pet'); petMonster(id); },
  passo: () => Som.play('step'),
  pegou(id) { if (App.busy || !Grove.arrange) return; holdItem(id); },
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
function endGrove() { clearTimeout(Grove.timer); Grove.frame?.remove(); Object.assign(Grove, { frame: null, api: null, running: false, sent: '', size: '', ready: Promise.resolve() }); }
function restartGrove() { endGrove(); if (App.state) render(); }

// Manda ao mundo só o que mudou. `ready`: termina quando o mundo já mostra o último estado.
function syncGrove() {
  const on = groveOn();
  document.body.classList.toggle('has-grove', on);
  if (App.view !== 'santuario') { if (Grove.arrange) leaveArrange(); if (App.view === 'mapa' && Grove.frame) endGrove(); }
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

function startArrange(id = null) { Grove.arrange = { id: null }; Grove.api?.arrumar(true); if (id) holdItem(id); else render(); }
function holdItem(id) { Grove.reason = null; Grove.arrange.id = id; Grove.api?.pegar(id); render(); }
function dropItem() { Grove.arrange.id = null; render(); Grove.ready.then(() => { if (!Grove.arrange?.id) Grove.api?.largar(); }); }
function leaveArrange() { Grove.arrange = null; Grove.ready.then(() => Grove.api?.arrumar(false)); }

// ---------- carinho ----------

// Só os primeiros do dia mudam o humor; os outros ficam só no aparelho, sem pedido ao servidor.
async function petMonster(id, tries = 3) {
  if (!App.state.monsters.some(monster => monster.instanceId === id) || Haven.petsLeft(App.state.sanctuary, id, context().today) <= 0) return;
  if (App.busy) { if (tries) setTimeout(() => petMonster(id, tries - 1), 700); return; }
  if (!await act('sanctuary.pet', { id })) return;
  if (App.sheet?.kind === 'passeio') drawSheet(); else if (App.view === 'santuario' && !App.sheet) render();
}

const havenHandlers = {
  'haven-retry'() { Object.assign(Grove, { off: false, lost: 0 }); painted = ''; render(); },
  'tour-next'() { tourStep++; render(); },
  'tour-end': endTour,
  async 'tour-go'() { await endTour(); crossTo('mapa'); },
  'haven-arrange': () => startArrange(),
  'haven-done'() { leaveArrange(); render(); },
  'haven-pick': data => holdItem(Number(data.id)),
  'haven-drop': dropItem,
  'haven-turn': () => Grove.api?.girar(),
  async 'haven-put'() {
    const spot = Grove.api?.posicao();
    if (!spot || spot.motivo) return;
    const { kind } = havenItem(spot.id);
    const fresh = !havenItem(spot.id).placed;
    if (!await act('sanctuary.place', { id: spot.id, x: spot.x, z: spot.z, turn: spot.turn }) || !Grove.arrange) return;
    // Vários iguais guardados (cercas, flores): o próximo já vem para a mão.
    const next = fresh && storedItems().find(item => item.kind === kind);
    dropItem();
    if (next) Grove.ready.then(() => { if (Grove.arrange && !Grove.arrange.id) holdItem(next.id); });
  },
  async 'haven-store'(data) {
    const id = Number(data.id) || Grove.arrange?.id;
    if (!await act('sanctuary.store', { id })) return;
    if (App.sheet) closeSheet(); else dropItem();
    toast('Guardado. Está em Arrumar, para quando você quiser.');
  },
  async 'haven-move'(data) {
    const id = Number(data.id);
    App.view = 'santuario';
    if (groveOn()) { closeSheet(); if (!App.sheet) startArrange(id); return; }
    const spot = Haven.freeSpot(App.state.sanctuary, havenItem(id).kind, 0, 1, id);
    if (!spot) { closeSheet(); return toast('Não há mais espaço. Libere outro terreno ou guarde algo.'); }
    await act('sanctuary.place', { id, ...spot, turn: 0 });
    closeSheet();
  },
  'haven-shop'() { App.shop = 'santuario'; App.view = 'loja'; painted = ''; render(); },
  'shop-part'(data) { App.shop = data.part; render(); },
  'haven-open'(data) { const item = buildingItem(data.kind); openSheet('construcao', { what: data.kind, see: data.next && item ? { level: item.level + 1, style: item.look.style } : null }); },
  'haven-see'(data) { App.sheet.see = { level: Number(data.level), style: data.style }; drawSheet(); },
  async 'haven-buy'(data) { const result = await act('sanctuary.buy', { kind: data.kind }); if (result) { render(); openSheet('comprado', { id: result.id }); } },
  async 'haven-upgrade'(data) { changed(Number(data.id), await act('sanctuary.upgrade', { id: Number(data.id) }), 'Ficou mais bonito!', 'coin'); },
  async 'haven-style'(data) { changed(Number(data.id), await act('sanctuary.style', { id: Number(data.id), style: data.style }), 'Versão nova!', 'coin'); },
  async 'haven-look'(data) { changed(Number(data.id), await act('sanctuary.look', { id: Number(data.id), level: Number(data.level), style: data.style }), 'Aparência trocada.'); },
  'haven-lands'() { App.shop = 'santuario'; handlers['to-shop']({ part: 'terrenos' }); },
  async 'haven-land'(data) {
    if (!await act('sanctuary.land', { id: data.id })) return;
    App.view = 'santuario';
    if (App.sheet) closeSheet(); else { painted = ''; render(); }
    Som.play('coin');
    toast(`Terreno liberado! Agora, até ${Haven.walkingLimit(App.state.sanctuary)} monstros passeiam.`);
  },
  async 'haven-walk'(data) {
    const walking = Haven.walkers(App.state).map(monster => monster.instanceId);
    if (await act('sanctuary.walk', { ids: walking.includes(data.id) ? walking.filter(id => id !== data.id) : [...walking, data.id] })) drawSheet();
  },
  // Quem está passeando recebe o carinho no próprio Santuário; os outros, aqui mesmo.
  'haven-pet'(data, target) {
    Som.play('pet');
    if (App.sheet && App.view === 'santuario' && Grove.api && Haven.walkers(App.state).some(monster => monster.instanceId === data.id)) { closeSheet(); if (!App.sheet) Grove.api.visitar(data.id); return; }
    if (target && !calm()) { const box = target.getBoundingClientRect(); const heart = Object.assign(document.createElement('span'), { className: 'heart-pop', innerHTML: icon('heart') }); heart.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top + 6}px`; (App.sheet ? $('#sheet') : document.body).append(heart); setTimeout(() => heart.remove(), 900); }
    petMonster(data.id);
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
