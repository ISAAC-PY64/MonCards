// Servidor do MonCards2, independente de banco: recebe um "store". Roda na Edge Function "moncards2" e, no
// computador do dono, dentro do navegador (js/local.js). O navegador manda só intenções; aqui se decide tudo.
//
// store (funções assíncronas):
//   getState(userId) -> { state, version } | null
//   createState(userId, state) -> void                 (erro code 'conflict' se já existir)
//   saveState(userId, state, version) -> void          (erro code 'conflict' se a versão mudou)
//   people(userIds) -> { userId, username, displayName, state | null }[]
//   personByUsername(username) -> { userId, username, displayName } | null
//   friendships(userId) -> { requester_id, addressee_id, status }[]     (a mesma lista do MonCards)
//   cheers(userId, sinceDay) -> { from_id, to_id, day, cheer }[]        (mandadas e recebidas)
//   addCheer({ from, to, day, cheer }) -> void         (erro code 'conflict' se já mandou no dia)
//   duels(userId) -> { low_id, high_id, low_wins, high_wins }[]
//   addDuel(winnerId, loserId) -> void
//   duos(userIds) -> { low_id, high_id, asked_by, since }[]    (de qualquer uma dessas pessoas; since null: convite)
//   askDuo({ from, to }) -> void                       (erro code 'conflict' se o par já tem uma linha)
//   startDuo({ a, b, since, max }) -> false se o convite sumiu ou se um dos dois já tem `max` duplas ativas
//   endDuo({ a, b, since }) -> void                    (só apaga se `since` ainda é este; null: o convite)
//   messages(userId, otherId, limit) -> { id, from_id, body, created_at }[]   (as mais recentes, da antiga para a nova)
//   addMessage({ from, to, body, now, requestId }) -> false se este pedido já tinha mandado a mensagem
//   readMessages(userId, otherId, now) -> void         (marca como lidas as que userId recebeu)
//   unread(userId) -> { from_id }[]
//   sentSince(userId, time) -> número de mensagens     reportsSince(userId, time) -> número de denúncias
//   setPresence({ userId, tab, now }) -> void          clearPresence(userId, tab) -> void   (só se o último sinal é desta página)
//   online(userIds, since) -> userId[]                 (quem deu sinal desde `since`)
//   addReport({ from, about, messages, now }) -> void
//   isDev(userId) -> true só na conta de desenvolvedor (o dono)     devs(userIds) -> quais destas pessoas são a conta dele
//   addLive({ id, from, to, mode, now }) -> void       (apaga o convite anterior de quem convida)
//   lives(userId, since) -> { id, from_id, to_id, mode, teams, created_at }[]     (as mais novas primeiro)
//   startLive(id, teams) -> false se o convite não existe mais ou já foi aceito
//   dropLive(id) -> void                               endLive({ id, userId, round, winner }) -> true se entrou no placar
(function (root) {
  'use strict';

  const N = root.MC2Numbers || require('./numbers.js');
  const G = root.MC2Game || require('./game.js');
  const engine = root.MC2Engine || require('./engine.js');
  const TRIES = 3;
  const TIME_ZONE_DAYS = 3;

  class ServerError extends Error {
    constructor(message, code = 'invalid') { super(message); this.name = 'ServerError'; this.code = code; }
  }
  const fail = (message, code) => { throw new ServerError(message, code); };

  function validTimeZone(value) {
    if (typeof value !== 'string' || !value || value.length > 64) return false;
    try { new Intl.DateTimeFormat('sv-SE', { timeZone: value }); return true; } catch { return false; }
  }

  function makeContext(base, timeZone) {
    return { now: base.now, ...G.daysIn(base.now, timeZone), data: base.data, randomInt: base.randomInt, uuid: base.uuid };
  }

  // O que os outros veem de uma pessoa. Os monstros da equipe nunca saem daqui, só o escolhido para o perfil.
  // Da conta de desenvolvedor (`hidden`), que ganha coisas nos testes, saem só o nome e o monstro do perfil (pedido do dono).
  // Os valores vazios são para páginas antigas, que esperam os campos; a tela atual não mostra nenhum deles.
  const HIDDEN = { hidden: true, streak: 0, level: 1, stop: 0, platinums: 0, badges: {}, streakDays: { count: 0, lastDate: null }, totalMinutes: 0, weekMinutes: 0, todayMinutes: 0 };
  function personView(row, base, friend, hidden = false) {
    const { username, displayName } = row;
    const view = { username, displayName, started: Boolean(row.state?.starter) };
    if (!view.started) return view;
    const state = G.upgradeState(row.state, base.data);
    const days = G.daysIn(base.now, state.timeZone);
    const profile = G.profileOf(state);
    if (hidden) return Object.assign(view, HIDDEN, { profile: { ...profile, level: null, frame: null } });
    Object.assign(view, {
      // Sem nível quando a capa é de um monstro que a pessoa ainda não tem.
      profile: { ...profile, level: Math.max(0, ...state.monsters.filter(monster => monster.id === profile.monster).map(monster => monster.level)) || null, frame: state.frames.at(-1) || null },
      streak: G.streakNow(state, days), level: G.playerLevel(state.xp),
      stop: Math.max(0, ...Object.entries(state.stops).filter(([, item]) => item.done).map(([id]) => Number(id))),
      platinums: Object.values(state.stops).filter(item => item.platinum).length
    });
    if (friend) Object.assign(view, { badges: state.badges, streakDays: G.coveredStreak(state, days.yesterday).streak, totalMinutes: state.totalMinutes, weekMinutes: G.minutesThisWeek(state, days.today), todayMinutes: G.minutesToday(state, days.today) });
    return view;
  }

  const otherOf = (link, userId) => (link.requester_id === userId ? link.addressee_id : link.requester_id);
  const friendIds = (links, userId) => links.filter(link => link.status === 'accepted').map(link => otherOf(link, userId));

  // Quem está com o jogo aberto agora. Se esta consulta falhar, a lista de amigos aparece do mesmo jeito, sem ninguém online.
  const onlineAmong = async (store, ids, now) => (ids.length ? store.online(ids, now - N.presence.onlineSeconds * 1000).catch(() => []) : []);
  // Sinal de que a pessoa está com o jogo à vista, ou de que saiu. Não lê nem muda o progresso. Só os amigos ficam sabendo.
  async function presence(store, userId, { on, tab }, now) {
    if (!REQUEST_ID.test(tab)) fail('Pedido inválido.');
    if (on === true) await store.setPresence({ userId, tab, now }); else await store.clearPresence(userId, tab);
    return { online: await onlineAmong(store, friendIds(await store.friendships(userId), userId), now) };
  }

  // Sequências em dupla. A que se perdeu (um dos dois passou um dia sem focar, ou a amizade acabou) é apagada aqui, e a
  // vaga volta para os dois. Quem abre o jogo depois de falhar sempre passa por esta conferência.
  const partnerOf = (duo, userId) => (duo.low_id === userId ? duo.high_id : duo.low_id);
  function duoLost(duo, rows, base) {
    const people = [duo.low_id, duo.high_id].map(id => rows.get(id)?.state);
    if (!duo.since) return false;
    return people.some(state => {
      if (!state?.starter) return true;
      const days = G.daysIn(base.now, state.timeZone);
      return G.duoBroken(G.coveredStreak(state, days.yesterday).streak, duo.since, days);
    });
  }
  async function clearLostDuos(store, duos, isLost) {
    const lost = duos.filter(isLost);
    await Promise.all(lost.map(duo => store.endDuo({ a: duo.low_id, b: duo.high_id, since: duo.since })));
    return duos.filter(duo => !lost.includes(duo));
  }
  async function livingDuos(store, ids, base) {
    const [duos, ...links] = await Promise.all([store.duos(ids), ...ids.map(id => store.friendships(id))]);
    const friends = new Map(ids.map((id, index) => [id, friendIds(links[index], id)]));
    const people = [...new Set(duos.flatMap(duo => [duo.low_id, duo.high_id]))];
    const rows = new Map((people.length ? await store.people(people) : []).map(row => [row.userId, row]));
    return clearLostDuos(store, duos, duo => ids.some(id => [duo.low_id, duo.high_id].includes(id) && !friends.get(id).includes(partnerOf(duo, id))) || duoLost(duo, rows, base));
  }

  // Quem tem uma dupla ativa com a conta oculta precisa saber só o que conta para a dupla.
  function duoPart(row, base) {
    const state = G.upgradeState(row.state, base.data);
    const days = G.daysIn(base.now, state.timeZone);
    return { streakDays: G.coveredStreak(state, days.yesterday).streak, todayMinutes: Math.min(N.focus.streakMinutes, G.minutesToday(state, days.today)) };
  }
  async function socialView(store, userId, ctx, base) {
    const since = ctx.yesterday;
    const [links, cheers, duels, allDuos, waiting] = await Promise.all([store.friendships(userId), store.cheers(userId, since), store.duels(userId), store.duos([userId]), store.unread(userId)]);
    const shown = links.filter(link => link.status === 'accepted' || link.status === 'pending');
    const rows = new Map((await store.people([userId, ...shown.map(link => otherOf(link, userId))])).map(row => [row.userId, row]));
    const me = rows.get(userId);
    const [online, devs] = await Promise.all([onlineAmong(store, friendIds(links, userId), base.now), store.devs([...rows.keys()])]);
    const accepted = friendIds(links, userId);
    const duos = new Map((await clearLostDuos(store, allDuos, duo => !accepted.includes(partnerOf(duo, userId)) || duoLost(duo, rows, base)))
      .map(duo => [partnerOf(duo, userId), { status: duo.since ? 'active' : duo.asked_by === userId ? 'asked' : 'invited', since: duo.since }]));
    const views = (filter, friend) => shown.filter(filter).map(link => rows.get(otherOf(link, userId))).filter(Boolean).map(row => ({ userId: row.userId, ...personView(row, base, friend, devs.includes(row.userId)), ...(devs.includes(row.userId) && duos.get(row.userId)?.since ? duoPart(row, base) : {}), ...(friend ? { online: online.includes(row.userId), duo: duos.get(row.userId) || null } : {}) }));
    const nameOf = id => rows.get(id)?.username;
    const friends = new Set(friendIds(links, userId));
    const score = {};
    const unread = {};
    for (const { from_id: from } of waiting) if (friends.has(from) && nameOf(from)) unread[nameOf(from)] = (unread[nameOf(from)] || 0) + 1;
    for (const duel of duels) {
      const low = duel.low_id === userId;
      const name = nameOf(low ? duel.high_id : duel.low_id);
      if (name) score[name] = { wins: low ? duel.low_wins : duel.high_wins, losses: low ? duel.high_wins : duel.low_wins };
    }
    return {
      me: { username: me?.username || '', displayName: me?.displayName || '' },
      friends: views(link => link.status === 'accepted', true),
      incoming: views(link => link.status === 'pending' && link.addressee_id === userId, false),
      sent: views(link => link.status === 'pending' && link.requester_id === userId, false),
      received: cheers.filter(item => item.to_id === userId && friends.has(item.from_id)).slice(0, 5).map(item => ({ username: nameOf(item.from_id), cheer: item.cheer })),
      cheered: cheers.filter(item => item.from_id === userId && item.day === ctx.today).map(item => nameOf(item.to_id)).filter(Boolean),
      duels: score, unread
    };
  }

  async function findFriend(store, userId, username) {
    const other = await store.personByUsername(String(username || ''));
    if (!other || !friendIds(await store.friendships(userId), userId).includes(other.userId)) fail('Vocês precisam ser amigos.');
    const [row] = await store.people([other.userId]);
    if (!row?.state?.starter) fail('Esta pessoa ainda não começou a jogar.');
    return row;
  }

  // Aviso para o amigo (base.notify só existe no site publicado). O texto da mensagem não vai no aviso.
  async function notifyFriend(store, base, userId, friendId, event) {
    if (!base.notify) return;
    const [me] = await store.people([userId]);
    base.notify({ ...event, userId: friendId, friend: { id: userId, name: me?.displayName || '' } });
  }

  // Texto da mensagem: sem caracteres de controle nem invisíveis de direção, e sem pilhas de linhas vazias.
  function cleanMessage(value) {
    if (typeof value !== 'string' || value.length > 4000) fail('Mensagem inválida.');
    const text = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) fail('Escreva uma mensagem.');
    if ([...text].length > N.chat.maxLength) fail(`A mensagem pode ter até ${N.chat.maxLength} letras.`);
    return text;
  }
  const chatView = async (store, userId, other) => ({ chat: { username: other.username, messages: (await store.messages(userId, other.userId, N.chat.shown)).map(item => ({ id: Number(item.id), mine: item.from_id === userId, text: item.body, at: new Date(item.created_at).getTime() })) } });

  // Amizades, duplas e duelos contam nas conquistas e nas missões. Devolve true se algo mudou.
  function countSocial(state, social) {
    const before = JSON.stringify(state.stats);
    state.stats.friends = social.friends.length;
    G.best(state, 'mostFriends', social.friends.length);
    G.best(state, 'duels', Object.values(social.duels).reduce((sum, score) => sum + score.wins, 0));
    return JSON.stringify(state.stats) !== before;
  }
  function countDuos(state, social, yesterday) {
    const before = state.stats.bestDuo || 0;
    G.best(state, 'bestDuo', Math.max(0, ...social.friends.filter(person => person.duo?.since).map(person => G.duoStreak(state.streak, person.streakDays, yesterday, person.duo.since))));
    return state.stats.bestDuo !== before;
  }

  // Ações que envolvem outra pessoa. `changed`: o estado de quem joga mudou (contagem de conquistas e missões) e precisa ser gravado.
  const socialActions = {
    async social(store, userId, _payload, player, ctx, base) { return { social: await socialView(store, userId, ctx, base) }; },

    // Perfil de um amigo, de quem mandou ou recebeu convite, ou de um amigo de um amigo.
    async person(store, userId, { username }, player, ctx, base) {
      const missing = 'Não encontramos esta pessoa.';
      const other = await store.personByUsername(String(username || ''));
      if (!other || other.userId === userId) fail(missing);
      const [mine, theirs] = await Promise.all([store.friendships(userId), store.friendships(other.userId)]);
      const link = mine.find(item => otherOf(item, userId) === other.userId && item.status !== 'declined');
      const friend = link?.status === 'accepted';
      const theirFriends = friendIds(theirs, other.userId);
      const myFriends = friendIds(mine, userId);
      if (!link && !theirFriends.some(id => myFriends.includes(id))) fail(missing);
      const rows = await store.people([other.userId, ...(friend ? theirFriends : [])]);
      const row = rows.find(item => item.userId === other.userId);
      if (!row) fail(missing);
      const devs = await store.devs(rows.map(item => item.userId));
      const view = (item, close) => personView(item, base, close, devs.includes(item.userId));
      const [duo] = friend && devs.includes(row.userId) ? (await store.duos([userId])).filter(item => item.since && [item.low_id, item.high_id].includes(row.userId)) : [];
      return { person: {
        userId: row.userId, ...view(row, friend), ...(duo ? duoPart(row, base) : {}), friendCount: theirFriends.length,
        relation: friend ? 'friend' : !link ? 'none' : link.requester_id === userId ? 'sent' : 'incoming',
        friends: rows.filter(item => item !== row).map(item => ({ ...view(item, false), me: item.userId === userId }))
      } };
    },

    async 'friend.cheer'(store, userId, { username, cheer }, player, ctx, base) {
      if (!N.cheers.some(item => item.id === cheer)) fail('Mensagem desconhecida.');
      const other = await findFriend(store, userId, username);
      try { await store.addCheer({ from: userId, to: other.userId, day: ctx.today, cheer }); } catch (error) {
        if (error.code === 'conflict') fail('Você já torceu por esta pessoa hoje.');
        throw error;
      }
      await notifyFriend(store, base, userId, other.userId, { kind: 'cheer', cheer });
      const { state } = player;
      if (state.stats.cheerDay !== ctx.today) { state.stats.cheerDay = ctx.today; G.count(state, 'cheerDays'); }
      G.advance(state, ctx, 'cheers', 1, ctx.today);
      return { changed: true, result: {} };
    },

    // Sequência em dupla: um convida e o outro aceita. Convidar quem já convidou você também aceita.
    async 'duo.start'(store, userId, { username }, player, ctx, base) {
      const other = await findFriend(store, userId, username);
      const duos = await livingDuos(store, [userId, other.userId], base);
      const active = id => duos.filter(duo => duo.since && [duo.low_id, duo.high_id].includes(id)).length;
      const duo = duos.find(item => [item.low_id, item.high_id].includes(userId) && partnerOf(item, userId) === other.userId);
      if (!duo?.since) {
        if (active(userId) >= N.duo.max) fail(`Você já tem ${N.duo.max} sequências em dupla. Quando uma acabar, você pode escolher outro amigo.`);
        if (!duo) {
          await store.askDuo({ from: userId, to: other.userId });
          await notifyFriend(store, base, userId, other.userId, { kind: 'duo' });
        } else if (duo.asked_by !== userId) {
          // Fusos diferentes: vale o dia de quem está mais adiante, para ninguém começar devendo um dia.
          const since = [ctx.today, G.daysIn(base.now, other.state.timeZone).today].sort().at(-1);
          if (active(other.userId) >= N.duo.max || !await store.startDuo({ a: userId, b: other.userId, since, max: N.duo.max })) fail(`Esta pessoa já tem ${N.duo.max} sequências em dupla. Quando uma acabar, vocês podem começar a de vocês.`);
          await notifyFriend(store, base, userId, other.userId, { kind: 'duo-on' });
        }
      }
      return { social: await socialView(store, userId, ctx, base), result: {} };
    },
    // Recusa ou cancela um convite. A dupla ativa só acaba quando se perde ou quando a amizade é desfeita.
    async 'duo.decline'(store, userId, { username }, player, ctx, base) {
      const other = await findFriend(store, userId, username);
      await store.endDuo({ a: userId, b: other.userId, since: null });
      return { social: await socialView(store, userId, ctx, base), result: {} };
    },

    // Conversa: só entre amigos. Desfazer a amizade fecha a conversa para os dois.
    async 'chat.open'(store, userId, { username }, player, ctx) {
      const other = await findFriend(store, userId, username);
      const view = await chatView(store, userId, other);
      await store.readMessages(userId, other.userId, ctx.now);
      return view;
    },
    async 'chat.send'(store, userId, { username, text }, player, ctx, base) {
      const body = cleanMessage(text);
      const other = await findFriend(store, userId, username);
      if (await store.sentSince(userId, ctx.now - 60000) >= N.chat.perMinute) fail('Muitas mensagens seguidas. Espere um minuto.');
      // Um aviso só para várias mensagens seguidas: enquanto houver uma sem ler, as próximas não avisam.
      const waiting = (await store.unread(other.userId)).some(item => item.from_id === userId);
      const sent = await store.addMessage({ from: userId, to: other.userId, body, now: ctx.now, requestId: base.requestId });
      if (sent && !waiting) await notifyFriend(store, base, userId, other.userId, { kind: 'message' });
      return chatView(store, userId, other);
    },
    async 'chat.report'(store, userId, { username }, player, ctx) {
      const other = await findFriend(store, userId, username);
      const messages = await store.messages(userId, other.userId, N.chat.shown);
      if (!messages.some(item => item.from_id === other.userId)) fail('Esta pessoa ainda não mandou mensagens.');
      if (await store.reportsSince(userId, ctx.now - 86400000) >= N.chat.reportsPerDay) fail('Você já enviou várias denúncias hoje. Vamos analisar todas.');
      await store.addReport({ from: userId, about: other.userId, messages, now: ctx.now });
      return { result: {} };
    },

    // Duelo entre amigos: grátis e sem prêmio; só conta no placar entre os dois.
    async 'friend.duel'(store, userId, { username, live }, player, ctx) {
      const other = await findFriend(store, userId, username);
      const duel = G.duel(player.state, other.state, ctx, live === true);
      if (duel.winner !== null) await store.addDuel(duel.won ? userId : other.userId, duel.won ? other.userId : userId);
      const row = (await store.duels(userId)).find(item => [item.low_id, item.high_id].includes(other.userId));
      const low = row?.low_id === userId;
      const wins = (await store.duels(userId)).reduce((sum, item) => sum + (item.low_id === userId ? item.low_wins : item.high_wins), 0);
      G.best(player.state, 'duels', wins);
      return { changed: true, result: { ...duel, score: { wins: (low ? row?.low_wins : row?.high_wins) || 0, losses: (low ? row?.high_wins : row?.low_wins) || 0 } } };
    }
  };

  // Duelo ao vivo entre amigos: um convida, o outro aceita, e a luta acontece direto entre os dois aparelhos, no canal de
  // nome sorteado (`id`). Aqui ficam só o convite, as equipes (só as espécies: nível e cartas não contam) e o placar.
  const LIVE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const speciesOf = state => G.activeMonsters(state).map(monster => monster.id);
  // As duas equipes lutam com o mesmo número de monstros.
  function evenTeams(a, b) {
    const size = Math.min(a.length, b.length);
    if (!size) fail('É preciso ter pelo menos um monstro na equipe.');
    return [a.slice(0, size), b.slice(0, size)];
  }
  async function liveView(store, userId, now) {
    const rows = await store.lives(userId, now - N.live.resultMinutes * 60000);
    const names = new Map((rows.length ? await store.people([...new Set(rows.flatMap(row => [row.from_id, row.to_id]))]) : []).map(row => [row.userId, row]));
    const friends = rows.length ? friendIds(await store.friendships(userId), userId) : [];
    const waits = row => !row.teams && Date.parse(row.created_at) >= now - N.live.waitSeconds * 1000;
    const person = id => ({ username: names.get(id)?.username, displayName: names.get(id)?.displayName });
    const mine = rows.find(row => row.from_id === userId);
    return {
      invites: rows.filter(row => row.to_id === userId && waits(row) && friends.includes(row.from_id) && names.has(row.from_id)).map(row => ({ id: row.id, mode: row.mode, friend: person(row.from_id) })),
      mine: !mine ? null : mine.teams ? { id: mine.id, fight: { id: mine.id, mode: mine.mode, host: true, teams: mine.teams, friend: person(mine.to_id) } } : waits(mine) ? { id: mine.id } : null
    };
  }
  const liveActions = {
    async 'live.check'() { return {}; },
    async 'live.invite'(store, userId, { username, mode }, base) {
      if (!N.live.modes.includes(mode)) fail('Modo desconhecido.');
      const other = await findFriend(store, userId, username);
      const [me] = await store.people([userId]);
      if (!me?.state?.starter) fail('Comece o jogo antes de duelar.');
      const now = await liveView(store, userId, base.now);
      if (now.invites.some(item => item.friend.username === other.username)) fail('Esta pessoa já chamou você para lutar. Aceite o convite dela.');
      // Trocar de modo ou tentar de novo em seguida não manda outro aviso ao aparelho do amigo.
      const again = (await store.lives(userId, base.now - 60000)).some(row => row.from_id === userId && row.to_id === other.userId);
      const id = base.uuid();
      await store.addLive({ id, from: userId, to: other.userId, mode, now: base.now });
      if (!again) await notifyFriend(store, base, userId, other.userId, { kind: 'live' });
      return { id };
    },
    async 'live.answer'(store, userId, { id, accept }, base) {
      const row = (await store.lives(userId, base.now - N.live.waitSeconds * 1000)).find(item => item.id === id && item.to_id === userId);
      if (accept !== true) { if (row && !row.teams) await store.dropLive(row.id); return {}; }
      const gone = 'Este convite não vale mais.';
      if (!row || !friendIds(await store.friendships(userId), userId).includes(row.from_id)) fail(gone, 'gone');
      const people = await store.people([row.from_id, userId]);
      const [from, me] = [row.from_id, userId].map(one => people.find(person => person.userId === one));
      if (!from?.state?.starter || !me?.state?.starter) fail(gone, 'gone');
      // A resposta se perdeu e o pedido veio de novo: a luta é a mesma.
      const teams = row.teams || evenTeams(speciesOf(G.upgradeState(from.state, base.data)), speciesOf(G.upgradeState(me.state, base.data)));
      if (!row.teams && !await store.startLive(row.id, teams)) fail(gone, 'gone');
      return { fight: { id: row.id, mode: row.mode, host: false, teams: [teams[1], teams[0]], friend: { username: from.username, displayName: from.displayName } } };
    },
    async 'live.cancel'(store, userId, { id }, base) {
      const row = (await store.lives(userId, base.now - N.live.resultMinutes * 60000)).find(item => item.id === id && item.from_id === userId);
      if (row && !row.teams) await store.dropLive(row.id);
      return {};
    },
    // Sem esperar: a equipe do amigo é comandada pelo jogo. Não conta no placar.
    async 'live.solo'(store, userId, { username, mode }, base) {
      if (!N.live.modes.includes(mode)) fail('Modo desconhecido.');
      const other = await findFriend(store, userId, username);
      const [me] = await store.people([userId]);
      if (!me?.state?.starter) fail('Comece o jogo antes de duelar.');
      return { fight: { id: null, mode, host: true, teams: evenTeams(speciesOf(G.upgradeState(me.state, base.data)), speciesOf(G.upgradeState(other.state, base.data))), friend: { username: other.username, displayName: other.displayName } } };
    },
    async 'live.end'(store, userId, { id, round, won }, base) {
      if (!LIVE_ID.test(id) || !Number.isSafeInteger(round) || round < 1 || round > 50 || typeof won !== 'boolean') fail('Pedido inválido.');
      const row = (await store.lives(userId, base.now - N.live.resultMinutes * 60000)).find(item => item.id === id && item.teams);
      if (!row) return { counted: false };
      const other = row.from_id === userId ? row.to_id : row.from_id;
      return { counted: await store.endLive({ id, userId, round, winner: won ? userId : other }) };
    }
  };

  // Pedido repetido porque a resposta se perdeu (mesmo base.requestId): devolve o resultado guardado no estado, sem
  // fazer nem cobrar de novo. Da luta ficam só as equipes e a semente, que a refazem igual.
  function remember(state, base, result) {
    if (!base.requestId) return;
    const { battle } = result || {};
    state.lastRequest = { id: base.requestId, result: battle ? { ...result, battle: { input: battle.input, seed: battle.seed } } : result ?? null };
  }
  function answerAgain(player, base) {
    let { result } = player.state.lastRequest;
    if (result?.battle) result = { ...result, battle: engine.simulateBattle(result.battle.input, base.data, result.battle.seed) };
    return { state: player.state, version: player.version, result };
  }

  async function attempt(store, userId, action, payload, base) {
    let player = await store.getState(userId);
    if (action === 'load') {
      const timeZone = validTimeZone(payload.timeZone) ? payload.timeZone : 'UTC';
      // Idioma do site neste aparelho: é o das notificações.
      const language = ['pt', 'en'].includes(payload.language) ? payload.language : null;
      if (!player) {
        const state = { ...G.createState(makeContext(base, timeZone)), timeZone, timeZoneChangedAt: base.now };
        if (language) state.settings = { language };
        await store.createState(userId, state);
        player = { state, version: 1 };
      }
      const social = await socialView(store, userId, makeContext(base, player.state.timeZone), base);
      {
        const state = G.upgradeState(player.state, base.data);
        const changes = {};
        if (language && state.settings.language !== language) changes.settings = { ...state.settings, language };
        // Viagem: o fuso muda no máximo a cada 3 dias, para ninguém ganhar um dia a mais.
        if (state.timeZone !== timeZone && validTimeZone(payload.timeZone) && base.now - (state.timeZoneChangedAt || 0) >= TIME_ZONE_DAYS * 86400000) Object.assign(changes, { timeZone, timeZoneChangedAt: base.now });
        Object.assign(state, changes);
        const ctx = makeContext(base, state.timeZone);
        const before = state.freezes;
        const counted = countSocial(state, social);
        G.newDay(state, ctx.today, base.data);
        const duo = countDuos(state, social, ctx.yesterday);
        if (counted || duo) G.award(state, base.data);
        // O uso do Protetor precisa ficar gravado: ele não pode voltar nem ser gasto duas vezes.
        if (Object.keys(changes).length || counted || duo || state.freezes !== before) {
          await store.saveState(userId, state, player.version);
          player.version++;
        }
        player.state = state;
      }
      // Se a consulta falhar, o jogo abre do mesmo jeito, sem as ferramentas.
      const dev = await store.isDev(userId).catch(() => false);
      return { state: player.state, version: player.version, social, ...(dev ? { dev: true } : {}) };
    }
    if (!player) fail('Abra o MonCards de novo para começar.', 'no_state');
    // Ferramentas de teste do dono: grava o progresso da própria conta, e só dela.
    if (action === 'dev.put') {
      if (!await store.isDev(userId)) fail('Ação desconhecida.');
      const { state } = payload;
      if (!state || typeof state !== 'object' || Array.isArray(state) || JSON.stringify(state).length > 500000) fail('Pedido inválido.');
      const next = G.upgradeState(state, base.data);
      await store.saveState(userId, next, player.version);
      return { state: next, version: player.version + 1, result: {} };
    }
    player.state = G.upgradeState(player.state, base.data);
    const ctx = makeContext(base, player.state.timeZone);
    if (base.requestId && player.state.lastRequest?.id === base.requestId) return answerAgain(player, base);
    if (Object.hasOwn(socialActions, action)) {
      G.newDay(player.state, ctx.today, base.data);
      const { changed, ...answer } = await socialActions[action](store, userId, payload, player, ctx, base);
      if (changed) {
        G.award(player.state, base.data);
        remember(player.state, base, answer.result);
        // O duelo ou a torcida já aconteceu: se o progresso mudou neste instante, só não guarda a contagem nem a resposta.
        try { await store.saveState(userId, player.state, player.version); player.version++; } catch (error) { if (error.code !== 'conflict') throw error; }
      }
      return { state: player.state, version: player.version, ...answer };
    }
    const { state, result } = G.applyAction(player.state, action, payload, ctx);
    remember(state, base, result);
    await store.saveState(userId, state, player.version);
    return { state, version: player.version + 1, result };
  }

  const REQUEST_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

  async function handleAction(store, userId, action, payload, given) {
    const base = { ...given, requestId: REQUEST_ID.test(given.requestId) ? given.requestId : null };
    if (typeof action !== 'string' || action.length > 40) fail('Ação desconhecida.');
    const data = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
    if (action === 'presence') return { ...await presence(store, userId, data, base.now), now: base.now };
    // Não leem nem mudam o progresso de ninguém: respondem só com os convites.
    if (Object.hasOwn(liveActions, action)) { const result = await liveActions[action](store, userId, data, base); return { result, live: await liveView(store, userId, base.now), now: base.now }; }
    for (let round = 1; ; round++) {
      try {
        return { ...await attempt(store, userId, action, data, base), now: base.now };
      } catch (error) {
        if (error instanceof G.GameError) throw new ServerError(error.message);
        if (error?.code !== 'conflict') throw error;
        if (round >= TRIES) throw new ServerError('Seu progresso mudou em outro aparelho. Tente de novo.', 'conflict');
      }
    }
  }

  const api = { handleAction, ServerError, validTimeZone, personView };
  root.MC2Server = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
