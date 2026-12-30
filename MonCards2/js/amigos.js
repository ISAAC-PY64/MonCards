'use strict';

// Aba Amigos do MonCards2: perfil, lista, ranking de foco da semana, torcida e duelos.
// Os amigos são os mesmos do MonCards. No computador do dono, são as pessoas de exemplo de data/pessoas-teste.json.
// A equipe de outra pessoa nunca aparece antes da luta: só o monstro que ela escolheu para o perfil.

const ELEMENT_COLORS = { Fogo: '#ff7a3c', Água: '#4bb4ff', Natureza: '#7fd257', Elétrico: '#ffd23f', Terra: '#d6a06a', Gelo: '#8fe3ff', Normal: '#e9dcc0' };
const social = () => App.social;
const cardArt = profile => MonCardsMonsterCard.cardImageFor(def(profile.monster), 'jovem', profile.variant);
const faceUrl = (monster, variant) => `../MonCards2/art/rostos/${monster}-${variant}.webp`;
// Moldura de prata ou de ouro: prêmio da sequência.
const avatarHtml = (profile, extra = '') => (!profile || !def(profile.monster) ? `<span class="avatar is-empty ${extra}" style="--ring:#8fa6c2"><img src="./Assets/Eggs/basico.webp" alt=""></span>` : `<span class="avatar ${extra}${['prata', 'ouro'].includes(profile.frame) ? ` frame-${profile.frame}` : ''}" style="--ring:${ELEMENT_COLORS[def(profile.monster).element]}"><img src="${esc(faceUrl(profile.monster, profile.variant))}" alt="" loading="lazy"></span>`);
const daysText = count => `${count} ${count === 1 ? 'dia' : 'dias'}`;

const myProfile = () => ({ ...G.profileOf(App.state), frame: App.state.frames.at(-1) || null });
function meAsPerson() {
  const state = App.state;
  const today = context().today;
  const profile = myProfile();
  return {
    username: 'você', me: true, started: true, streakDays: state.streak, badges: state.badges, streak: G.streakNow(state, context()), level: G.playerLevel(state.xp), totalMinutes: state.totalMinutes,
    weekMinutes: G.minutesThisWeek(state, today), todayMinutes: G.minutesToday(state, today),
    profile: { ...profile, level: Math.max(0, ...state.monsters.filter(monster => monster.id === profile.monster).map(monster => monster.level)) || null },
    stop: Math.max(0, ...Object.entries(state.stops).filter(([, item]) => item.done).map(([id]) => Number(id))),
    platinums: Object.values(state.stops).filter(item => item.platinum).length
  };
}
const personOf = name => (name === 'você' ? meAsPerson() : [App.person, ...social().friends, ...social().incoming, ...social().sent].find(person => person?.username === name));
const nameHtml = person => (person.me ? 'Você' : `<b class="name" translate="no">${esc(person.displayName)}</b>`);
// Sequência em dupla: { status: 'active' | 'asked' | 'invited', since } ou null. Vem na lista de amigos.
const duoOf = person => social().friends.find(friend => friend.username === person.username)?.duo || null;
const duoWith = person => { const since = duoOf(person)?.since; return since ? G.duoStreak(App.state.streak, person.streakDays, context().yesterday, since) : 0; };
const duosFull = () => social().friends.filter(person => person.duo?.since).length >= N.duo.max;
// Duplas que já garantiram o dia de hoje, da maior para a menor.
const duosToday = () => { const today = context().today; return (App.state.streak.lastDate !== today ? [] : social().friends.filter(person => person.started && person.streakDays.lastDate === today)).map(person => ({ person, count: duoWith(person) })).filter(duo => duo.count).sort((a, b) => b.count - a.count); };

// Atualiza a lista sem bloquear a tela; se falhar, fica a última que chegou.
async function refreshSocial() {
  if (App.busy) return;
  lastSocial = Date.now();
  try { receive({ social: (await Net.act('social')).social }); } catch { return; }
  paintTabs();
  if (App.view === 'amigos' && !App.person && !App.sheet && !App.state.focus && document.activeElement?.id !== 'friendName') { const y = scrollY; render(); scrollTo(0, y); }
}

