'use strict';

// Aba Amigos: convites, lista de amigos e atalhos para batalhar. Quem muda as amizades é o servidor
// (ações friend.*); a lista vem de Backend.friends() (função my_friends do banco).

const Friends = { list: null, error: false, loadedAt: 0, seen: null, request: 0 };

const friendsBy = (status, incoming) => (Friends.list || []).filter(item => item.status === status && (incoming === undefined || item.incoming === incoming));
const friendRequests = () => friendsBy('pending', true);

async function loadFriends({ announce = false } = {}) {
  const request = ++Friends.request;
  const user = myId();
  let list;
  try {
    list = await Backend.friends();
  } catch (error) {
    if (request !== Friends.request) return;
    console.warn('MonCards: amigos', error);
    Friends.error = true;
    if (App.view === 'amigos' && !Friends.list) render();
    return;
  }
  if (request !== Friends.request || myId() !== user) return;
  const before = JSON.stringify(Friends.list);
  const news = announce && Friends.seen ? list.filter(item => item.status === 'pending' && item.incoming && !Friends.seen.has(item.user_id)) : [];
  Object.assign(Friends, { list, error: false, loadedAt: Date.now(), seen: new Set(list.filter(item => item.incoming).map(item => item.user_id)) });
  if (JSON.stringify(list) !== before && App.session && !(typeof Battle !== 'undefined' && Battle.replay)) render();
  if (news.length && !studyFocusActive()) toast(`${news[0].display_name} quer ser seu amigo. Veja a aba Amigos.`);
}

function resetFriends() {
  Object.assign(Friends, { list: null, error: false, loadedAt: 0, seen: null, request: Friends.request + 1 });
}

function friendsOpened() {
  loadFriends();
}

// ---------- convidar pelo ranking e pelo resultado da batalha ----------

// Procura pelo id ou pelo nome de usuário. Sem a lista carregada, não dá para saber: nada de botão.
const friendLink = ({ userId, username }) => (Friends.list || []).find(item => item.user_id === userId || item.username === username);

function canInvite(player) {
  return Boolean(Friends.list && (player.userId || player.username) && player.userId !== myId() && player.username !== App.profile.username && !friendLink(player));
}

const inviteData = ({ userId, username }) => `data-friend-add="${esc(username || '')}" data-friend-id="${esc(userId || '')}"`;

// Botão pequeno das linhas do ranking.
function friendRowButton(player, name) {
  if (canInvite(player)) return `<button class="btn alt friend-add" type="button" ${inviteData(player)} aria-label="${esc(MonCardsI18n.tr(`Adicionar ${name} como amigo`))}" translate="no">+👤</button>`;
  return friendLink(player)?.status === 'pending' ? '<span class="friend-pending" role="img" title="Convite pendente" aria-label="Convite pendente">⏳</span>' : '';
}

// ---------- link de convite (?amigo=nome) ----------

// Fica guardado neste navegador até a pessoa responder, porque ela pode precisar criar a conta antes.
const FRIEND_LINK_KEY = 'moncards-invite';
const FRIEND_LINK_DAYS = 7;

function saveFriendLink(username) {
  const name = String(username || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(name)) return;
  try { localStorage.setItem(FRIEND_LINK_KEY, JSON.stringify({ username: name, at: Date.now() })); } catch { /* armazenamento bloqueado */ }
}

function clearFriendLink() {
  try { localStorage.removeItem(FRIEND_LINK_KEY); } catch { /* armazenamento bloqueado */ }
}

function friendLinkName() {
  try {
    const saved = JSON.parse(localStorage.getItem(FRIEND_LINK_KEY));
    return saved && /^[a-z0-9_]{3,20}$/.test(saved.username) && Date.now() - saved.at < FRIEND_LINK_DAYS * 86400000 ? saved.username : null;
  } catch { return null; }
}

// Ao entrar na conta com um convite guardado, abre a aba Amigos.
function openFriendLink() {
  const name = friendLinkName();
  if (!name) return;
  if (name === App.profile.username) { clearFriendLink(); toast('Este é o seu próprio link de convite. Mande para um amigo!'); return; }
  if (App.view === 'inicio') App.view = 'amigos';
}

