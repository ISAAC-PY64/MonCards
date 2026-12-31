'use strict';

// Janelas de prêmios: conquistas, missões, sequência, Protetor e capas. As regras ficam em rules/goals.js e
// rules/game.js; os desenhos das conquistas, em js/desenhos.js.

const badgeHtml = (id, tier) => BadgeArt.html(id, MC2Goals.badgeById(id), tier);
const BADGE_GROUPS = { foco: 'Foco e sequência', aventura: 'Aventura', monstros: 'Monstros', amigos: 'Amigos e coleção' };
const BADGE_JUMPS = { foco: 'Foco', aventura: 'Aventura', monstros: 'Monstros', amigos: 'Amigos' };
const TIER_NAMES = ['Bronze', 'Prata', 'Ouro'];
// As de um nível só são de ouro.
const tierName = (badge, tier) => (badge.levels.length === 1 ? 'Ouro' : TIER_NAMES[tier - 1]);

const BRILHO = '<img class="coin brilho" src="./Assets/UI/brilhos.webp" alt="">';
const SHIELD = symbolPic('protetor', 'item-icon');
const GIFT = symbolPic('presente', 'gift-icon');
const brilhosText = count => `${count} ${count === 1 ? 'Brilho' : 'Brilhos'}`;
const coverParts = cover => { const [monster, variant] = cover.split(':'); return { monster, variant }; };

// Um prêmio em palavras: "20 Brilhos + 50 de ouro".
function prizeText(prize) {
  return [prize.brilhos && brilhosText(prize.brilhos), prize.gold && `${prize.gold} de ouro`, prize.item && `1 ${G.itemById(prize.item).name}`, prize.special && '1 ovo especial', prize.egg && '1 ovo', prize.chest && '1 baú',
    prize.frame && !App.state.frames.includes(prize.frame) && (prize.frame === 'ouro' ? 'moldura de ouro' : 'moldura de prata')].filter(Boolean).map(text => MonCardsI18n.tr(text)).join(' + ');
}
// O mesmo prêmio em figuras.
const prizePics = prize => `<span class="prize-pics" aria-hidden="true">${[prize.special && '<img src="./Assets/Eggs/costantheon.webp" alt="">', prize.egg && '<img src="./Assets/Eggs/basico.webp" alt="">', prize.chest && '<img src="./Assets/Chests/basico.webp" alt="">', prize.item && symbolPic(prize.item), prize.frame && !App.state.frames.includes(prize.frame) && symbolPic(`moldura-${prize.frame}`), prize.brilhos && BRILHO, prize.gold && COIN].filter(Boolean).slice(0, 2).join('')}</span>`;
// O que saiu, com desenhos.
function givenHtml(prize) {
  const chest = prize.chest || {};
  const item = id => `<li>${itemIcon(id)}<span>+1 <b>${esc(G.itemById(id).name)}</b></span></li>`;
  return `<ul class="given">${prize.brilhos ? `<li>${BRILHO}<b>+${prize.brilhos}</b><span>${prize.brilhos === 1 ? 'Brilho' : 'Brilhos'}</span></li>` : ''}${prize.gold ? `<li>${COIN}<b>+${prize.gold}</b><span>de ouro</span></li>` : ''}${prize.item ? item(prize.item) : ''}${prize.special ? '<li><img src="./Assets/Eggs/costantheon.webp" alt=""><span>1 ovo especial, esperando na Loja</span></li>' : ''}${prize.egg ? '<li><img src="./Assets/Eggs/basico.webp" alt=""><span>1 ovo grátis, esperando na Loja</span></li>' : ''}${prize.chest ? `<li><img src="./Assets/Chests/basico.webp" alt=""><span>Baú: +${chest.gold} de ouro</span></li>${(chest.cards || []).map(id => `<li><img src="./Assets/${esc(cardDef(id).image)}" alt=""><span>${esc(cardDef(id).name)}</span></li>`).join('')}${chest.item ? item(chest.item) : ''}${chest.monster ? `<li><img src="${esc(art(chest.monster.id, chest.monster.variant))}" alt=""><span><b>${esc(def(chest.monster.id).name)}</b> entrou na sua coleção</span></li>` : ''}` : ''}${prize.frame ? `<li>${avatarHtml({ ...G.profileOf(App.state), frame: prize.frame })}<span>${prize.frame === 'ouro' ? 'Moldura de ouro no seu perfil' : 'Moldura de prata no seu perfil'}</span></li>` : ''}</ul>`;
}

