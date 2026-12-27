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
(function (root) {
  'use strict';

  const N = root.MC2Numbers || require('./numbers.js');
  const G = root.MC2Game || require('./game.js');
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
  function personView(row, base, friend) {
    const { username, displayName, state } = row;
    const view = { username, displayName, started: Boolean(state?.starter) };
    if (!view.started) return view;
    const days = G.daysIn(base.now, state.timeZone);
    const profile = G.profileOf(state);
    Object.assign(view, {
      profile: { ...profile, level: Math.max(1, ...state.monsters.filter(monster => monster.id === profile.monster).map(monster => monster.level)) },
      streak: G.streakNow(state, days), level: G.playerLevel(state.xp),
      stop: Math.max(0, ...Object.entries(state.stops).filter(([, item]) => item.done).map(([id]) => Number(id))),
      platinums: Object.values(state.stops).filter(item => item.platinum).length, focus50: state.totalMinutes >= 3000
    });
    if (friend) Object.assign(view, { streakDays: state.streak, totalMinutes: state.totalMinutes, weekMinutes: G.minutesThisWeek(state, days.today), todayMinutes: G.minutesToday(state, days.today) });
    return view;
  }

  const otherOf = (link, userId) => (link.requester_id === userId ? link.addressee_id : link.requester_id);
  const friendIds = (links, userId) => links.filter(link => link.status === 'accepted').map(link => otherOf(link, userId));

  async function socialView(store, userId, ctx, base) {
    const since = ctx.yesterday;
    const [links, cheers, duels] = await Promise.all([store.friendships(userId), store.cheers(userId, since), store.duels(userId)]);
    const shown = links.filter(link => link.status === 'accepted' || link.status === 'pending');
    const rows = new Map((await store.people([userId, ...shown.map(link => otherOf(link, userId))])).map(row => [row.userId, row]));
    const me = rows.get(userId);
    const views = (filter, friend) => shown.filter(filter).map(link => rows.get(otherOf(link, userId))).filter(Boolean).map(row => ({ userId: row.userId, ...personView(row, base, friend) }));
    const nameOf = id => rows.get(id)?.username;
    const friends = new Set(friendIds(links, userId));
    const score = {};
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
      duels: score
    };
  }

  async function findFriend(store, userId, username) {
    const other = await store.personByUsername(String(username || ''));
    if (!other || !friendIds(await store.friendships(userId), userId).includes(other.userId)) fail('Vocês precisam ser amigos.');
    const [row] = await store.people([other.userId]);
    if (!row?.state?.starter) fail('Esta pessoa ainda não começou o MonCards2.');
    return row;
  }

  // Ações que envolvem outra pessoa: não mudam o estado de quem joga.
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
      return { person: {
        userId: row.userId, ...personView(row, base, friend), friendCount: theirFriends.length,
        relation: friend ? 'friend' : !link ? 'none' : link.requester_id === userId ? 'sent' : 'incoming',
        friends: rows.filter(item => item !== row).map(item => ({ ...personView(item, base, false), me: item.userId === userId }))
      } };
    },

    async 'friend.cheer'(store, userId, { username, cheer }, player, ctx) {
      if (!N.cheers.some(item => item.id === cheer)) fail('Mensagem desconhecida.');
      const other = await findFriend(store, userId, username);
      try { await store.addCheer({ from: userId, to: other.userId, day: ctx.today, cheer }); } catch (error) {
        if (error.code === 'conflict') fail('Você já torceu por esta pessoa hoje.');
        throw error;
      }
      return { result: {} };
    },

    // Duelo entre amigos: grátis e sem prêmio; só conta no placar entre os dois.
    async 'friend.duel'(store, userId, { username }, player, ctx) {
      const other = await findFriend(store, userId, username);
      const duel = G.duel(player.state, other.state, ctx);
      if (duel.battle.winner !== null) await store.addDuel(duel.won ? userId : other.userId, duel.won ? other.userId : userId);
      const row = (await store.duels(userId)).find(item => [item.low_id, item.high_id].includes(other.userId));
      const low = row?.low_id === userId;
      return { result: { ...duel, score: { wins: (low ? row?.low_wins : row?.high_wins) || 0, losses: (low ? row?.high_wins : row?.low_wins) || 0 } } };
    }
  };

  async function attempt(store, userId, action, payload, base) {
    let player = await store.getState(userId);
    if (action === 'load') {
      const timeZone = validTimeZone(payload.timeZone) ? payload.timeZone : 'UTC';
      if (!player) {
        const state = { ...G.createState(makeContext(base, timeZone)), timeZone, timeZoneChangedAt: base.now };
        await store.createState(userId, state);
        player = { state, version: 1 };
      } else {
        const state = G.upgradeState(player.state);
        // Viagem: o fuso muda no máximo a cada 3 dias, para ninguém ganhar um dia a mais.
        if (state.timeZone !== timeZone && validTimeZone(payload.timeZone) && base.now - (state.timeZoneChangedAt || 0) >= TIME_ZONE_DAYS * 86400000) {
          Object.assign(state, { timeZone, timeZoneChangedAt: base.now });
          await store.saveState(userId, state, player.version);
          player.version++;
        }
        player.state = state;
      }
      const ctx = makeContext(base, player.state.timeZone);
      return { state: player.state, social: await socialView(store, userId, ctx, base) };
    }
    if (!player) fail('Abra o MonCards2 de novo para começar.', 'no_state');
    player.state = G.upgradeState(player.state);
    const ctx = makeContext(base, player.state.timeZone);
    if (Object.hasOwn(socialActions, action)) return { state: player.state, ...await socialActions[action](store, userId, payload, player, ctx, base) };
    const { state, result } = G.applyAction(player.state, action, payload, ctx);
    await store.saveState(userId, state, player.version);
    return { state, result };
  }

  async function handleAction(store, userId, action, payload, base) {
    if (typeof action !== 'string' || action.length > 40) fail('Ação desconhecida.');
    const data = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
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