// Aviso nas telas de entrar e de criar conta e perfil.
function friendLinkNotice() {
  const name = friendLinkName();
  return name ? `<p class="panel notice" role="status"><b translate="no">@${esc(name)}</b> <span>quer ser seu amigo no MonCards. Entre ou crie sua conta para responder.</span></p>` : '';
}

function friendLinkPanel() {
  const name = friendLinkName();
  if (!name || name === App.profile.username) return '';
  const link = friendLink({ username: name });
  if (link && !(link.status === 'pending' && link.incoming)) return '';
  return `<section class="panel notice friend-link"><p><b translate="no">@${esc(name)}</b> <span>quer ser seu amigo no MonCards.</span></p>
    <div class="row"><button class="btn" type="button" data-friend-add="${esc(name)}">Adicionar amigo</button>
      <button class="btn alt" type="button" data-friend-link="dismiss">Agora não</button></div></section>`;
}

const friendLinkUrl = () => `${location.origin}${location.pathname}?amigo=${encodeURIComponent(App.profile.username)}`;

async function copyFriendLink() {
  const url = friendLinkUrl();
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copiado! Agora é só colar na conversa.');
  } catch {
    prompt(MonCardsI18n.tr('Copie o seu link de convite:'), url);
  }
}

async function shareFriendLink() {
  if (typeof navigator.share !== 'function') return copyFriendLink();
  try {
    await navigator.share({ title: 'MonCards', text: MonCardsI18n.tr('Vem estudar e batalhar comigo no MonCards! Me adicione como amigo:'), url: friendLinkUrl() });
  } catch (error) {
    if (error?.name !== 'AbortError') await copyFriendLink();
  }
}

// Situação do amigo no ranking da temporada atual (a linha pode ser de um mês anterior).
const friendRanked = friend => MonCardsRanking.current(friend.ranking, currentSeason());

function friendStreak(friend) {
  const today = playerToday();
  return MonCardsGame.streakAlive(friend.streak || {}, { today, yesterday: MonCardsServer.previousDate(today) }) ? Number(friend.streak.count) || 0 : 0;
}

const friendNameHtml = friend => `<b translate="no">${esc(friend.display_name)}</b><small translate="no">@${esc(friend.username)}</small>`;

function friendCardHtml(friend) {
  const ranked = friendRanked(friend);
  const league = MonCardsRanking.leagueFor(ranked.trophies);
  const streak = friendStreak(friend);
  return `<article class="panel friend-card">
    <div class="friend-top"><span class="account-avatar" aria-hidden="true" translate="no">${esc(initialOf(friend.display_name))}</span><div class="friend-name">${friendNameHtml(friend)}</div>
      ${iconButton('remove', 'Remover amigo', `data-friend-action="remove" data-friend="${esc(friend.user_id)}"`)}</div>
    <p class="friend-facts"><span>${LEAGUE_ICONS[league.id]} ${esc(league.name)}</span><span>🏆 ${ranked.trophies}</span><span>${gameIcon('flame')} <span>${plural(streak, 'dia', 'dias')}</span></span></p>
    <div class="friend-foot"><span>Placar de vocês: <b>${Number(friend.wins) || 0} × ${Number(friend.losses) || 0}</b></span>
      <button class="btn gold" type="button" data-friend-challenge="${esc(friend.username)}">Desafiar</button></div></article>`;
}

function friendInviteHtml(friend) {
  const button = (action, label, kind) => `<button class="btn ${kind}" type="button" data-friend-action="${action}" data-friend="${esc(friend.user_id)}">${label}</button>`;
  return `<article class="list-row"><div class="friend-name">${friendNameHtml(friend)}</div>
    <div class="item-actions">${friend.incoming ? button('decline', 'Recusar', 'alt') + button('accept', 'Aceitar', '') : button('cancel', 'Cancelar', 'alt')}</div></article>`;
}