async function openPerson(username, { keep = false } = {}) {
  const answer = await ask(() => Net.act('person', { username }));
  if (!answer) return;
  if (!keep) App.people.push(username);
  App.view = 'amigos';
  App.person = answer.person;
  if (App.sheet) closeSheet(); else render();
}

// ---------- lista ----------

function friendsHtml() {
  if (App.person?.me) return myPageHtml();
  if (App.person) return personHtml(App.person);
  const { friends, incoming } = social();
  const duoInvites = friends.filter(person => person.duo?.status === 'invited');
  const list = [...friends].sort((a, b) => b.started - a.started || (b.todayMinutes > 0) - (a.todayMinutes > 0) || (b.streak || 0) - (a.streak || 0));
  // O próprio perfil fica na linha do primeiro título da aba.
  const face = `<button class="my-face" type="button" data-act="my-page" aria-label="Seu perfil">${faceWithStreak(meAsPerson())}</button>`;
  const invites = incoming.length + duoInvites.length > 0;
  return `<section class="friends friends-home"><h1 class="sr-only">Amigos</h1>
    <div class="friends-main">${invites ? `<div class="friends-title"><h2>Convites</h2>${face}</div>${incoming.map(person => `<article class="friend-row is-invite"><button type="button" class="friend-open" data-person="${esc(person.username)}">${avatarHtml(person.profile)}<span>${nameHtml(person)}</span></button>
      <div class="friend-answer"><button class="friend-decline" type="button" data-act="answer" data-id="${esc(person.userId)}">Recusar</button><button class="btn gold" type="button" data-act="answer" data-id="${esc(person.userId)}" data-accept="1">Aceitar</button></div></article>`).join('')}${duoInvites.map(person => `<article class="friend-row is-invite"><button type="button" class="friend-open" data-person="${esc(person.username)}">${avatarHtml(person.profile)}<span>${nameHtml(person)}<small>Sequência em dupla</small></span></button>
      <div class="friend-answer"><button class="friend-decline" type="button" data-act="duo-decline" data-name="${esc(person.username)}">Recusar</button><button class="btn gold" type="button" data-act="duo-start" data-name="${esc(person.username)}" ${duosFull() ? 'disabled' : ''}>Aceitar</button></div>${duosFull() ? `<p class="friend-full">Você já tem ${N.duo.max} sequências em dupla.</p>` : ''}</article>`).join('')}` : ''}
    <div class="friends-title"><h2><span>Seus amigos</span>${list.length ? ` <small>${list.length}</small>` : ''}</h2>${list.length ? `<button class="btn alt" type="button" data-go="convidar">${icon('plus')} Convidar</button>` : ''}${invites ? '' : face}</div>
    ${list.length ? `<div class="friend-list">${list.map(friendRow).join('')}</div>` : inviteFormHtml(incoming.length ? 'alt' : 'gold')}
    ${Net.mode === 'local' ? '<p class="friends-note">Versão de teste: estas pessoas são exemplos.</p>' : ''}</div>
    <div class="friends-podium">${podiumHtml(podiumPeople())}${badgesStripHtml()}</div></section>`;
}
// O que é secundário fica numa linha só e abre numa janela.
const moreRow = (kind, picture, label, count = '') => `<button class="more-row" type="button" data-go="${kind}">${picture}<b>${label}</b>${count === '' ? '' : `<small>${count}</small>`}${icon('next')}</button>`;
// Convidar é raro: fica atrás de um botão e só aparece aberto para quem ainda não tem amigos.
const inviteFormHtml = kind => `<div class="invite-link"><div><b>Convidar com um link</b></div><button class="btn ${kind}" type="button" data-act="share-link">${icon('send')} Enviar</button></div>
    <form id="addFriend" class="add-friend" autocomplete="off"><label for="friendName">Adicionar pelo nome de usuário</label><div><input id="friendName" name="username" maxlength="21" placeholder="ex.: tom_medicina" autocapitalize="none" spellcheck="false" aria-describedby="friendError" required><button class="btn alt">Convidar</button></div><p class="field-error" id="friendError" role="alert"></p>
      ${social().sent.length ? `<small>Convites enviados: <span translate="no">${social().sent.map(person => esc(person.displayName)).join(', ')}</span></small>` : ''}</form>`;
const addFriendSheet = () => `${closeButton}<header class="sheet-head"><h2>Convidar</h2></header>${inviteFormHtml('gold')}`;

