'use strict';

// Ligação do MonCards2 com o servidor. Duas formas, com a mesma interface:
// - Online: a mesma conta e a mesma sessão do MonCards (js/backend.js) e a Edge Function "moncards2".
// - Local (localhost sem config.js): as mesmas regras (rules/server.js) no navegador, com pessoas de exemplo.
//
// Interface: mode, act(action, payload) -> { state, result?, social?, person?, now }, friend(action, { username, userId }),
//   signOut(), name()   (erros: Error com .code)
const MC2Net = (() => {
  const LOGIN = '../MonCards/index.html?app=2';
  const SAVE_KEY = 'moncards2-teste';

  function online() {
    const backend = MonCardsBackend.create(null);
    if (!backend?.act2) return null;
    return {
      mode: 'online',
      async start() {
        if (!await backend.auth.session()) return false;
        backend.auth.onChange((event, session) => { if (event === 'SIGNED_OUT' || !session) location.replace(LOGIN); });
        return true;
      },
      act: backend.act2,
      friend: (action, payload) => backend.act(`friend.${action}`, payload).then(answer => answer.result || {}),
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
        const answer = await MC2Server.handleAction(store, MC2Local.ME, action, action === 'load' ? { timeZone } : payload, base);
        net.persist();
        return answer;
      },
      async friend(action, payload) { const answer = await store.friend(MC2Local.ME, action, payload); net.persist(); return answer; },
      async signOut() {},
      // Só as ferramentas de teste escrevem o estado direto.
      put(state) { const row = store.db.states[MC2Local.ME]; store.db.states[MC2Local.ME] = { state: JSON.parse(JSON.stringify(state)), version: (row?.version || 0) + 1 }; net.persist(); }
    };
    return net;
  }

  const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && !window.MONCARDS_CONFIG?.supabaseUrl;
  return { create: (data, sample) => (isLocal() ? local(data, sample) : online()), isLocal, LOGIN };
})();