function friendsView() {
  const loading = !Friends.list;
  const accepted = friendsBy('accepted');
  const incoming = friendRequests();
  const outgoing = friendsBy('pending', false);
  const rows = (list, build) => list.map(friend => safeHtml('um amigo', () => build(friend), '<article class="panel"><small>Este amigo não pôde ser exibido.</small></article>')).join('');
  return `<h1>Amigos</h1>${friendLinkPanel()}
    ${incoming.length ? `<section class="panel notice"><h2>Convites recebidos (${incoming.length})</h2>${rows(incoming, friendInviteHtml)}</section>` : ''}
    ${accepted.length ? `<h2>Meus amigos (${accepted.length})</h2><div class="friend-grid">${rows(accepted, friendCardHtml)}</div>`
    : `<p class="panel">${loading ? (Friends.error ? 'Não foi possível carregar seus amigos. <button class="link" type="button" data-friends-reload>Tentar de novo</button>' : 'Carregando…') : 'Você ainda não tem amigos aqui. Convide alguém pelo nome de usuário!'}</p>`}
    <div class="two">
    <form class="panel" id="friendForm"><h2>Adicionar amigo</h2>
      <label for="friendInput">Nome de usuário</label>
      <div class="field-row"><input id="friendInput" name="username" list="friendPlayers" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="ex.: ana_estuda">
      <button class="btn">Convidar</button></div>
      <datalist id="friendPlayers"></datalist>
      <p class="muted">O seu nome de usuário é <b translate="no">@${esc(App.profile.username)}</b></p>
    </form>
    <section class="panel"><h2>Convidar com um link</h2>
      <p class="muted">Mande o seu link para um amigo. Quem abrir pode criar a conta e adicionar você.</p>
      <div class="row"><button class="btn" type="button" data-friend-link="share">Compartilhar</button>
        <button class="btn alt" type="button" data-friend-link="copy">Copiar link</button></div>
    </section></div>
    ${outgoing.length ? `<section class="panel"><h2>Convites enviados</h2>${rows(outgoing, friendInviteHtml)}</section>` : ''}
    <p class="muted">Amigos veem a liga, os troféus e a sequência um do outro. Os monstros só são revelados na batalha.</p>`;
}

// Leva para o formulário de desafio com o amigo já escolhido.
function challengeFriend(username) {
  App.view = 'batalha';
  battleOpened();
  render();
  const input = $('#opponentInput');
  if (!input) return;
  input.value = username;
  $('#challengeForm').scrollIntoView({ block: 'center' });
  $('#betInput')?.focus({ preventScroll: true });
}

async function friendsClick(target, data) {
  if (target.hasAttribute('data-friends-reload')) { Friends.error = false; render(); await loadFriends(); return true; }
  if (data.friendChallenge) { challengeFriend(data.friendChallenge); return true; }
  if (data.friendLink === 'share') { await shareFriendLink(); return true; }
  if (data.friendLink === 'copy') { await copyFriendLink(); return true; }
  if (data.friendLink === 'dismiss') { clearFriendLink(); render(); return true; }
  if (data.friendAdd !== undefined) { await inviteFriend(target, data); return true; }
  if (!data.friendAction) return false;
  const friend = (Friends.list || []).find(item => item.user_id === data.friend);
  if (!friend) { render(); return true; }
  if (data.friendAction === 'remove' && !await askConfirm(`Remover ${friend.display_name} dos seus amigos?`, { ok: 'Remover', danger: true })) return true;
  const result = await run(`friend.${data.friendAction}`, { userId: data.friend });
  if (result) toast({ accepted: `${result.name} agora é seu amigo!`, decline: 'Convite recusado.', cancel: 'Convite cancelado.', remove: 'Amizade desfeita.' }[result.status]);
  await loadFriends();
  return true;
}

async function inviteFriend(target, data) {
  const result = await run('friend.request', data.friendAdd ? { username: data.friendAdd } : { userId: data.friendId });
  if (data.friendAdd && data.friendAdd === friendLinkName() && result) clearFriendLink();
  if (result) {
    const message = result.status === 'accepted' ? `${result.name} agora é seu amigo!` : 'Convite enviado!';
    toast(message);
    // O resultado da batalha fica fora do #app, e o render() não troca o botão.
    if (target.isConnected && target.closest('.bf-result')) { target.textContent = message; target.disabled = true; $('#bfCloseResult')?.focus(); }
  } else if (target.isConnected) target.disabled = false;
  await loadFriends();
}

async function friendsSubmit(form, fields) {
  if (form.id !== 'friendForm') return;
  const result = await run('friend.request', { username: fields.username });
  if (!result) return;
  $('#friendForm')?.reset();
  toast(result.status === 'accepted' ? `${result.name} agora é seu amigo!` : 'Convite enviado!');
  await loadFriends();
}