// O próprio perfil: abre pelo ícone do canto da aba.
function myPageHtml() {
  const me = meAsPerson();
  return `<section class="friends"><button class="friends-back" type="button" data-act="person-back">${icon('back')} Voltar</button>
    ${heroHtml(me)}<div class="person-actions"><button class="btn alt" type="button" data-act="edit-profile">Trocar capa</button></div>
    <div class="friends-more">${moreRow('conquistas', icon('trophy'), 'Conquistas', `${earned(me.badges).length}/${MC2Goals.BADGES.length}`)}</div></section>`;
}

// Foto com a própria sequência embaixo. Sem sequência, só a foto.
const faceWithStreak = (person, extra = '') => `<span class="face">${avatarHtml(person.profile, extra)}${person.streak ? `<small role="img" aria-label="Sequência de ${daysText(person.streak)}">${FLAME}${person.streak}</small>` : ''}</span>`;
function friendRow(person) {
  if (!person.started) return `<article class="friend-row"><button type="button" class="friend-open" data-person="${esc(person.username)}">${avatarHtml()}<span>${nameHtml(person)}<small>Ainda não começou a jogar</small></span></button></article>`;
  const cheer = social().received.find(item => item.username === person.username);
  // O número da direita é a sequência dos dois juntos; a da pessoa fica embaixo da foto dela (pedido do dono).
  const count = duoWith(person);
  const waiting = social().unread[person.username];
  return `<article class="friend-row has-chat"><button type="button" class="friend-open" data-person="${esc(person.username)}">${faceWithStreak(person, person.online ? 'is-online' : '')}
      <span>${nameHtml(person)}<span class="online-label sr-only" ${person.online ? '' : 'hidden'}>Online</span>${cheer ? `<small class="friend-cheer">${icon('heart')}<span>${esc(N.cheers.find(item => item.id === cheer.cheer).text)}</span></small>` : ''}</span>
      ${count ? `<span class="friend-streak" role="img" aria-label="${esc(count === 1 ? 'Sequência em dupla: 1 dia' : `Sequência em dupla: ${count} dias`)}">${DUO_FLAME}<b>${count}</b></span>` : ''}</button><button class="friend-chat" type="button" data-act="open-chat" data-name="${esc(person.username)}" aria-label="Conversar com ${esc(person.displayName)}${waiting ? `, ${waiting} sem ler` : ''}">${icon('chat')}${countBadge(waiting)}</button></article>`;
}

// Pódio do foco da semana: os três primeiros em destaque e os outros em lista.
const podiumPeople = () => [meAsPerson(), ...social().friends.filter(person => person.started)];
function podiumHtml(people) {
  // Só entra quem já focou na semana: ninguém ganha coroa com 0 minuto.
  const order = people.filter(person => person.weekMinutes > 0).sort((a, b) => b.weekMinutes - a.weekMinutes);
  if (people.length < 3 || !order.length) return '';
  const top = order.length < 3 ? 0 : 3;
  const place = (person, index) => `<li class="place-${index + 1} ${person.me ? 'is-me' : ''}"><button type="button" ${person.me ? 'data-act="my-page"' : `data-person="${esc(person.username)}"`} aria-label="${index + 1}º lugar: ${esc(person.displayName || 'você')}, ${formatDuration(person.weekMinutes)}">${index ? '' : `<i class="podium-crown">${icon('crown')}</i>`}${avatarHtml(person.profile)}<b class="name">${nameHtml(person)}</b><span class="podium-step"><strong>${index + 1}</strong><small>${formatDuration(person.weekMinutes)}</small></span></button></li>`;
  return `<section class="podium-panel"><h2>Foco da semana</h2>${top ? `<ol class="podium">${[1, 0, 2].map(index => place(order[index], index)).join('')}</ol>` : ''}
    ${order.length > top ? `<ol class="podium-rest" start="${top + 1}">${order.slice(top, 10).map((person, index) => `<li class="${person.me ? 'is-me' : ''}"><i>${index + top + 1}</i>${avatarHtml(person.profile)}<b class="name">${nameHtml(person)}</b><span>${formatDuration(person.weekMinutes)}</span></li>`).join('')}</ol>` : ''}</section>`;
}

