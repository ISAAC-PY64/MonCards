'use strict';

// Ligação do MonCards2 com o servidor. Duas formas, com a mesma interface:
// - Online: a mesma conta e a mesma sessão do MonCards (js/backend.js) e a Edge Function "moncards2".
// - Local (localhost sem config.js): as mesmas regras (rules/server.js) no navegador, com pessoas de exemplo.
//
// Interface: mode, act(action, payload) -> { state, result?, social?, person?, now }, friend(action, { username, userId }),
//   rename(nome), password(senha), deleteAccount(), signOut()   (erros: Error com .code)
const MC2Net = (() => {
  const LOGIN = '../MonCards/index.html?app=2';
  const SAVE_KEY = 'moncards2-teste';

  function online() {
    const backend = MonCardsBackend.create(null);
    if (!backend?.act2) return null;
    let writing = Promise.resolve();
    return {
      mode: 'online',
      async start() {
        const session = await backend.auth.session();
        if (!session) return false;
        this.userId = session.user.id;
        backend.auth.onChange((event, session) => { if (event === 'SIGNED_OUT' || !session) location.replace(LOGIN); });
        return true;
      },
      // Demora, repetição e pedido cuja resposta se perdeu são tratados no js/backend.js do MonCards.
      act: async (action, payload) => { await writing; return backend.act2(action, payload); },
      // Só na conta de desenvolvedor, e o servidor confere. O próximo pedido espera a gravação terminar.
      put(state) { writing = writing.then(() => backend.act2('dev.put', { state })).then(receive, error => toast(error.message)); return writing; },
      // Ações do MonCards usadas daqui (inscrição do aparelho nas notificações).
      game: (action, payload) => backend.act(action, payload).then(answer => answer.result || {}),
      friend: (action, payload) => backend.act(`friend.${action}`, payload).then(answer => answer.result || {}),
      async rename(displayName) { return (await this.game('player.rename', { displayName })).displayName; },
      password: value => backend.auth.updatePassword(value),
      deleteAccount() { return this.game('account.delete', { confirm: 'EXCLUIR' }); },
      signOut: () => backend.auth.signOut()
    };
  }

  function local(data, sample) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* progresso ilegível: começa de novo */ }
    const store = MC2Local.createStore(saved?.db);
    const net = {
      mode: 'local', offset: saved?.offset || 0, store,
      persist() { localStorage.setItem(SAVE_KEY, JSON.stringify({ db: store.db, offset: net.offset })); },
      async start() { return true; },
      async act(action, payload) {
        const now = Date.now() + net.offset;
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        MC2Local.seed(store, sample, { now, ...MC2Game.daysIn(now, timeZone) });
        const base = { now, data, uuid: () => crypto.randomUUID(), randomInt: max => Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 * max) };
        let answer = await MC2Server.handleAction(store, MC2Local.ME, action, payload, base);
        // As pessoas de exemplo aceitam na hora o convite de sequência em dupla.
        const invited = action === 'duo.start' && (await store.personByUsername(payload.username))?.userId;
        if (invited && (await store.duos([MC2Local.ME])).some(duo => !duo.since && duo.asked_by === MC2Local.ME && [duo.low_id, duo.high_id].includes(invited))) {
          await MC2Server.handleAction(store, invited, 'duo.start', { username: store.db.people[MC2Local.ME].username }, base);
          answer = { ...answer, social: (await MC2Server.handleAction(store, MC2Local.ME, 'social', {}, base)).social };
        }
        // As pessoas de exemplo aceitam o duelo depois de 3 segundos.
        const asked = action === 'live.check' && store.db.live.find(row => row.from_id === MC2Local.ME && !row.teams && now - Date.parse(row.created_at) > 3000);
        if (asked) { await MC2Server.handleAction(store, asked.to_id, 'live.answer', { id: asked.id, accept: true }, base); answer = await MC2Server.handleAction(store, MC2Local.ME, action, payload, base); }
        net.persist();
        return answer;
      },
      async friend(action, payload) { const answer = await store.friend(MC2Local.ME, action, payload); net.persist(); return answer; },
      async signOut() {},
      async rename(displayName) { store.db.people[MC2Local.ME].displayName = displayName; net.persist(); return displayName; },
      // Só as ferramentas de teste escrevem o estado direto.
      put(state) { const row = store.db.states[MC2Local.ME]; store.db.states[MC2Local.ME] = { state: JSON.parse(JSON.stringify(state)), version: (row?.version || 0) + 1 }; net.persist(); }
    };
    return net;
  }

  const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && !window.MONCARDS_CONFIG?.supabaseUrl;
  return { create: (data, sample) => (isLocal() ? local(data, sample) : online()), isLocal, LOGIN };
})();