// ---------- missões ----------

const MISSION_PERIODS = { day: 'Missão do dia', week: 'Missão da semana', month: 'Missão do mês' };
function missionText({ metric, target }) {
  if (metric === 'minutes') return `Focar ${formatDuration(target)}`;
  if (metric === 'days') return `Focar em ${target} dias, pelo menos ${N.focus.streakMinutes} min em cada`;
  if (metric === 'sessions') return `Fazer ${target} focos de ${N.focus.minMinutes} min ou mais`;
  if (metric === 'wins') return target === 1 ? 'Vencer 1 luta na Jornada' : `Vencer ${target} lutas na Jornada`;
  return 'Torcer por um amigo';
}
function missionsHtml() {
  const { missions } = App.state;
  const today = context().today;
  return `<section class="panel missions"><h2>Missões</h2><ul>${MC2Goals.PERIODS.map(period => {
    const current = missions[period];
    if (!current) return '';
    const mission = current.id && MC2Goals.missionById(period, current.id);
    const left = MC2Goals.daysLeft(period, today);
    if (!mission) return `<li class="is-next"><small>${MISSION_PERIODS[period]}</small><p>${period === 'day' ? 'A próxima chega amanhã.' : period === 'week' ? 'A próxima chega na segunda-feira.' : 'A próxima chega no dia 1º.'}</p></li>`;
    const value = mission.metric === 'minutes' ? `${formatDuration(current.value)} / ${formatDuration(mission.target)}` : `${current.value} / ${mission.target}`;
    return `<li class="${current.done ? 'is-done' : ''}">${prizePics(N.missions[period])}<small>${MISSION_PERIODS[period]}${period === 'day' || current.done ? '' : ` · ${left === 1 ? 'último dia' : `${left} dias`}`}</small><p>${missionText(mission)}</p>
      <span class="hud-bar"><i style="width:${100 * current.value / mission.target}%"></i></span><span class="mission-foot"><span>${current.done ? `${icon('check')} Cumprida` : value}</span><b>${prizeText(N.missions[period])}</b></span></li>`;
  }).join('')}</ul></section>`;
}

// ---------- sequência ----------

const streakLeftText = days => (days === 1 ? 'Falta 1 dia' : `Faltam ${days} dias`);
function nextPrizeHtml() {
  const count = G.streakNow(App.state, context());
  const [{ days, prize }] = MC2Goals.nextPrizes(count, 1, !App.state.specialEgg);
  return `<button class="next-prize" type="button" data-go="sequencia">${GIFT}<span><b>${streakLeftText(days - count)}</b> <span>para ganhar ${prizeText(prize)}</span></span></button>`;
}
function streakSheet() {
  const { state } = App;
  const count = G.streakNow(state, context());
  const done = state.streak.lastDate === context().today;
  return `${closeButton}<header class="sheet-head"><h2>Sequência</h2></header><p class="big-gain streak-big">${FLAME}<b>${count}</b><span>${count === 1 ? 'dia' : 'dias'}</span></p>
    ${done ? '' : `<p>Foque ${N.focus.streakMinutes} min num dia para ele contar.</p>`}
    <h3>Próximos prêmios</h3><ol class="streak-prizes">${MC2Goals.nextPrizes(count, 5, !state.specialEgg).map(({ days, prize }) => `<li><b>${days}</b>${prizePics(prize)}<span><b>${prizeText(prize)}</b><small>${streakLeftText(days - count)}</small></span></li>`).join('')}</ol>
    <p class="muted">Se a sequência acabar, dá para ganhar os prêmios de novo. As molduras e o ovo especial saem uma vez só.</p>`;
}

