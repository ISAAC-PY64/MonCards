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
  //   commit({ states, activity, challenge, flashcard, profile }) -> void (erro code 'conflict')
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
    await store.commit({
      states: [stateChange(userId, player, state)],
      activity: [{ userId, title: 'Desafio enviado', detail: `${opponent.display_name} (@${opponent.username}) · aposta ${bet} moedas` }],
      challenge: { insert: challenge }
    });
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
    const opponentTeam = game().teamFromState(opponent.state);
    let challengerTeam;
    try {
      challengerTeam = game().teamFromState(challenger.state);
    } catch {
      await closeWithRefund(store, challenge, 'cancelled', base);
      fail('A equipe de quem desafiou não pode mais batalhar (precisa de três monstros ativos de espécies diferentes). O desafio foi cancelado e a aposta devolvida.');
    }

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
    return response(opponentState, opponent.version + 1, { challengeId: challenge.id, winnerId });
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
      await store.commit({
        states: [stateChange(userId, player, state)],
        activity: activityFor(userId, events),
        flashcard: { id: found.card.id, userId, fields: schedule }
      });
      return response(state, player.version + 1, { schedule, reward });
    },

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

  async function runPlayerAction(store, userId, action, payload, base) {
    const player = await requirePlayer(store, userId);
    const ctx = makeContext(base, player.state.timeZone);
    const { state, events, result } = game().applyAction(player.state, action, payload, ctx);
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

  // base: { now, catalogs, random(), randomInt(n), uuid() }
  async function handleAction(rawStore, userId, action, payload, base, { attempts = 3 } = {}) {
    const store = withStateUpgrade(rawStore, base && base.catalogs);
    if (typeof userId !== 'string' || !userId) fail('Sessão inválida.', 'unauthorized', 401);
    if (typeof action !== 'string') fail('Ação inválida.');
    const handler = serverActions[action] ||
      (game().actionNames.includes(action) ? (s, u, p, b) => runPlayerAction(s, u, action, p, b) : null);
    if (!handler) fail('Ação desconhecida.');
    for (let attempt = 1; ; attempt++) {
      try {
        return await handler(store, userId, payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}, base);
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