// ---------- perfil ----------

function heroHtml(person) {
  const monster = def(person.profile.monster);
  return `<header class="hero" style="--ring:${ELEMENT_COLORS[monster.element]}"><div class="hero-pic"><img class="hero-art" src="./Assets/${esc(cardArt(person.profile).replace(/^\.\/Assets\//, ''))}" alt="${esc(monster.name)}"></div>
    <span class="hero-monster">${elementIcon(monster.element)} ${esc(monster.name)} ${person.profile.level ? `<small>Nível ${person.profile.level}</small>` : ''}</span>
    <div class="hero-id"><div><h1>${nameHtml(person)}</h1><p>${FLAME}<b>${person.streak}</b> ${person.streak === 1 ? 'dia seguido' : 'dias seguidos'}</p></div></div></header>`;
}

function personHtml(person) {
  const state = social();
  const friend = person.relation === 'friend';
  const invited = person.relation === 'incoming';
  const score = state.duels[person.username] || { wins: 0, losses: 0 };
  const cheered = state.cheered.includes(person.username);
  const invite = invited ? `<button class="btn gold" type="button" data-act="answer" data-id="${esc(person.userId)}" data-accept="1">Aceitar convite</button>`
    : person.relation === 'sent' ? '<p class="muted">Convite enviado.</p>'
    : `<button class="btn gold" type="button" data-act="invite" data-name="${esc(person.username)}">${icon('plus')} Convidar</button>`;
  const back = `<button class="friends-back" type="button" data-act="person-back">${icon('back')} Voltar</button>`;
  const remove = friend ? `<button class="friends-remove" type="button" data-act="ask-remove" data-name="${esc(person.username)}">Desfazer amizade</button>` : '';
  if (!person.started) return `<section class="friends">${back}<div class="person-new">${avatarHtml(null, 'is-big')}<h1>${nameHtml(person)}</h1><p>Ainda não começou a jogar. Quando começar, o monstro e a sequência aparecem aqui.</p>${friend ? '' : invite}</div>${remove}</section>`;
  const actions = friend
    ? `<button class="btn gold" type="button" data-act="open-duel" data-name="${esc(person.username)}">${icon('swords')} Duelar</button><button class="btn alt" type="button" data-act="open-chat" data-name="${esc(person.username)}">${icon('chat')} Conversar${countBadge(social().unread[person.username])}</button><button class="btn alt" type="button" data-act="open-cheer" data-name="${esc(person.username)}" ${cheered ? 'disabled' : ''}>${icon('heart')} ${cheered ? 'Já torceu hoje' : 'Torcer'}</button>`
    : invite;
  return `<section class="friends">${back}
    ${heroHtml(person)}<div class="person-actions">${actions}</div>
    ${personStatsHtml(person)}
    ${friend ? `${duoHtml(person)}${friendBadgesHtml(person)}
    ${score.wins + score.losses ? `<h2>Duelos entre vocês</h2><div class="versus">${avatarHtml(myProfile())}<b>${score.wins}</b><span>×</span><b>${score.losses}</b>${avatarHtml(person.profile)}</div>` : ''}
    <h2>Amigos <small>${person.friendCount}</small></h2>${personFriendsHtml(person)}` : ''}
    ${remove}</section>`;
}

function personStatsHtml(person) {
  const part = C.region.parts.find(item => item.id === G.stopById(C.region, person.stop).part);
  return `<dl class="person-stats">${person.relation === 'friend' ? `<div><dt>Esta semana</dt><dd>${formatDuration(person.weekMinutes)}</dd></div><div><dt>Foco total</dt><dd>${Math.floor(person.totalMinutes / 60)} h</dd></div>` : ''}<div><dt>Nível</dt><dd>${person.level}</dd></div><div><dt>Na Jornada</dt><dd>${esc(part.name)}</dd></div></dl>`;
}
const personFriendsHtml = person => `<ul class="friend-grid">${person.friends.map(other => `<li><button type="button" ${other.me ? 'disabled' : `data-person="${esc(other.username)}"`}>${avatarHtml(other.profile)}${other.me ? '<b class="name">Você</b>' : nameHtml(other)}${other.streak ? `<small>${FLAME}${other.streak}</small>` : ''}</button></li>`).join('')}</ul>`;