// ---------- avisos (o que aconteceu desde a última vez) ----------

const shownNews = new Set();
let quietUntil = 0; // quem acabou de ir para a loja vê a loja primeiro
const freshNews = () => (App.state?.inbox || []).filter(news => !shownNews.has(news.id));
// Mostra só com a tela livre: nunca durante um foco, uma luta ou enquanto a pessoa escreve.
function showNews() {
  const { state } = App;
  if (!state?.demoDone || state.focus || App.sheet || App.scene || touring() || App.busy || Battle.stage || App.pending.length || document.hidden || Date.now() < quietUntil) return false;
  if (document.activeElement?.matches('input:not([type="range"]), textarea, select')) return false;
  if (G.hasThanks(state) && !shownNews.has('obrigado')) { shownNews.add('obrigado'); openSheet('obrigado'); return true; }
  if (G.hasNewYear(state, context().today) && !shownNews.has('anonovo')) { shownNews.add('anonovo'); openSheet('anonovo'); return true; }
  if (!state.settings.theme && !shownNews.has('tema')) { shownNews.add('tema'); openSheet('tema'); return true; }
  if (state.coverGift.length && !shownNews.has('capas')) { shownNews.add('capas'); openSheet('capas', { covers: state.coverGift }); return true; }
  if (state.cupGift && !shownNews.has('xptorneio')) { shownNews.add('xptorneio'); openSheet('xptorneio', state.cupGift); return true; }
  const news = freshNews();
  if (!news.length) return false;
  const freeze = news.find(item => item.freeze);
  const list = freeze ? [freeze] : news;
  for (const item of list) shownNews.add(item.id);
  openSheet(freeze ? 'protetor' : 'ganhos', freeze || { news: list });
  return true;
}
// Depois de mostrados, somem do progresso; sem conexão, tenta de novo mais tarde.
let clearing = 0;
async function clearNews() {
  const ids = (App.state?.inbox || []).map(news => news.id).filter(id => shownNews.has(id));
  const covers = shownNews.has('capas') && App.state?.coverGift.length > 0;
  const cup = shownNews.has('xptorneio') && Boolean(App.state?.cupGift);
  if (!(ids.length || covers || cup) || App.sheet || App.busy || ended.saved || Battle.stage || !navigator.onLine || Date.now() < clearing) return;
  clearing = Date.now() + 15000;
  try {
    if (covers) receive(await Net.act('covers.seen'));
    if (cup) receive(await Net.act('cup.seen'));
    if (ids.length) receive(await Net.act('inbox.clear', { ids }));
  } catch { /* fica para a próxima */ }
}
setInterval(() => { if (!showNews()) clearNews(); }, 1200);

// O XP das vitórias antigas do torneio, que já entrou na conta.
function cupGiftSheet({ xp, levelUp }) {
  return `<header class="sheet-head"><h2>XP do torneio</h2></header><p class="big-gain"><b>+${xp}</b><span>XP de jogador</span></p>
    <p>Agora cada vitória no torneio dá XP. Você ganhou o das lutas que já tinha vencido.</p>
    ${levelUp ? `<p>Você subiu para o nível ${levelUp.to}.</p>${levelUp.unlocks.length ? `<p>Você desbloqueou:</p><ul class="unlocks">${levelUp.unlocks.map(name => `<li>${UNLOCK_TEXT[name]}</li>`).join('')}</ul>` : ''}` : ''}
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="close">Continuar</button></div>`;
}

