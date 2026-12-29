(function (root) {
  'use strict';

  // Roteador de ações do servidor. Independente de banco: recebe um "store".
  // Implementações: supabase/functions/game (produção) e MonCards/js/backend-local.js
  // (somente desenvolvimento local). Os testes usam um store em memória.
  //
  // Interface do store (todas as funções podem ser assíncronas):
  //   getPlayer(userId) -> { profile: {user_id, username, display_name}, state, version } | null
  //   getProfileByUsername(username) -> profile | null
  //   getChallenge(id) -> challenge | null
  //   listChallenges(userId, { status, role }) -> challenge[]   (role: 'challenger' | 'opponent')
  //   getFlashcard(userId, cardId) -> { card, deck } | null
  //   createPlayer({ userId, username, displayName, state }) -> void (erro code 'username_taken')
  //   commit({ states, activity, challenge, flashcard, profile, ranking }) -> void (erro code 'conflict')
  //   rankedOpponents(userId, { season, trophies, limit, minTeam }) -> userId[]  (pelo menos minTeam monstros ativos, troféus mais próximos primeiro)
  //   listFriendships(userId) -> { requester_id, addressee_id, status }[]
  //   addFriendship(requesterId, addresseeId) -> void (pendente; erro code 'conflict' se o par já existir)
  //   answerFriendship(requesterId, addresseeId, { from, status }) -> void (erro code 'conflict' se não estiver em `from`)
  //   deleteFriendship(userId, otherId) -> void
  //   pushPublicKey() -> string | null   (null: este servidor não envia notificações)
  //   savePushSubscription({ userId, endpoint, p256dh, auth }) -> void
  //   deletePushSubscription(userId, endpoint) -> void
  //   deleteUser(userId) -> void

  const game = () => root.MonCardsGame;
  const economy = () => root.MonCardsEconomy.economy;

  class ServerError extends Error {
    constructor(message, code = 'invalid', status = 400) {
      super(message);
      this.name = 'ServerError';
      this.code = code;
      this.status = status;
    }
  }
  const fail = (message, code, status) => { throw new ServerError(message, code, status); };

  // ---------- datas no fuso do jogador ----------

  function validTimeZone(timeZone) {
    if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 64) return false;
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone }).format(0);
      return true;
    } catch {
      return false;
    }
  }

  function localDate(now, timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: validTimeZone(timeZone) ? timeZone : 'UTC',
      year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date(now));
    const get = type => parts.find(part => part.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  }

  // Dia anterior calculado sobre a data, não sobre 24 h (dias com horário de verão têm 23 ou 25 h).
  function previousDate(date) {
    const day = new Date(`${date}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() - 1);
    return day.toISOString().slice(0, 10);
  }

  function makeContext(base, timeZone) {
    const today = localDate(base.now, timeZone);
    return { ...base, today, yesterday: previousDate(today) };
  }

  // ---------- validações ----------

  const USERNAME = /^[a-z0-9_]{3,20}$/;
  function cleanDisplayName(value) {
    const name = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (name.length < 1 || name.length > 30) fail('O nome de exibição deve ter entre 1 e 30 caracteres.');
    return name;
  }
  function cleanUsername(value) {
    const username = String(value ?? '').trim().toLowerCase();
    if (!USERNAME.test(username)) {
      fail('O nome de usuário deve ter de 3 a 20 caracteres: letras minúsculas, números ou _.');
    }
    return username;
  }

  async function requirePlayer(store, userId) {
    const player = await store.getPlayer(userId);
    if (!player) fail('Crie seu perfil antes de continuar.', 'no_profile', 409);
    return player;
  }

  const stateChange = (userId, player, state) => ({ userId, expectedVersion: player.version, state });
  const activityFor = (userId, events) => events.map(event => ({ userId, ...event }));
  const response = (state, version, result) => ({ state, version, result });

  // ---------- pedidos repetidos ----------

  // Se a resposta se perde no caminho, o site repete o pedido com o mesmo número (base.requestId). O último
  // número fica no estado, com o resultado, e o servidor devolve esse resultado sem fazer (nem cobrar) de novo.
  // Da batalha ficam só as equipes e a semente, que a refazem igual.
  function remember(state, base, result, battleInput = null) {
    if (!base.requestId) return;
    const saved = result && battleInput
      ? { ...result, battle: { input: battleInput, seed: result.battle.seed, players: result.battle.players } }
      : result;
    state.lastRequest = { id: base.requestId, result: saved ?? null };
  }

  function answerAgain(player, base) {
    let result = player.state.lastRequest.result;
    if (result?.battle?.input) {
      const { input, seed, players } = result.battle;
      result = { ...result, battle: { ...root.MonCardsEngine.simulateBattle(input, base.catalogs, seed), players } };
    }
    return response(player.state, player.version, result);
  }

  // ---------- desafios ----------

  function isExpired(challenge, now) {
    return Date.parse(challenge.expires_at) <= now;
  }

  async function closeWithRefund(store, challenge, status, base, extraActivity = []) {
    const challenger = challenge.challenger_id ? await store.getPlayer(challenge.challenger_id) : null;
    const states = [];
    const activity = [...extraActivity];
    if (challenger && challenge.bet > 0) {
      const state = game().clone(challenger.state);
      state.profile.coins += challenge.bet;
      states.push(stateChange(challenge.challenger_id, challenger, state));
      activity.push({ userId: challenge.challenger_id, title: 'Aposta devolvida', detail: `${challenge.bet} moedas do desafio a ${challenge.opponent_name}` });
    }
    await store.commit({
      states,
      activity,
      challenge: {
        update: {
          id: challenge.id,
          expectedStatus: 'pending',
          fields: { status, resolved_at: new Date(base.now).toISOString() }
        }
      }
    });
  }

  async function createChallenge(store, userId, payload, base) {
    const rules = economy().battle;
    await requirePlayer(store, userId);
    // Desafios enviados que já expiraram: devolve a aposta antes de contar o limite.
    const sent = await store.listChallenges(userId, { status: 'pending', role: 'challenger' });
    for (const challenge of sent.filter(c => isExpired(c, base.now))) {
      await closeWithRefund(store, challenge, 'expired', base);
    }
    const player = await requirePlayer(store, userId);
    const opponent = await store.getProfileByUsername(cleanUsername(payload.opponent));
    if (!opponent) fail('Jogador não encontrado.');
    if (opponent.user_id === userId) fail('Você não pode desafiar a si mesmo.');
    const bet = Number(payload.bet ?? 0);
    if (!Number.isSafeInteger(bet) || bet < 0 || bet > rules.maxBet) fail('Valor de aposta inválido.');
    const mode = payload.mode === 'balanced' ? 'balanced' : payload.mode === 'normal' || payload.mode === undefined ? 'normal' : null;
    if (!mode) fail('Modo de Arena inválido.');
    game().teamFromState(player.state);
    const pending = sent.filter(c => !isExpired(c, base.now));
    if (pending.length >= rules.maxOutgoingPending) fail(`Você já tem ${rules.maxOutgoingPending} desafios aguardando resposta.`);
    if (player.state.profile.coins < bet) fail('Moedas insuficientes para esta aposta.');

    const state = game().clone(player.state);
    state.profile.coins -= bet;
    const now = new Date(base.now);
    const challenge = {
      id: base.uuid(),
      challenger_id: userId,
      opponent_id: opponent.user_id,
      challenger_name: player.profile.display_name,
      opponent_name: opponent.display_name,
      status: 'pending',
      bet,
      mode,
      created_at: now.toISOString(),
      expires_at: new Date(base.now + rules.challengeExpiresDays * 86400000).toISOString(),
      resolved_at: null,
      winner_id: null,
      result: null
    };
    remember(state, base, { challengeId: challenge.id });
    await store.commit({
      states: [stateChange(userId, player, state)],
      activity: [{ userId, title: 'Desafio enviado', detail: `${opponent.display_name} (@${opponent.username}) · aposta ${bet} moedas` }],
      challenge: { insert: challenge }
    });
    base.notify?.({ userId: opponent.user_id, kind: 'incoming', challenge });
    return response(state, player.version + 1, { challengeId: challenge.id });
  }

  async function answerChallenge(store, userId, payload, base, answer) {
    const challenge = await store.getChallenge(String(payload.challengeId || ''));
    if (!challenge) fail('Desafio não encontrado.');
    if (challenge.status !== 'pending') fail('Este desafio já foi encerrado.');
    const isChallenger = challenge.challenger_id === userId;
    const isOpponent = challenge.opponent_id === userId;
    if (answer === 'cancel' && !isChallenger) fail('Apenas quem desafiou pode cancelar.', 'forbidden', 403);
    if (answer !== 'cancel' && !isOpponent) fail('Este desafio não é para você.', 'forbidden', 403);

    if (answer === 'cancel' || answer === 'decline' || isExpired(challenge, base.now)) {
      const status = answer === 'cancel' ? 'cancelled' : answer === 'decline' ? 'declined' : 'expired';
      await closeWithRefund(store, challenge, status, base, [{
        userId,
        title: status === 'cancelled' ? 'Desafio cancelado' : status === 'declined' ? 'Desafio recusado' : 'Desafio expirado',
        detail: `${challenge.challenger_name} × ${challenge.opponent_name}`
      }]);
      if (status === 'expired' && answer === 'accept') fail('Este desafio expirou. A aposta foi devolvida a quem desafiou.', 'expired', 409);
      if (status === 'declined' && challenge.challenger_id) base.notify?.({ userId: challenge.challenger_id, kind: 'declined', challenge });
      const player = await store.getPlayer(userId);
      return response(player?.state ?? null, player?.version ?? null, { status });
    }

    return acceptChallenge(store, userId, challenge, base);
  }

  async function acceptChallenge(store, userId, challenge, base) {
    const rules = economy().battle;
    const challenger = challenge.challenger_id ? await store.getPlayer(challenge.challenger_id) : null;
    const opponent = await requirePlayer(store, userId);
    if (!challenger) {
      await closeWithRefund(store, challenge, 'cancelled', base);
      fail('A conta de quem desafiou não existe mais.');
    }
    if (opponent.state.profile.coins < challenge.bet) fail('Moedas insuficientes para aceitar esta aposta.');
    let opponentTeam = game().teamFromState(opponent.state);
    let challengerTeam;
    try {
      challengerTeam = game().teamFromState(challenger.state);
    } catch {
      await closeWithRefund(store, challenge, 'cancelled', base);
      fail('A equipe de quem desafiou não pode mais batalhar (faltam monstros ativos ou há espécies repetidas). O desafio foi cancelado e a aposta devolvida.');
    }

    [challengerTeam, opponentTeam] = game().evenTeams(challengerTeam, opponentTeam);
    const seed = base.randomInt(0xffffffff);
    const battle = root.MonCardsEngine.simulateBattle(
      { mode: challenge.mode, teams: [challengerTeam, opponentTeam] }, base.catalogs, seed
    );
    const winnerId = battle.winner === 0 ? challenge.challenger_id : battle.winner === 1 ? userId : null;
    const challengerState = game().clone(challenger.state);
    const opponentState = game().clone(opponent.state);
    opponentState.profile.coins -= challenge.bet;
    if (winnerId === challenge.challenger_id) challengerState.profile.coins += challenge.bet * 2;
    else if (winnerId === userId) opponentState.profile.coins += challenge.bet * 2;
    else {
      challengerState.profile.coins += challenge.bet;
      opponentState.profile.coins += challenge.bet;
    }
    challengerState.profile.medals += winnerId === challenge.challenger_id ? rules.medalsForWinner : rules.medalsForOthers;
    opponentState.profile.medals += winnerId === userId ? rules.medalsForWinner : rules.medalsForOthers;

    const outcome = id => winnerId === null ? 'empate' : winnerId === id ? 'vitória' : 'derrota';
    const detail = `${challenge.challenger_name} × ${challenge.opponent_name} · aposta ${challenge.bet} moedas`;
    const result = {
      ...battle,
      teamsInput: [challengerTeam, opponentTeam],
      players: [
        { side: 0, userId: challenge.challenger_id, name: challenge.challenger_name },
        { side: 1, userId, name: challenge.opponent_name }
      ]
    };
    remember(opponentState, base, { challengeId: challenge.id, winnerId });
    await store.commit({
      states: [
        stateChange(challenge.challenger_id, challenger, challengerState),
        stateChange(userId, opponent, opponentState)
      ],
      activity: [
        { userId: challenge.challenger_id, title: `Batalha: ${outcome(challenge.challenger_id)}`, detail },
        { userId, title: `Batalha: ${outcome(userId)}`, detail }
      ],
      challenge: {
        update: {
          id: challenge.id,
          expectedStatus: 'pending',
          fields: { status: 'completed', resolved_at: new Date(base.now).toISOString(), winner_id: winnerId, result }
        }
      }
    });
    base.notify?.({ userId: challenge.challenger_id, kind: 'result', challenge });
    return response(opponentState, opponent.version + 1, { challengeId: challenge.id, winnerId });
  }

  // ---------- batalha ranqueada ----------

  // Personagens do jogo que podem ser o adversário: do mais próximo em troféus ao mais distante.
  // Não têm conta nem lugar no ranking; em state.ranked.lastOpponent ficam como "character:<id>".
  function charactersFor(catalogs, trophies) {
    const distance = character => Math.abs(character.trophies - trophies);
    return [...(catalogs.characters || [])].sort((a, b) => distance(a) - distance(b))
      .map(character => ({ id: `character:${character.id}`, character, near: distance(character) <= economy().ranked.characterRange }));
  }

  // O servidor escolhe o adversário (troféus parecidos) e luta contra a equipe ativa dele, sem
  // aceite e sem aposta. Só o estado de quem jogou muda: ser atacado não tira troféus.
  async function rankedBattle(store, userId, payload, base) {
    const ranking = root.MonCardsRanking;
    const player = await requirePlayer(store, userId);
    const state = game().clone(player.state);
    game().resetDaily(state, makeContext(base, state.timeZone));
    if (state.activeStudySession) fail('Termine a sessão de estudo antes de batalhar.');
    const team = game().teamFromState(state);
    const { studyMinutesPerExtra } = economy().ranked;
    if (!ranking.quota(state.daily).left) {
      fail(`Você já usou as batalhas ranqueadas de hoje. Cada ${studyMinutesPerExtra} minutos de estudo geral dão mais uma, até o limite diário de estudo.`);
    }

    const season = ranking.seasonOf(base.now);
    const mine = ranking.current(state.ranked, season);
    const found = await store.rankedOpponents(userId, { season, trophies: mine.trophies, limit: 12, minTeam: economy().battle.minTeam });
    // Sorteia entre os três jogadores mais próximos e os personagens de força parecida, e evita
    // repetir o último adversário. Os personagens distantes só entram se não houver mais ninguém.
    const people = found.map(id => ({ id }));
    const characters = charactersFor(base.catalogs, mine.trophies);
    const isNew = option => option.id !== mine.lastOpponent;
    const others = people.filter(isNew);
    const nearest = [...others.slice(0, 3), ...characters.filter(option => option.near && isNew(option))];
    const order = [];
    while (nearest.length) order.push(nearest.splice(base.randomInt(nearest.length), 1)[0]);
    order.push(...others.slice(3), ...characters.filter(option => !option.near && isNew(option)), ...[...people, ...characters].filter(option => !isNew(option)));

    let opponent = null;
    let opponentTeam = null;
    for (const { id, character } of order) {
      if (character) {
        opponentTeam = game().clone(character.team);
        opponent = { id, character, name: character.name, trophies: character.trophies };
        break;
      }
      const candidate = await store.getPlayer(id);
      if (!candidate) continue;
      try { opponentTeam = game().teamFromState(candidate.state); } catch { continue; } // equipe incompleta ou repetida
      opponent = {
        id,
        name: candidate.profile.display_name,
        username: candidate.profile.username,
        trophies: ranking.current(candidate.state.ranked, season).trophies
      };
      break;
    }
    if (!opponent) fail('Ainda não há outro jogador com a equipe completa para enfrentar. Tente mais tarde.');

    const battleInput = { mode: 'normal', teams: game().evenTeams(team, opponentTeam) };
    const battle = root.MonCardsEngine.simulateBattle(battleInput, base.catalogs, base.randomInt(0xffffffff));
    const outcome = battle.winner === 0 ? 'win' : battle.winner === 1 ? 'loss' : 'draw';
    const theirs = opponent.trophies;
    const { ranked, change } = ranking.applyResult(mine, outcome, theirs, opponent.id);
    state.ranked = ranked;
    state.daily.rankedUsed = ranking.quota(state.daily).used + 1;
    game().logDay(state, makeContext(base, state.timeZone), 'battles', 1);

    const names = [player.profile.display_name, opponent.name];
    const signed = change > 0 ? `+${change}` : String(change);
    const result = {
      outcome,
      change,
      trophies: ranked.trophies,
      opponent: { name: names[1], username: opponent.username || null, trophies: theirs, ...(opponent.character ? { character: opponent.character.id } : {}) },
      battle: { ...battle, players: names.map((name, side) => ({ side, name })) }
    };
    remember(state, base, result, battleInput);
    await store.commit({
      states: [stateChange(userId, player, state)],
      activity: [{
        userId,
        title: `Batalha ranqueada: ${{ win: 'vitória', loss: 'derrota', draw: 'empate' }[outcome]}`,
        detail: `${names[0]} × ${names[1]} · ${signed} troféus (total ${ranked.trophies})`
      }],
      ranking: { userId, fields: ranking.rowFor(ranked) }
    });
    // O replay volta na resposta e não fica guardado no banco.
    return response(state, player.version + 1, result);
  }

  // ---------- notificações ----------

  async function subscribePush(store, userId, payload) {
    const player = await requirePlayer(store, userId);
    if (!root.MonCardsNotifications.validSubscription(payload)) fail('Este navegador usa um serviço de notificações que o MonCards não reconhece.');
    const { endpoint, p256dh, auth } = payload;
    await store.savePushSubscription({ userId, endpoint, p256dh, auth });
    return response(player.state, player.version, { subscribed: true });
  }

  // ---------- amigos ----------

  const linkWith = (links, userId, otherId) => links.find(link =>
    (link.requester_id === userId && link.addressee_id === otherId) || (link.requester_id === otherId && link.addressee_id === userId));

  async function acceptFriend(store, player, userId, other, link, base) {
    const { max } = economy().friends;
    const total = async id => (await store.listFriendships(id)).filter(item => item.status === 'accepted').length;
    if (await total(userId) >= max) fail(`Você já tem ${max} amigos, o máximo permitido.`);
    if (await total(other.user_id) >= max) fail('Este jogador já tem o máximo de amigos.');
    await store.answerFriendship(other.user_id, userId, { from: link.status, status: 'accepted' });
    await store.commit({
      states: [],
      activity: [
        { userId, title: 'Nova amizade', detail: `${other.display_name} (@${other.username})` },
        { userId: other.user_id, title: 'Nova amizade', detail: `${player.profile.display_name} (@${player.profile.username})` }
      ]
    });
    base.notify?.({ userId: other.user_id, kind: 'friend-accepted', friend: { id: userId, name: player.profile.display_name } });
    return response(player.state, player.version, { status: 'accepted', name: other.display_name });
  }

  async function requestFriend(store, userId, payload, base) {
    const player = await requirePlayer(store, userId);
    // Pelo nome de usuário (formulário, link e ranking) ou pelo id (adversário de um desafio).
    const other = payload.userId ? (await store.getPlayer(String(payload.userId)))?.profile
      : await store.getProfileByUsername(cleanUsername(String(payload.username ?? '').trim().replace(/^@/, '')));
    if (!other) fail('Jogador não encontrado.');
    if (other.user_id === userId) fail('Este é o seu próprio nome de usuário.');
    const links = await store.listFriendships(userId);
    const link = linkWith(links, userId, other.user_id);
    if (link?.status === 'accepted') fail('Vocês já são amigos.');
    // A outra pessoa já tinha convidado: vira amizade.
    if (link?.status === 'pending' && link.requester_id === other.user_id) return acceptFriend(store, player, userId, other, link, base);
    if (link?.status === 'pending') fail('Você já enviou um convite para este jogador.');
    const { max, maxPending } = economy().friends;
    if (links.filter(item => item.status === 'accepted').length >= max) fail(`Você já tem ${max} amigos, o máximo permitido.`);
    if (links.filter(item => item.status === 'pending' && item.requester_id === userId).length >= maxPending) fail(`Você já tem ${maxPending} convites aguardando resposta.`);
    // Convite recusado antes de 29/12/2026, quando a recusa ficava guardada: não impede um convite novo.
    if (link) await store.deleteFriendship(userId, other.user_id);
    await store.addFriendship(userId, other.user_id);
    base.notify?.({ userId: other.user_id, kind: 'friend-request', friend: { id: userId, name: player.profile.display_name } });
    return response(player.state, player.version, { status: 'pending', name: other.display_name });
  }

  // answer: 'accept' | 'decline' (convite recebido), 'cancel' (convite enviado) | 'remove' (amizade)
  async function answerFriend(store, userId, payload, base, answer) {
    const player = await requirePlayer(store, userId);
    const otherId = String(payload.userId || '');
    const link = linkWith(await store.listFriendships(userId), userId, otherId);
    if (answer === 'remove') {
      if (link?.status !== 'accepted') fail('Vocês não são mais amigos.');
    } else if (link?.status !== 'pending' || (link.requester_id === userId) !== (answer === 'cancel')) fail('Este convite não existe mais.');
    if (answer === 'accept') {
      const other = await store.getPlayer(otherId);
      if (!other) fail('Jogador não encontrado.');
      return acceptFriend(store, player, userId, other.profile, link, base);
    }
    // Recusar também só apaga o convite: a pessoa pode convidar de novo (decisão do dono).
    await store.deleteFriendship(userId, otherId);
    return response(player.state, player.version, { status: answer });
  }

  // ---------- ações do servidor ----------

  const serverActions = {
    async 'player.bootstrap'(store, userId, payload, base) {
      const existing = await store.getPlayer(userId);
      if (existing) return response(existing.state, existing.version, { created: false });
      const username = cleanUsername(payload.username);
      const displayName = cleanDisplayName(payload.displayName || username);
      const timeZone = validTimeZone(payload.timeZone) ? payload.timeZone : 'UTC';
      const state = game().createInitialState(makeContext(base, timeZone), { timeZone });
      await store.createPlayer({ userId, username, displayName, state });
      await store.commit({ states: [], activity: [{ userId, title: 'Perfil criado', detail: `@${username}` }] });
      return response(state, 1, { created: true });
    },

    async 'player.rename'(store, userId, payload) {
      const player = await requirePlayer(store, userId);
      const displayName = cleanDisplayName(payload.displayName);
      await store.commit({ states: [], activity: [], profile: { userId, fields: { display_name: displayName } } });
      return response(player.state, player.version, { displayName });
    },

    async 'flashcard.review'(store, userId, payload, base) {
      const player = await requirePlayer(store, userId);
      const found = await store.getFlashcard(userId, String(payload.cardId || ''));
      if (!found) fail('Cartão não encontrado.');
      const schedule = game().scheduleReview(found.card, payload.rating, base.now);
      const events = [];
      let reward = { status: 'not-language' };
      // Toda revisão conta no registro do dia (missões); por isso o estado é gravado sempre.
      const state = game().clone(player.state);
      const ctx = makeContext(base, state.timeZone);
      game().resetDaily(state, ctx);
      game().logDay(state, ctx, 'reviews', 1);
      // A categoria é texto do jogador: "idioma" ou " Idioma " também valem.
      if (String(found.deck.category || '').trim().toLocaleLowerCase('pt-BR') === 'idioma') {
        reward = game().rewardLanguageWord(state, found.card.front, ctx, events);
      }
      events.push({ title: 'Flashcard revisado', detail: `${found.card.front} · ${payload.rating} · próxima revisão em ${schedule.interval} dia(s)` });
      remember(state, base, { schedule, reward });
      await store.commit({
        states: [stateChange(userId, player, state)],
        activity: activityFor(userId, events),
        flashcard: { id: found.card.id, userId, fields: schedule }
      });
      return response(state, player.version + 1, { schedule, reward });
    },

    // Prêmios das missões concluídas (Brilhos, moedas e baú). As batalhas entre jogadores só são lidas se alguma missão precisar.
    async 'missions.claim'(store, userId, payload, base) {
      const player = await requirePlayer(store, userId);
      const state = game().clone(player.state);
      const ctx = makeContext(base, state.timeZone);
      game().resetDaily(state, ctx);
      const open = root.MonCardsMissions.openMissions(base.catalogs.missions, state, ctx.today, economy().brilhos.missionClaimDays);
      const challenges = open.some(mission => mission.metric === 'battles')
        ? (await Promise.all(['challenger', 'opponent'].map(role => store.listChallenges(userId, { status: 'completed', role })))).flat()
        : [];
      const events = [];
      const result = game().claimMissions(state, {
        ...ctx, userId, challenges, dateOf: iso => localDate(Date.parse(iso), state.timeZone)
      }, events);
      if (!result.missions) return response(player.state, player.version, result);
      remember(state, base, result);
      await store.commit({ states: [stateChange(userId, player, state)], activity: activityFor(userId, events) });
      return response(state, player.version + 1, result);
    },

    'ranked.battle': rankedBattle,

    async 'push.key'(store, userId) {
      const player = await requirePlayer(store, userId);
      return response(player.state, player.version, { publicKey: await store.pushPublicKey() });
    },
    'push.subscribe': subscribePush,
    async 'push.unsubscribe'(store, userId, payload) {
      const player = await requirePlayer(store, userId);
      await store.deletePushSubscription(userId, String(payload.endpoint || ''));
      return response(player.state, player.version, { subscribed: false });
    },

    'friend.request': requestFriend,
    'friend.accept': (store, userId, payload, base) => answerFriend(store, userId, payload, base, 'accept'),
    'friend.decline': (store, userId, payload, base) => answerFriend(store, userId, payload, base, 'decline'),
    'friend.cancel': (store, userId, payload, base) => answerFriend(store, userId, payload, base, 'cancel'),
    'friend.remove': (store, userId, payload, base) => answerFriend(store, userId, payload, base, 'remove'),

    'challenge.create': createChallenge,
    'challenge.accept': (store, userId, payload, base) => answerChallenge(store, userId, payload, base, 'accept'),
    'challenge.decline': (store, userId, payload, base) => answerChallenge(store, userId, payload, base, 'decline'),
    'challenge.cancel': (store, userId, payload, base) => answerChallenge(store, userId, payload, base, 'cancel'),

    async 'account.delete'(store, userId, payload, base) {
      if (payload.confirm !== 'EXCLUIR') fail('Confirmação inválida.');
      for (const challenge of await store.listChallenges(userId, { status: 'pending', role: 'opponent' })) {
        await closeWithRefund(store, challenge, 'declined', base);
      }
      for (const challenge of await store.listChallenges(userId, { status: 'pending', role: 'challenger' })) {
        await store.commit({ states: [], activity: [], challenge: { update: { id: challenge.id, expectedStatus: 'pending', fields: { status: 'cancelled', resolved_at: new Date(base.now).toISOString() } } } });
      }
      await store.deleteUser(userId);
      return { state: null, version: null, result: { deleted: true } };
    }
  };

  // Estudo encerrado sem conexão (payload.late): o aviso chega depois, às vezes no dia seguinte. Vale o momento em
  // que a sessão terminou, para o estudo contar no dia certo, a não ser que um dia novo já tenha começado no jogo.
  function momentOf(state, action, payload, base) {
    if (action !== 'study.finish' || payload.late !== true) return base;
    const ended = Date.parse(state.activeStudySession?.startedAt) + Number(payload.minutes) * 60000;
    if (!(ended < base.now) || localDate(ended, state.timeZone) < String(state.daily?.date || '')) return base;
    return { ...base, now: ended };
  }

  async function runPlayerAction(store, userId, action, payload, base) {
    const player = await requirePlayer(store, userId);
    const ctx = makeContext(momentOf(player.state, action, payload, base), player.state.timeZone);
    const { state, events, result } = game().applyAction(player.state, action, payload, ctx);
    remember(state, base, result);
    await store.commit({ states: [stateChange(userId, player, state)], activity: activityFor(userId, events) });
    return response(state, player.version + 1, result);
  }

  // Lê os jogadores já com os ids antigos convertidos (MonCardsGame.upgradeState). O estado
  // convertido é gravado no próximo commit, junto com a ação.
  function withStateUpgrade(store, catalogs) {
    return Object.assign(Object.create(store), {
      async getPlayer(userId) {
        const player = await store.getPlayer(userId);
        if (player && player.state) return { ...player, state: game().upgradeState(player.state, catalogs) };
        return player;
      }
    });
  }

  const REQUEST_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

  // base: { now, catalogs, random(), randomInt(n), uuid(), notify?(event), requestId? }
  // notify recebe { userId, kind: 'incoming' | 'result' | 'declined', challenge } ou
  // { userId, kind: 'friend-request' | 'friend-accepted', friend: { id, name } }, depois de gravar.
  async function handleAction(rawStore, userId, action, payload, base, { attempts = 3 } = {}) {
    const store = withStateUpgrade(rawStore, base && base.catalogs);
    if (typeof userId !== 'string' || !userId) fail('Sessão inválida.', 'unauthorized', 401);
    if (typeof action !== 'string') fail('Ação inválida.');
    const handler = serverActions[action] ||
      (game().actionNames.includes(action) ? (s, u, p, b) => runPlayerAction(s, u, action, p, b) : null);
    if (!handler) fail('Ação desconhecida.');
    const requestId = REQUEST_ID.test(base.requestId) ? base.requestId : null;
    for (let attempt = 1; ; attempt++) {
      try {
        let current = store;
        if (requestId) {
          const player = await store.getPlayer(userId);
          if (player?.state?.lastRequest?.id === requestId) return answerAgain(player, base);
          // A primeira leitura da ação aproveita esta, sem outra ida ao banco.
          let fresh = true;
          current = Object.assign(Object.create(store), {
            getPlayer(id) {
              if (id !== userId || !fresh) return store.getPlayer(id);
              fresh = false;
              return Promise.resolve(player);
            }
          });
        }
        return await handler(current, userId, payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}, { ...base, requestId });
      } catch (error) {
        if (error?.code === 'conflict' && attempt < attempts) continue;
        if (error?.code === 'conflict') throw new ServerError('Seus dados mudaram em outra janela. Tente novamente.', 'conflict', 409);
        if (error?.code === 'username_taken') throw new ServerError('Este nome de usuário já está em uso.', 'username_taken', 409);
        if (error instanceof ServerError) throw error;
        if (error?.name === 'GameError' || error?.name === 'Error') throw new ServerError(error.message, error.code || 'invalid', 400);
        throw error;
      }
    }
  }

  const api = { ServerError, handleAction, localDate, previousDate, validTimeZone, makeContext, serverActionNames: Object.keys(serverActions) };
  root.MonCardsServer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
