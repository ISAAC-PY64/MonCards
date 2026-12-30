// Banco em memória com a mesma interface da Edge Function "moncards2". Usado nos testes e no computador do
// dono (localhost sem config.js), com as pessoas de exemplo de data/pessoas-teste.json. Nunca roda no site publicado.
(function (root) {
  'use strict';

  const G = root.MC2Game || require('../rules/game.js');
  const ME = 'eu';
  const clone = value => JSON.parse(JSON.stringify(value));
  const conflict = () => Object.assign(new Error('conflict'), { code: 'conflict' });

  function createStore(saved) {
    const db = Object.assign({ people: {}, states: {}, links: [], cheers: [], duels: [], duos: [], messages: [], reports: [], presence: {}, live: [] }, saved);
    const pair = (a, b) => (a < b ? [a, b] : [b, a]);
    return {
      db,
      async getState(id) { return db.states[id] ? clone(db.states[id]) : null; },
      async createState(id, state) { if (db.states[id]) throw conflict(); db.states[id] = { state: clone(state), version: 1 }; },
      async saveState(id, state, version) { if (db.states[id]?.version !== version) throw conflict(); db.states[id] = { state: clone(state), version: version + 1 }; },
      async people(ids) { return ids.filter(id => db.people[id]).map(id => ({ userId: id, ...db.people[id], state: db.states[id] ? clone(db.states[id].state) : null })); },
      async personByUsername(username) { const found = Object.entries(db.people).find(([, person]) => person.username === username); return found ? { userId: found[0], ...found[1] } : null; },
      async friendships(id) { return clone(db.links.filter(link => link.requester_id === id || link.addressee_id === id)); },
      async cheers(id, since) { return clone(db.cheers.filter(item => (item.from_id === id || item.to_id === id) && item.day >= since)); },
      async addCheer({ from, to, day, cheer }) {
        if (db.cheers.some(item => item.from_id === from && item.to_id === to && item.day === day)) throw conflict();
        db.cheers.unshift({ from_id: from, to_id: to, day, cheer });
      },
      async duels(id) { return clone(db.duels.filter(duel => duel.low_id === id || duel.high_id === id)); },
      async addDuel(winner, loser) {
        const [low, high] = pair(winner, loser);
        let row = db.duels.find(duel => duel.low_id === low && duel.high_id === high);
        if (!row) db.duels.push(row = { low_id: low, high_id: high, low_wins: 0, high_wins: 0 });
        row[winner === low ? 'low_wins' : 'high_wins']++;
      },
      async duos(ids) { return clone(db.duos.filter(duo => ids.includes(duo.low_id) || ids.includes(duo.high_id))); },
      async askDuo({ from, to }) {
        const [low, high] = pair(from, to);
        if (db.duos.some(duo => duo.low_id === low && duo.high_id === high)) throw conflict();
        db.duos.push({ low_id: low, high_id: high, asked_by: from, since: null });
      },
      async startDuo({ a, b, since, max }) {
        const [low, high] = pair(a, b);
        const row = db.duos.find(duo => duo.low_id === low && duo.high_id === high && !duo.since);
        const full = id => db.duos.filter(duo => duo.since && [duo.low_id, duo.high_id].includes(id)).length >= max;
        if (!row || full(a) || full(b)) return false;
        row.since = since;
        return true;
      },
      async endDuo({ a, b, since }) { const [low, high] = pair(a, b); db.duos = db.duos.filter(duo => !(duo.low_id === low && duo.high_id === high && duo.since === since)); },
      async messages(id, other, limit) { return clone(db.messages.filter(item => [item.from_id, item.to_id].includes(id) && [item.from_id, item.to_id].includes(other)).slice(-limit)); },
      async addMessage({ from, to, body, now, requestId = null }) { if (requestId && db.messages.some(item => item.from_id === from && item.request_id === requestId)) return false; db.messages.push({ request_id: requestId, id: (db.messages.at(-1)?.id || 0) + 1, from_id: from, to_id: to, body, created_at: new Date(now).toISOString(), read_at: null }); return true; },
      async readMessages(id, other, now) { for (const item of db.messages) if (item.to_id === id && item.from_id === other) item.read_at ||= new Date(now).toISOString(); },
      async unread(id) { return db.messages.filter(item => item.to_id === id && !item.read_at).map(item => ({ from_id: item.from_id })); },
      async sentSince(id, time) { return db.messages.filter(item => item.from_id === id && Date.parse(item.created_at) >= time).length; },
      async reportsSince(id, time) { return db.reports.filter(item => item.reporter_id === id && Date.parse(item.created_at) >= time).length; },
      async setPresence({ userId, tab, now }) { db.presence[userId] = { tab, seen: now }; },
      async clearPresence(id, tab) { if (db.presence[id]?.tab === tab) delete db.presence[id]; },
      async online(ids, since) { return ids.filter(id => db.presence[id]?.seen >= since); },
      async addReport({ from, about, messages, now }) { db.reports.push({ reporter_id: from, reported_id: about, messages: clone(messages), created_at: new Date(now).toISOString() }); },
      async isDev(id) { return Boolean(db.devs?.includes(id)); },
      async devs(ids) { return ids.filter(id => db.devs?.includes(id)); },
      async addLive({ id, from, to, mode, now }) { db.live = db.live.filter(row => row.from_id !== from && Date.parse(row.created_at) > now - 86400000); db.live.unshift({ id, from_id: from, to_id: to, mode, teams: null, rounds: 0, says: {}, created_at: new Date(now).toISOString() }); },
      async lives(id, since) { return clone(db.live.filter(row => [row.from_id, row.to_id].includes(id) && Date.parse(row.created_at) >= since)); },
      async startLive(id, teams) { const row = db.live.find(item => item.id === id && !item.teams); if (row) row.teams = clone(teams); return Boolean(row); },
      async dropLive(id) { db.live = db.live.filter(row => row.id !== id); },
      async endLive({ id, userId, round, winner }) {
        const row = db.live.find(item => item.id === id && item.teams);
        if (!row || round <= row.rounds) return false;
        if (row.says.round !== round) row.says = { round };
        row.says[userId] = winner;
        if (row.says[row.from_id] !== row.says[row.to_id]) return false;
        row.rounds = round;
        await this.addDuel(winner, winner === row.from_id ? row.to_id : row.from_id);
        return true;
      },
      // No site publicado, convites e amizades passam pelo servidor do MonCards.
      async friend(id, action, { username, userId }) {
        const other = userId || (await this.personByUsername(String(username || '').trim().replace(/^@/, '').toLowerCase()))?.userId;
        if (!other || other === id) throw new Error('Jogador não encontrado.');
        const link = db.links.find(item => [item.requester_id, item.addressee_id].includes(id) && [item.requester_id, item.addressee_id].includes(other));
        const drop = () => { db.links = db.links.filter(item => item !== link); };
        if (action === 'request') {
          if (link?.status === 'accepted') throw new Error('Vocês já são amigos.');
          if (link?.requester_id === id) throw new Error('Você já enviou um convite para este jogador.');
          if (link) { link.status = 'accepted'; return { status: 'accepted' }; }
          db.links.push({ requester_id: id, addressee_id: other, status: 'pending' });
          return { status: 'pending' };
        }
        if (!link) throw new Error('Este convite não existe mais.');
        if (action === 'accept') link.status = 'accepted'; else drop();
        return { status: action };
      }
    };
  }

  // Pessoas de exemplo com progresso inventado, "focando" todo dia para a tela ter o que mostrar.
  function seed(store, sample, ctx) {
    const { db } = store;
    db.people[ME] ||= { username: 'voce_teste', displayName: 'Você' };
    for (const person of sample.people) {
      const id = `teste-${person.username}`;
      db.people[id] = { username: person.username, displayName: person.username };
      const state = G.createState(ctx);
      const monsters = person.team.map((member, index) => ({ instanceId: `${id}-${index}`, id: member.monsterId, level: index ? member.level : person.profile.level, xp: 0, variant: '1', equipment: [] }));
      db.states[id] = { version: 1, state: {
        ...state, timeZone: ctx.timeZone, starter: monsters[0].id, demoDone: true, monsters, team: monsters.map(monster => monster.instanceId),
        profile: { monster: person.profile.monster, variant: person.profile.variant }, xp: [0, 0, 30, 90, 140, 250, 350][person.level], totalMinutes: person.totalMinutes,
        day: { date: ctx.today, minutes: person.todayMinutes }, week: { start: G.weekStart(ctx.today), minutes: person.weekMinutes },
        streak: { count: person.streak, lastDate: person.streak ? (person.todayMinutes >= 20 ? ctx.today : ctx.yesterday) : null },
        stops: Object.fromEntries(Array.from({ length: person.stop + 1 }, (_, stop) => [stop, { wins: 0, seen: [], done: true, platinum: stop > 0 && stop <= person.platinums, platinumSeen: false }]))
      } };
    }
    // Duas pessoas de exemplo ficam sempre online.
    for (const person of sample.people.slice(0, 2)) db.presence[`teste-${person.username}`] = { tab: '', seen: ctx.now };
    // As duplas que já existiam continuam (no site publicado, a migração faz isso).
    if (!db.duosKept) {
      db.duosKept = true;
      const mine = db.states[ME]?.state;
      if (mine?.starter) for (const link of db.links.filter(item => item.status === 'accepted' && [item.requester_id, item.addressee_id].includes(ME))) {
        const other = link.requester_id === ME ? link.addressee_id : link.requester_id;
        const since = G.duoStart(G.coveredStreak(mine, ctx.yesterday).streak, db.states[other].state.streak, ctx.yesterday);
        if (since) db.duos = [...db.duos.filter(duo => duo.high_id !== other), { low_id: ME, high_id: other, asked_by: ME, since }];
      }
    }
    if (db.links.length) return;
    const add = (from, to, status = 'accepted') => { if (!db.links.some(link => [link.requester_id, link.addressee_id].sort().join() === [from, to].sort().join())) db.links.push({ requester_id: from, addressee_id: to, status }); };
    for (const name of sample.start.friends) add(ME, `teste-${name}`);
    for (const name of sample.start.incoming) add(`teste-${name}`, ME, 'pending');
    for (const person of sample.people) for (const name of person.friends) add(`teste-${person.username}`, `teste-${name}`);
    for (const item of sample.start.messages || []) db.messages.push({ id: db.messages.length + 1, from_id: `teste-${item.username}`, to_id: ME, body: item.text, created_at: new Date(ctx.now - 300000).toISOString(), read_at: null });
    for (const name of sample.start.duoInvites || []) db.duos.push({ low_id: ME, high_id: `teste-${name}`, asked_by: `teste-${name}`, since: null });
    for (const item of sample.start.received) db.cheers.push({ from_id: `teste-${item.username}`, to_id: ME, day: ctx.today, cheer: item.cheer });
  }

  const api = { createStore, seed, ME };
  root.MC2Local = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