function freezeSheet({ freeze, streak, day }) {
  const { freezes, gold } = App.state;
  const yesterday = day === context().today;
  const canBuy = G.unlocked(App.state, 'shop');
  return `<header class="sheet-head"><h2>Sequência salva!</h2></header><div class="freeze-hero">${SHIELD}<b aria-hidden="true">${streak}</b></div>
    <p>${freeze > 1 ? `${freeze} Protetores de Sequência foram usados por você.` : yesterday ? 'Um Protetor de Sequência foi usado por você ontem.' : 'Um Protetor de Sequência foi usado por você.'}</p>
    <p>${freezes ? 'Você ainda tem 1.' : `Você não tem mais nenhum. Quer outro por ${N.freeze.price} de ouro?`}</p>
    <div class="sheet-foot">${canBuy ? '' : `<p class="need">A loja abre no nível ${N.player.unlocks.shop}.</p>`}<button class="btn gold big" type="button" data-act="to-shop" data-part="protetor">Ir para a loja</button><button class="btn alt" type="button" data-act="close">Agora não</button></div>`;
}

function gainsSheet({ news }) {
  const streak = news.filter(item => item.days);
  const missions = news.filter(item => item.mission);
  const badges = news.filter(item => item.badge);
  const special = news.some(item => item.prize?.special) && App.state.specialEgg === 'fechado';
  const egg = special || (news.some(item => item.prize?.egg) && App.state.freeEggs > 0);
  const title = streak.length ? `${streak.at(-1).days} dias seguidos!` : missions.length ? (missions.length === 1 ? 'Missão cumprida!' : 'Missões cumpridas!') : badges.length === 1 ? 'Nova conquista!' : 'Novas conquistas!';
  return `<header class="sheet-head"><h2>${title}</h2></header>
    ${streak.map(item => `<section class="gain-block">${FLAME}<h3>Prêmio da sequência</h3>${givenHtml(item.prize)}</section>`).join('')}
    ${missions.map(item => `<section class="gain-block"><h3>${MISSION_PERIODS[item.period]}</h3><p>${missionText(MC2Goals.missionById(item.period, item.mission))}</p>${givenHtml(item.prize)}</section>`).join('')}
    ${badges.length ? `<ul class="badge-grid is-news${badges.length === 1 ? ' is-one' : ''}">${badges.map(item => badgeTile(item.badge, item.tier)).join('')}</ul>` : ''}
    <div class="sheet-foot">${egg ? `<button class="btn gold big" type="button" data-act="${special ? 'open-special' : 'open-egg'}">Abrir o ovo agora</button><button class="btn alt" type="button" data-act="close">Depois</button>` : `<button class="btn gold big" type="button" data-act="close">${streak.length || missions.length ? 'Guardar prêmio' : 'Continuar'}</button>`}</div>`;
}

// ---------- conquistas ----------