// Sequência em dupla: precisa ser ativada pelos dois. Cresce nos dias em que ambos focam o mínimo da sequência; se um
// falha, ela acaba e a vaga volta (até N.duo.max ao mesmo tempo).
function duoStartHtml(person, status) {
  const name = esc(person.username);
  const full = duosFull();
  const text = status === 'invited' ? `${nameHtml(person)} quer fazer uma sequência com você.` : status === 'asked' ? 'Convite enviado.' : `Conta os dias em que vocês dois focam ${N.focus.streakMinutes} minutos.`;
  const limit = status === 'asked' ? '' : full ? `<p class="muted">Você já tem ${N.duo.max} sequências em dupla. Quando uma acabar, você pode escolher outro amigo.</p>` : '';
  const cancel = status ? `<button class="friend-decline" type="button" data-act="duo-decline" data-name="${name}">${status === 'invited' ? 'Recusar' : 'Cancelar convite'}</button>` : '';
  const start = status === 'asked' ? '' : `<button class="btn alt" type="button" data-act="duo-start" data-name="${name}" ${full ? 'disabled' : ''}>${status ? 'Aceitar' : 'Ativar'}</button>`;
  return `<h2>Sequência em dupla</h2><div class="duo is-start"><p>${text}</p>${limit}<div class="duo-answer">${cancel}${start}</div></div>`;
}
function duoHtml(person) {
  const duo = duoOf(person);
  if (!duo?.since) return duoStartHtml(person, duo?.status);
  const goal = N.focus.streakMinutes;
  const count = duoWith(person);
  const missing = goal - G.minutesToday(App.state, context().today);
  const theyDid = person.todayMinutes >= goal;
  const name = nameHtml(person);
  const text = missing <= 0 && theyDid ? ''
    : missing <= 0 ? `Você já fez a sua parte. Falta ${name} chegar a ${goal} minutos hoje.`
    : theyDid ? `${name} já fez a parte de hoje. ${missing === 1 ? 'Falta 1 minuto seu' : `Faltam ${missing} minutos seus`}.`
    : `Foquem ${goal} minutos cada um no mesmo dia para a sequência crescer.`;
  const side = (profile, done) => `<span class="duo-side ${done ? 'is-done' : ''}">${avatarHtml(profile, 'is-big')}${done ? `<i>${icon('check')}</i>` : ''}</span>`;
  return `<h2>Sequência em dupla</h2><div class="duo ${count ? '' : 'is-off'}"><div class="duo-pair">${side(myProfile(), missing <= 0)}<div class="duo-count">${DUO_FLAME}<b>${count}</b><small>${count === 1 ? 'dia' : 'dias'}</small></div>${side(person.profile, theyDid)}</div>${text ? `<p>${text}</p>` : ''}</div>`;
}

// ---------- janelas ----------

function profileSheet({ monster, variant }) {
  const now = G.coverOf(monster, variant);
  return `${closeButton}<header class="sheet-head"><h2>Sua capa</h2></header>
    <div class="pick-preview"><img src="${coverImage(now)}" alt="">${avatarHtml({ ...myProfile(), monster, variant }, 'is-big')}</div>
    <div class="pick-row">${App.state.covers.owned.map(cover => `<button type="button" data-act="pick-cover" data-cover="${esc(cover)}" aria-pressed="${cover === now}">${avatarHtml(coverParts(cover))}<small>${esc(coverName(cover))}</small></button>`).join('')}</div>
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="save-profile">Usar esta</button><button class="btn alt" type="button" data-act="to-shop" data-part="capas">Mais capas na loja</button></div>`;
}

// ---------- link de convite ----------

