(function (root) {
  'use strict';

  // Store em memória com a mesma semântica do banco (supabase/migrations):
  // versões por jogador, commit atômico e erro 'conflict' quando a versão mudou.
  // Usado nos testes e no modo local de desenvolvimento.

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const codeError = (message, code) => Object.assign(new Error(message), { code });

  function createMemoryStore(initial = {}) {
    const db = {
      profiles: initial.profiles || {},       // userId -> { user_id, username, display_name, created_at }
      states: initial.states || {},           // userId -> { state, version }
      challenges: initial.challenges || {},   // id -> challenge
      decks: initial.decks || {},             // id -> deck
      flashcards: initial.flashcards || {},   // id -> flashcard
      ranking: initial.ranking || {},         // userId -> linha de public.ranking
      pushSubscriptions: initial.pushSubscriptions || {}, // endpoint -> { user_id, endpoint, p256dh, auth }
      friendships: initial.friendships || {}, // 'quem convidou|convidado' -> linha de public.friendships
      activity: initial.activity || [],       // { user_id, title, detail, created_at }
      users: initial.users || {}              // somente modo local: userId -> { email, password }
    };

    const store = {
      db,
      async getPlayer(userId) {
        const profile = db.profiles[userId];
        const saved = db.states[userId];
        if (!profile || !saved) return null;
        return { profile: clone(profile), state: clone(saved.state), version: saved.version };
      },
      async getProfileByUsername(username) {
        return clone(Object.values(db.profiles).find(profile => profile.username === username) || null);
      },
      async getChallenge(id) {
        return clone(db.challenges[id] || null);
      },
      async listChallenges(userId, { status, role }) {
        return clone(Object.values(db.challenges).filter(challenge =>
          (!status || challenge.status === status) &&
          (role === 'challenger' ? challenge.challenger_id === userId
            : role === 'opponent' ? challenge.opponent_id === userId
              : challenge.challenger_id === userId || challenge.opponent_id === userId)));
      },
      async getFlashcard(userId, cardId) {
        const card = db.flashcards[cardId];
        if (!card || card.user_id !== userId) return null;
        const deck = db.decks[card.deck_id];
        if (!deck || deck.user_id !== userId) return null;
        return { card: clone(card), deck: clone(deck) };
      },
      async createPlayer({ userId, username, displayName, state }) {
        if (Object.values(db.profiles).some(profile => profile.username === username)) {
          throw codeError('username taken', 'username_taken');
        }
        if (db.profiles[userId]) throw codeError('profile exists', 'conflict');
        db.profiles[userId] = { user_id: userId, username, display_name: displayName, created_at: new Date().toISOString() };
        db.states[userId] = { state: clone(state), version: 1 };
      },
      async commit({ states = [], activity = [], challenge = null, flashcard = null, profile = null, ranking = null }) {
        // Valida tudo antes de alterar qualquer coisa (atomicidade).
        for (const change of states) {
          if (db.states[change.userId]?.version !== change.expectedVersion) throw codeError('version conflict', 'conflict');
        }
        if (challenge?.update) {
          const row = db.challenges[challenge.update.id];
          if (!row || row.status !== challenge.update.expectedStatus) throw codeError('challenge conflict', 'conflict');
        }
        if (challenge?.insert && db.challenges[challenge.insert.id]) throw codeError('challenge exists', 'conflict');
        if (flashcard && db.flashcards[flashcard.id]?.user_id !== flashcard.userId) throw codeError('flashcard missing', 'conflict');

        for (const change of states) {
          db.states[change.userId] = { state: clone(change.state), version: change.expectedVersion + 1 };
        }
        const createdAt = new Date().toISOString();
        for (const entry of activity) {
          db.activity.unshift({ user_id: entry.userId, title: entry.title, detail: entry.detail || '', created_at: createdAt });
        }
        db.activity = db.activity.slice(0, 5000);
        if (challenge?.insert) db.challenges[challenge.insert.id] = clone(challenge.insert);
        if (challenge?.update) Object.assign(db.challenges[challenge.update.id], clone(challenge.update.fields));
        if (flashcard) Object.assign(db.flashcards[flashcard.id], clone(flashcard.fields));
        if (profile) Object.assign(db.profiles[profile.userId], clone(profile.fields));
        if (ranking) db.ranking[ranking.userId] = { user_id: ranking.userId, ...clone(ranking.fields), updated_at: createdAt };
      },
      // Mesma ordem de public.ranked_opponents.
      async rankedOpponents(userId, { trophies, limit, minTeam = 3 }) {
        const distance = id => Math.abs((db.ranking[id]?.trophies || 0) - trophies);
        return Object.keys(db.states)
          .filter(id => id !== userId && db.profiles[id] && (count => count >= minTeam && count <= 3)((db.states[id].state.monsters || []).filter(monster => monster.active).length))
          .sort((a, b) => distance(a) - distance(b))
          .slice(0, limit);
      },
      async listFriendships(userId) {
        return clone(Object.values(db.friendships).filter(link => link.requester_id === userId || link.addressee_id === userId));
      },
      async addFriendship(requesterId, addresseeId) {
        if (db.friendships[`${requesterId}|${addresseeId}`] || db.friendships[`${addresseeId}|${requesterId}`]) throw codeError('friendship exists', 'conflict');
        db.friendships[`${requesterId}|${addresseeId}`] = { requester_id: requesterId, addressee_id: addresseeId, status: 'pending', created_at: new Date().toISOString(), answered_at: null };
      },
      async answerFriendship(requesterId, addresseeId, { from, status }) {
        const link = db.friendships[`${requesterId}|${addresseeId}`];
        if (link?.status !== from) throw codeError('friendship conflict', 'conflict');
        Object.assign(link, { status, answered_at: new Date().toISOString() });
      },
      async deleteFriendship(userId, otherId) {
        delete db.friendships[`${userId}|${otherId}`];
        delete db.friendships[`${otherId}|${userId}`];
      },
      // Mesmo resultado de public.my_friends().
      async myFriends(userId) {
        const wins = (winner, other) => Object.values(db.challenges).filter(row => row.status === 'completed' && row.winner_id === winner &&
          [row.challenger_id, row.opponent_id].includes(userId) && [row.challenger_id, row.opponent_id].includes(other)).length;
        return clone(Object.values(db.friendships)
          .filter(link => link.status !== 'declined' && (link.requester_id === userId || link.addressee_id === userId))
          .map(link => {
            const incoming = link.addressee_id === userId;
            const id = incoming ? link.requester_id : link.addressee_id;
            const { username, display_name } = db.profiles[id];
            const friend = link.status === 'accepted';
            const rank = db.ranking[id];
            const state = db.states[id].state;
            return {
              user_id: id, username, display_name, status: link.status, incoming, since: link.answered_at || link.created_at,
              ranking: friend && rank ? { season: rank.season, trophies: rank.trophies, best: rank.best_trophies, wins: rank.wins } : null,
              streak: friend ? { count: state.streak?.count, lastDate: state.streak?.lastDate } : null,
              wins: friend ? wins(userId, id) : null,
              losses: friend ? wins(id, id) : null
            };
          })
          .sort((a, b) => a.display_name.localeCompare(b.display_name)));
      },
      async pushPublicKey() {
        return null;
      },
      async savePushSubscription({ userId, endpoint, p256dh, auth }) {
        db.pushSubscriptions[endpoint] = { user_id: userId, endpoint, p256dh, auth };
      },
      async deletePushSubscription(userId, endpoint) {
        if (db.pushSubscriptions[endpoint]?.user_id === userId) delete db.pushSubscriptions[endpoint];
      },
      async deleteUser(userId) {
        delete db.profiles[userId];
        delete db.states[userId];
        delete db.users[userId];
        delete db.ranking[userId];
        for (const [key, link] of Object.entries(db.friendships)) if (link.requester_id === userId || link.addressee_id === userId) delete db.friendships[key];
        for (const [endpoint, row] of Object.entries(db.pushSubscriptions)) if (row.user_id === userId) delete db.pushSubscriptions[endpoint];
        for (const [id, deck] of Object.entries(db.decks)) if (deck.user_id === userId) delete db.decks[id];
        for (const [id, card] of Object.entries(db.flashcards)) if (card.user_id === userId) delete db.flashcards[id];
        db.activity = db.activity.filter(entry => entry.user_id !== userId);
        for (const challenge of Object.values(db.challenges)) {
          if (challenge.challenger_id === userId) challenge.challenger_id = null;
          if (challenge.opponent_id === userId) challenge.opponent_id = null;
        }
      }
    };
    return store;
  }

  const api = { createMemoryStore };
  root.MonCardsMemoryStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