// `progress`: valor atual, só no próprio perfil.
function badgeTile(id, tier, progress = null) {
  const badge = MC2Goals.badgeById(id);
  const next = badge.levels[tier];
  const unit = badge.unit ? ` ${MonCardsI18n.tr(badge.unit)}` : '';
  return `<li class="badge${tier ? '' : ' is-locked'}">${badgeHtml(id, tier)}<b>${esc(badge.name)}</b>${progress === null ? `<small>${esc(badge.text)}</small>` : `<small>${esc(badge.text)}</small>${next && badge.levels.length > 1 ? `<span class="badge-next">${progress > 0 ? `<span class="hud-bar"><i style="width:${Math.min(100, 100 * progress / next)}%"></i></span>` : ''}<small>${Math.min(progress, next)}/${next}${esc(unit)}</small></span>` : ''}`}${tier ? `<i class="tier tier-${badge.levels.length === 1 ? 3 : tier}">${tierName(badge, tier)}</i>` : ''}</li>`;
}
const earned = badges => MC2Goals.BADGES.filter(badge => badges?.[badge.id]);
// Fileira do próprio perfil: as mais altas primeiro.
function badgesStripHtml() {
  const list = earned(App.state.badges).sort((a, b) => App.state.badges[b.id] - App.state.badges[a.id]);
  return `<section class="badge-strip"><h2>Conquistas <small>${list.length}/${MC2Goals.BADGES.length}</small></h2><button type="button" data-go="conquistas" aria-label="Ver todas as conquistas">${list.length ? list.slice(0, 5).map(badge => badgeHtml(badge.id, App.state.badges[badge.id])).join('') : MC2Goals.BADGES.slice(0, 5).map(badge => badgeHtml(badge.id, 0)).join('')}<span>Ver todas</span></button></section>`;
}
// As ganhas primeiro; depois, as que estão mais perto.
function closestFirst(list, state) {
  const near = badge => { const tier = state.badges[badge.id] || 0; const next = badge.levels[tier]; return tier * 10 + (next ? Math.min(1, badge.value(state, C) / next) : 1); };
  return [...list].sort((a, b) => near(b) - near(a));
}
function badgesSheet() {
  const { state } = App;
  return `${closeButton}<header class="sheet-head"><h2>Conquistas</h2><small>${earned(state.badges).length}/${MC2Goals.BADGES.length}</small></header>
    ${jumpsHtml(Object.entries(BADGE_GROUPS).map(([group, name]) => ['grupo-' + group, BADGE_JUMPS[group], badgeHtml(MC2Goals.BADGES.find(badge => badge.group === group).id, 3)]))}
    ${Object.entries(BADGE_GROUPS).map(([group, name]) => `<h3 id="grupo-${group}">${name}</h3><ul class="badge-grid">${closestFirst(MC2Goals.BADGES.filter(badge => badge.group === group), state).map(badge => badgeTile(badge.id, state.badges[badge.id] || 0, badge.value(state, C))).join('')}</ul>`).join('')}`;
}
// No perfil de um amigo aparecem só as que ele já ganhou.
function friendBadgesHtml(person) {
  const list = earned(person.badges).sort((a, b) => person.badges[b.id] - person.badges[a.id]);
  return `<h2>Conquistas <small>${list.length}</small></h2>${list.length ? `<ul class="badge-grid">${list.map(badge => badgeTile(badge.id, person.badges[badge.id])).join('')}</ul>` : '<p class="muted">Ainda não ganhou nenhuma.</p>'}`;
}

// ---------- capas ----------

const coverImage = cover => `./Assets/${esc(cardArt(coverParts(cover)).replace(/^\.\/Assets\//, ''))}`;
const coverName = cover => def(coverParts(cover).monster).name;

// A capa como os amigos vão ver no perfil.
function coverOnMe(cover) {
  const { monster, variant } = coverParts(cover);
  return `<div class="cover-show is-me"><img src="${coverImage(cover)}" alt="">${avatarHtml({ ...myProfile(), monster, variant })}<b translate="no">${esc(social()?.me.displayName || '')}</b></div>`;
}

// Presente surpresa depois da luta: um toque mostra qual capa saiu.
function coverSheet({ cover, open }) {
  if (!open) return `<header class="sheet-head"><h2>Um presente!</h2></header><button class="gift-tap" type="button" data-act="open-gift" aria-label="Abrir o presente">${GIFT}</button>`;
  return `<header class="sheet-head"><h2>A capa de ${esc(coverName(cover))} é sua</h2></header>${coverOnMe(cover)}
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="use-gift" data-cover="${esc(cover)}">Usar agora</button><button class="btn alt" type="button" data-act="close">Agora não</button></div>`;
}

// Capas dadas de uma vez a quem tinha "ganhado" uma que ainda precisava comprar.
function coversGiftSheet({ covers }) {
  const one = covers.length === 1;
  return `<header class="sheet-head"><h2>${one ? `A capa de ${esc(coverName(covers[0]))} é sua` : `Você recebeu ${covers.length} capas novas`}</h2></header>
    ${one ? coverOnMe(covers[0]) : `<div class="covers">${covers.map(cover => `<article class="cover"><span class="cover-art"><img src="${coverImage(cover)}" alt=""></span><b>${esc(coverName(cover))}</b></article>`).join('')}</div>`}
    <div class="sheet-foot">${one ? `<button class="btn gold big" type="button" data-act="use-gift" data-cover="${esc(covers[0])}">Usar agora</button>` : `<button class="btn gold big" type="button" data-act="pick-gift" data-cover="${esc(covers[0])}">Escolher uma</button>`}<button class="btn alt" type="button" data-act="close">Agora não</button></div>`;
}