// O link abre o cadastro (MonCards/index.html?amigo=nome). O convite fica guardado neste navegador até a pessoa
// responder, com a mesma chave e o mesmo prazo da tela de login (MonCards/js/amigos.js).
const INVITE_KEY = 'moncards-invite';
const INVITE_DAYS = 7;
const validName = name => /^[a-z0-9_]{3,20}$/.test(name);
const myLink = () => `${new URL('./index.html', document.baseURI).href}?amigo=${encodeURIComponent(social().me.username)}`;
async function shareLink() {
  const url = myLink();
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title: 'MonCards', text: MonCardsI18n.tr('Vem focar comigo no MonCards! Me adicione como amigo:'), url }); return; } catch (error) { if (error?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Link copiado! Agora é só colar na conversa.'); } catch { prompt(MonCardsI18n.tr('Copie o seu link de convite:'), url); }
}
function saveInvite(value) {
  const username = String(value || '').trim().replace(/^@/, '').toLowerCase();
  if (validName(username)) try { localStorage.setItem(INVITE_KEY, JSON.stringify({ username, at: Date.now() })); } catch { /* armazenamento bloqueado */ }
}
function clearInvite() { try { localStorage.removeItem(INVITE_KEY); } catch { /* armazenamento bloqueado */ } }
function invitedBy() {
  try { const saved = JSON.parse(localStorage.getItem(INVITE_KEY)); return saved && validName(saved.username) && Date.now() - saved.at < INVITE_DAYS * 86400000 ? saved.username : null; } catch { return null; }
}
// Quem abriu um convite responde assim que a tela estiver livre, depois da demonstração.
function openInvite() {
  const name = invitedBy();
  if (!name || !App.state?.demoDone || App.state.focus || App.sheet || App.busy || App.pending.length || Battle.stage || !social()) return;
  if (name === social().me.username) { clearInvite(); toast('Este é o seu próprio link de convite. Mande para um amigo!'); return; }
  if ([...social().friends, ...social().sent].some(person => person.username === name)) return clearInvite();
  openSheet('convite', { name });
}
setInterval(openInvite, 1500);
const inviteSheet = ({ name }) => `<header class="sheet-head"><h2>Convite de amizade</h2></header>${TWO_FACES}<p><b translate="no">@${esc(name)}</b> <span>quer ser seu amigo no MonCards.</span></p>
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="invite-yes">Adicionar amigo</button><button class="btn alt" type="button" data-act="invite-no">Agora não</button></div>`;

const cheerSheet = ({ name }) => `${closeButton}<header class="sheet-head"><h2>Torcer</h2></header>${avatarHtml(personOf(name).profile, 'is-big')}<p>${nameHtml(personOf(name))}</p>
    <div class="cheer-picks">${N.cheers.map(item => `<button class="btn alt" type="button" data-act="cheer" data-name="${esc(name)}" data-cheer="${item.id}">${esc(item.text)}</button>`).join('')}</div>`;

// Os dois monstros de perfil, um de cada lado, olhando um para o outro.
function faceOffHtml(person) {
  const side = (profile, looks, name) => `<figure><img class="${def(profile.monster).facing === looks ? '' : 'is-mirrored'}" src="${esc(art(profile.monster, profile.variant))}" alt=""><figcaption>${name}</figcaption></figure>`;
  return `<div class="face-off">${side(myProfile(), 'right', 'Você')}${side(person.profile, 'left', nameHtml(person))}</div>`;
}
function duelSheet({ name }) {
  const person = personOf(name);
  return `${closeButton}<header class="sheet-head"><h2>Duelo</h2></header>${faceOffHtml(person)}
    <p>Grátis e sem prêmio. Todos lutam com a vida cheia.</p>
    <h3>Sua equipe</h3>${teamOrderHtml({ duel: true })}<div class="sheet-foot"><button class="btn gold big" type="button" data-act="duel" data-name="${esc(name)}">Lutar</button></div>`;
}

// Conversa. Links ficam como texto simples, sem virar atalho.
const chatDay = at => new Date(at).toLocaleDateString(MonCardsI18n.locale, { day: 'numeric', month: 'long' });
function chatListHtml({ name, messages }) {
  if (!messages) return '<p class="chat-empty" role="status">Carregando…</p>';
  if (!messages.length) return `<p class="chat-empty">Mande a primeira mensagem para ${nameHtml(personOf(name))}.</p>`;
  let day = '';
  return messages.map(item => {
    const date = chatDay(item.at);
    const head = date === day ? '' : `<p class="chat-day">${date === chatDay(nowMs()) ? 'Hoje' : date}</p>`;
    day = date;
    return `${head}<div class="chat-line ${item.mine ? 'is-mine' : ''}"><p translate="no">${esc(item.text)}</p><small>${new Date(item.at).toLocaleTimeString(MonCardsI18n.locale, { hour: '2-digit', minute: '2-digit' })}</small></div>`;
  }).join('');
}
function chatSheet(sheet) {
  const person = personOf(sheet.name);
  return `${closeButton}<header class="chat-head">${avatarHtml(person?.profile)}<h2>${person ? nameHtml(person) : 'Conversa'}</h2></header>
    <div class="chat-list" id="chatList" role="log" aria-label="Mensagens" tabindex="0">${chatListHtml(sheet)}</div>
    <form id="chatForm" class="chat-form" autocomplete="off"><label class="sr-only" for="chatText">Mensagem</label><input id="chatText" name="text" maxlength="${N.chat.maxLength}" placeholder="Mensagem" enterkeyhint="send" required><button class="btn gold" aria-label="Enviar">${icon('send')}</button></form>
    <button class="friends-remove chat-report" type="button" data-act="ask-report" data-name="${esc(sheet.name)}">Denunciar conversa</button>`;
}
const reportSheet = ({ name }) => `<header class="sheet-head"><h2>Denunciar conversa?</h2></header><p>Uma cópia das últimas mensagens entre você e ${nameHtml(personOf(name))} vai para o responsável pelo MonCards. A outra pessoa não é avisada.</p><p class="muted">Para não receber mais mensagens, desfaça a amizade no perfil.</p>
    <div class="row"><button class="btn" type="button" data-act="open-chat" data-name="${esc(name)}">Cancelar</button><button class="btn alt" type="button" data-act="report" data-name="${esc(name)}">Denunciar</button></div>`;

// Só a lista é refeita, para não apagar o que está sendo escrito. Resposta atrasada não apaga mensagem nova.
function paintChat(chat) {
  const sheet = App.sheet;
  if (sheet?.kind !== 'conversa' || sheet.name !== chat?.username) return;
  const last = list => list?.at(-1)?.id || 0;
  if (sheet.messages && last(chat.messages) <= last(sheet.messages)) return;
  const box = $('#chatList');
  const atEnd = !sheet.messages || box.scrollHeight - box.scrollTop - box.clientHeight < 80 || chat.messages.at(-1)?.mine;
  sheet.messages = chat.messages;
  box.innerHTML = chatListHtml(sheet);
  if (atEnd) box.scrollTop = box.scrollHeight;
}
async function refreshChat() {
  const { name } = App.sheet;
  try {
    const { chat } = await Net.act('chat.open', { username: name });
    delete social().unread[name];
    paintChat(chat);
  } catch (error) {
    if (App.sheet?.kind !== 'conversa' || App.sheet.name !== name) return;
    if (!App.sheet.messages) { closeSheet(); toast(error.code ? error.message : 'Não foi possível abrir a conversa. Tente de novo.'); }
  }
}
async function sendChat(form) {
  const input = form.elements.text;
  const text = input.value;
  const name = App.sheet?.name;
  if (!name || !text.trim()) return;
  const answer = await ask(() => Net.act('chat.send', { username: name, text }));
  if (!answer) return;
  if (input.value === text) input.value = '';
  paintChat(answer.chat);
  input.focus();
}
// Conversa aberta: a cada 5 segundos. Fora dela: o número de mensagens sem ler, a cada minuto.
let lastSocial = 0;
setInterval(() => {
  if (!App.state || !App.social || document.hidden || App.busy) return;
  if (App.sheet?.kind === 'conversa') { if (App.sheet.messages) refreshChat(); return; }
  if (Date.now() - lastSocial < 60000 || App.state.focus || !App.state.demoDone || Battle.stage) return;
  refreshSocial();
}, 5000);

const unfriendSheet = ({ name }) => `<header class="sheet-head"><h2>Desfazer amizade?</h2></header><p>${nameHtml(personOf(name))} sai da sua lista, e você sai da lista dessa pessoa. </p>
    <div class="row"><button class="btn" type="button" data-act="close">Cancelar</button><button class="btn alt" type="button" data-act="remove-friend" data-name="${esc(name)}">Desfazer</button></div>`;

// ---------- ações ----------

// Convites e amizades são os mesmos do MonCards. Depois de cada mudança, a lista é buscada de novo.
async function friendAction(action, payload, message, onError = null) {
  const answer = await ask(async () => {
    const result = await Net.friend(action, payload);
    // O pedido já foi feito: se só a lista falhar, ela é buscada de novo depois.
    return { ...await Net.act('social').catch(() => { App.stale = true; return {}; }), result };
  }, onError);
  if (!answer) return false;
  toast(typeof message === 'function' ? message(answer.result) : message);
  return true;
}
async function addFriend(username) {
  const field = $('#friendError');
  if (field) field.textContent = '';
  if (!await friendAction('request', { username }, result => (result.status === 'accepted' ? 'Agora vocês são amigos!' : 'Convite enviado.'), field && (message => { field.textContent = message; $('#friendName').focus(); }))) return;
  if (App.sheet?.kind === 'convidar') closeSheet();
  if (App.person) return openPerson(App.person.username, { keep: true });
  render();
}

const friendHandlers = {
  async 'person-back'() {
    App.people.pop();
    const last = App.people.at(-1);
    App.person = null;
    if (last) await openPerson(last, { keep: true });
    if (!App.person) { App.people = []; render(); }
  },
  'my-page'() { App.people = ['você']; App.person = { username: 'você', me: true }; if (App.sheet) closeSheet(); else render(); },
  'edit-profile'() { const { monster, variant } = G.profileOf(App.state); openSheet('icone', { monster, variant }); },
  'pick-cover'(data) { Object.assign(App.sheet, coverParts(data.cover)); drawSheet(); },
  'share-link': () => shareLink(),
  async 'invite-yes'() { const { name } = App.sheet; clearInvite(); App.view = 'amigos'; App.people = []; App.person = null; closeSheet(); await addFriend(name); },
  'invite-no'() { clearInvite(); closeSheet(); },
  async 'save-profile'() { if (await act('profile.set', { monster: App.sheet.monster, variant: App.sheet.variant })) closeSheet(); },
  invite: data => addFriend(data.name),
  async 'duo-start'(data) {
    if (!await act('duo.start', { username: data.name })) return;
    toast(duoOf({ username: data.name })?.since ? 'Sequência em dupla ativada!' : 'Convite enviado.');
    render();
  },
  async 'duo-decline'(data) { if (await act('duo.decline', { username: data.name })) render(); },
  async answer(data) {
    if (!await friendAction(data.accept ? 'accept' : 'decline', { userId: data.id }, data.accept ? 'Agora vocês são amigos!' : 'Convite recusado.')) return;
    if (App.person) return openPerson(App.person.username, { keep: true });
    render();
  },
  'open-cheer'(data) { openSheet('torcer', { name: data.name }); },
  async cheer(data) { if (await act('friend.cheer', { username: data.name, cheer: data.cheer })) { social().cheered.push(data.name); closeSheet(); toast('Torcida enviada!'); } },
  'open-chat'(data) { openSheet('conversa', { name: data.name }); refreshChat(); },
  'ask-report'(data) { openSheet('denunciar', { name: data.name }); },
  async report(data) { if (await act('chat.report', { username: data.name })) { closeSheet(); toast('Denúncia enviada. Obrigado por avisar.'); } },
  'open-duel'(data) { openSheet('duelo', { name: data.name }); },
  'ask-remove'(data) { openSheet('desfazer', { name: data.name }); },
  async 'remove-friend'(data) { if (await friendAction('remove', { userId: personOf(data.name).userId }, 'Amizade desfeita.')) { App.people = []; App.person = null; closeSheet(); } },
  async duel(data) {
    const result = await act('friend.duel', { username: data.name, live: true });
    if (!result) return;
    social().duels[data.name] = result.score;
    $('#sheet').close();
    App.sheet = null;
    openLive({
      ...result.duel, commands: [], auto: [true, true], title: `Duelo · ${personOf(data.name).displayName}`,
      resultHtml: `<div class="versus">${avatarHtml(myProfile())}<b>${result.score.wins}</b><span>×</span><b>${result.score.losses}</b>${avatarHtml(personOf(data.name).profile)}</div>`,
      actionsHtml: `<button class="btn gold" type="button" data-act="rematch" data-name="${esc(data.name)}">Revanche</button><button class="btn alt" type="button" data-act="leave">Voltar</button>`
    });
  },
  rematch(data) { App.pending.push(['duelo', { name: data.name }]); leaveBattle(); }
};