function coversHtml(open) {
  const { covers, brilhos } = App.state;
  const { monster, variant } = G.profileOf(App.state);
  const used = G.coverOf(monster, variant);
  const rank = cover => (covers.open.includes(cover) ? 0 : covers.owned.includes(cover) ? 1 : 2);
  const list = [...new Set([...covers.owned, ...N.covers.list])].sort((a, b) => rank(a) - rank(b));
  const missing = N.covers.price - brilhos;
  const locked = list.filter(cover => rank(cover) === 2).length;
  return `<h2 class="sr-only" id="capas">Capas do perfil</h2>${App.allCovers && locked ? '<p class="muted">Ganhar um monstro libera a compra da capa dele.</p>' : ''}${missing > 0 && covers.open.length ? `<p class="need">${missing === 1 ? 'Falta 1 Brilho' : `Faltam ${missing} Brilhos`} para comprar uma capa.</p>` : ''}
    <div class="covers">${(App.allCovers ? list : list.filter(cover => rank(cover) < 2)).map(cover => {
    const state = rank(cover);
    const name = esc(coverName(cover));
    const button = state === 0 ? `<button class="btn buy" type="button" data-act="buy-cover" data-cover="${esc(cover)}" ${open && missing <= 0 ? '' : 'disabled'} aria-label="Comprar a capa de ${name} por ${N.covers.price} Brilhos">${BRILHO}${N.covers.price}</button>`
      : state === 1 ? (cover === used ? '<small class="tile-note">Em uso</small>' : `<button class="btn alt" type="button" data-act="use-cover" data-cover="${esc(cover)}">Usar</button>`) : '<small>Bloqueada</small>';
    return `<article class="cover${state === 2 ? ' is-locked' : ''}"><span class="cover-art"><img src="${coverImage(cover)}" alt="">${state === 2 ? icon('lock') : ''}</span><b>${name}</b>${button}</article>`;
  }).join('')}</div>${locked ? `<button class="btn alt covers-more" type="button" data-act="all-covers" aria-expanded="${Boolean(App.allCovers)}">${App.allCovers ? 'Esconder as bloqueadas' : `Ver as bloqueadas (${locked})`}</button>` : ''}`;
}

const goalHandlers = {
  'all-covers'() { App.allCovers = !App.allCovers; render(); },
  'open-gift'() { App.sheet.open = true; drawSheet(); $('#sheet').scrollTop = 0; },
  'to-shop'(data) { quietUntil = Date.now() + 6000; App.view = 'loja'; App.shop = data.part === 'capas' ? 'capas' : 'itens'; App.pending = []; App.people = []; App.person = null; closeSheet(); document.getElementById(data.part)?.scrollIntoView({ block: 'start' }); },
  'open-special'() { $('#sheet').close(); App.sheet = null; handlers['special-egg'](); },
  'open-egg'() { $('#sheet').close(); App.sheet = null; handlers['buy-egg'](); },
  async 'buy-freeze'() { if (await act('shop.freeze')) { Som.play('coin'); render(); toast('Você comprou: Protetor de Sequência.'); } },
  'buy-cover'(data) {
    openSheet('confirmar', {
      question: `Comprar a capa de ${coverName(data.cover)}?`, note: `Ela custa ${N.covers.price} Brilhos e já entra no seu perfil.`, label: 'Comprar', image: coverImage(data.cover),
      async yes() {
        const { cover } = data;
        const bought = await act('cover.buy', { cover });
        if (bought) await act('profile.set', coverParts(cover));
        closeSheet();
        if (bought) toast('Capa nova no seu perfil!');
      }
    });
  },
  'pick-gift'(data) { openSheet('icone', coverParts(data.cover)); },
  async 'use-gift'(data) { if (await act('profile.set', coverParts(data.cover))) { closeSheet(); toast('Capa nova no seu perfil!'); } },
  async 'use-cover'(data) { if (await act('profile.set', coverParts(data.cover))) { render(); toast('Capa trocada.'); } }
};
