'use strict';

// Comunicação com o servidor. Duas implementações com a mesma interface:
// - Supabase (produção): login, banco com RLS e Edge Function "game".
// - Local (somente em localhost, sem configuração): roda shared/game-server.js no navegador
//   e guarda tudo no localStorage. Serve para desenvolver e testar sem o Supabase.
//
// Interface:
//   mode, auth.{session, onChange, signUp, signIn, resendConfirmation, verifyEmailLink, signOut, requestPasswordReset, updatePassword}
//   act(action, payload) -> { state, version, result }   (erro: Error com .code)
//   loadPlayer() -> { profile, state, version } | null
//   decks.{list, create, update, remove}, flashcards.{list, create, update, remove}
//   activity(limit), challenges.{list, result}, findPlayers(prefix)
//   ranking.{list(board, season), countAbove(board, season, score)}   (board: 'season' | 'general')

const MonCardsBackend = (() => {
  const siteUrl = () => new URL('./', location.href).href;

  // Sem rede, pedido cancelado por demora ou resposta que não chegou. O Safari diz "Load failed".
  const OFFLINE = 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
  const isNetworkFailure = error => error?.name === 'AuthRetryableFetchError' || error?.code === 'network'
    || /failed to fetch|load failed|network|abort|timed? ?out|connection/i.test(String(error?.message || error || ''));

  function gameError(message, code = 'invalid') {
    return Object.assign(new Error(message), { code });
  }

  function translateAuthError(error) {
    if (isNetworkFailure(error)) return gameError(OFFLINE, 'network');
    const message = String(error?.message || error || '');
    const known = [
      // O Supabase confere a senha antes da confirmação: com a senha errada, ele não diz que o
      // e-mail ainda não foi confirmado. Por isso esta mensagem cita as duas possibilidades.
      [/invalid login credentials/i, 'E-mail ou senha incorretos. Se a conta é nova, confirme seu e-mail primeiro: toque no link que enviamos (veja também o spam). Se não lembra a senha, toque em "Esqueci minha senha".', 'invalid_credentials'],
      [/email not confirmed/i, 'Falta confirmar seu e-mail. Abra a mensagem que enviamos, toque no link e depois entre aqui. Não achou? Veja o spam ou peça outra.', 'email_not_confirmed'],
      [/otp_expired|expired|(token|otp|link)\b.*invalid/i, 'Este link expirou ou já foi usado. Entre com seu e-mail e senha ou peça um novo link.'],
      [/user already registered/i, 'Já existe uma conta com este e-mail.'],
      [/password should be at least/i, 'A senha precisa ter pelo menos 8 caracteres.'],
      [/security purposes|after \d+ seconds/i, 'Aguarde um minuto antes de pedir outro e-mail.'],
      [/rate limit|too many/i, 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'],
      [/not authorized/i, 'O envio de e-mails do site ainda não está liberado para este endereço. Avise o responsável pelo MonCards.'],
      [/error sending|sending (confirmation|recovery) email/i, 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.']
    ];
    const match = known.find(([pattern]) => pattern.test(message));
    return gameError(match ? match[1] : `Não foi possível concluir: ${message}`, match?.[2] || 'auth');
  }

  // ---------------- Supabase ----------------

  // Nenhum pedido fica esperando para sempre: numa rede ruim, ele é cancelado e conta como sem conexão.
  const LIMIT_MS = { action: 12000, finish: 8000, data: 25000 };
  function fetchWithLimit(input, init = {}) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (init.signal?.aborted) cancel();
    init.signal?.addEventListener('abort', cancel);
    // O tempo vale também para o corpo da resposta; cancelar depois de terminar não faz nada.
    setTimeout(cancel, LIMIT_MS.data);
    return fetch(input, { ...init, signal: controller.signal });
  }
  const newId = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return [...bytes].map((byte, index) => ([4, 6, 8, 10].includes(index) ? '-' : '') + byte.toString(16).padStart(2, '0')).join('');
  };

  function createSupabaseBackend(config) {
    const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
      global: { fetch: fetchWithLimit }
    });
    let currentUserId = null;
    const check = ({ data, error }) => {
      if (error) throw isNetworkFailure(error) ? gameError(OFFLINE, 'network') : gameError(error.message, error.code || 'db');
      return data;
    };

    // Sem internet, a sessão vencida não pode ser renovada, mas continua guardada: a pessoa não saiu da conta.
    const hasSavedSession = () => { try { return Boolean(localStorage.getItem(client.auth.storageKey)); } catch { return false; } };

    const auth = {
      async session() {
        const { data, error } = await client.auth.getSession();
        if (error) throw translateAuthError(error);
        if (!data.session && hasSavedSession()) throw gameError(OFFLINE, 'network');
        currentUserId = data.session?.user?.id || null;
        return data.session ? { user: { id: data.session.user.id, email: data.session.user.email } } : null;
      },
      onChange(callback) {
        client.auth.onAuthStateChange((event, session) => {
          if (!session && event === 'INITIAL_SESSION' && hasSavedSession()) return;
          currentUserId = session?.user?.id || null;
          setTimeout(() => callback(event, session ? { user: { id: session.user.id, email: session.user.email } } : null), 0);
        });
      },
      async signUp(email, password) {
        const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: siteUrl() } });
        if (error) throw translateAuthError(error);
        // E-mail já cadastrado e confirmado: o Supabase não envia nada e devolve um usuário sem
        // identidades (para não revelar quem tem conta). Avisamos o próprio jogador.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw gameError('Já existe uma conta com este e-mail. Entre com sua senha ou use "Esqueci minha senha".', 'already_registered');
        }
        return { needsConfirmation: !data.session };
      },
      async resendConfirmation(email) {
        const { error } = await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: siteUrl() } });
        if (error) throw translateAuthError(error);
      },
      async signIn(email, password) {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw translateAuthError(error);
      },
      // Links dos e-mails (modelos em supabase/templates): ?token_hash=...&type=email|recovery.
      // Funciona em qualquer aparelho, não só no navegador em que a conta foi criada.
      async verifyEmailLink(tokenHash, type) {
        const { error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error) throw translateAuthError(error);
      },
      async signOut() {
        const { error } = await client.auth.signOut();
        // Sem conexão, sai pelo menos neste aparelho.
        if (error) await client.auth.signOut({ scope: 'local' });
      },
      async requestPasswordReset(email) {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() });
        if (error) throw translateAuthError(error);
      },
      async updatePassword(password) {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw translateAuthError(error);
      }
    };

    // `server`: 'game' (MonCards) ou 'moncards2'.
    async function send(server, action, payload, requestId) {
      const { data, error } = await client.functions.invoke(server, { body: { action, payload, ...(requestId ? { requestId } : {}) } });
      let body = data;
      if (error) {
        try {
          body = await error.context.json();
        } catch {
          throw gameError(OFFLINE, 'network');
        }
      }
      if (body?.ok) return body;
      // Resposta que não é da nossa função (servidor fora do ar, por exemplo): os códigos dela não valem aqui.
      if (body?.ok !== false) throw gameError('Erro no servidor. Tente novamente em instantes.', 'server');
      throw gameError(body.error || 'Erro no servidor.', body.code || 'server');
    }

    async function invoke(server, action, payload, requestId) {
      if (navigator.onLine === false) throw gameError(OFFLINE, 'network');
      let timer;
      const limit = new Promise((_, reject) => {
        timer = setTimeout(() => reject(gameError(OFFLINE, 'network')), action.endsWith('.finish') ? LIMIT_MS.finish : LIMIT_MS.action);
      });
      const attempt = async () => {
        try {
          return await send(server, action, payload, requestId);
        } catch (error) {
          if (error.code !== 'unauthorized') throw error;
          // Antes de tirar a pessoa da conta: a sessão pode só não ter sido renovada por falha da rede.
          const { data, error: failure } = await client.auth.refreshSession();
          if (data?.session) return send(server, action, payload, requestId);
          throw isNetworkFailure(failure) ? gameError(OFFLINE, 'network') : error;
        }
      };
      try { return await Promise.race([attempt(), limit]); } finally { clearTimeout(timer); }
    }

    // Quando a resposta se perde, não dá para saber se o servidor fez o que foi pedido. Repetir o mesmo pedido leva
    // o mesmo número, e o servidor devolve o resultado guardado em vez de fazer (e cobrar) de novo.
    const READS = ['load', 'social', 'person', 'chat.open', 'push.key', 'presence'];
    const REPEAT_MS = 10 * 60000;
    const unanswered = {};
    async function perform(server, action, payload = {}) {
      if (READS.includes(action)) return invoke(server, action, payload);
      // Encerrar de novo a mesma sessão é o mesmo pedido, ainda que agora diga os minutos.
      const key = JSON.stringify([currentUserId, action, payload.sessionId || payload.startedAt || payload]);
      const last = unanswered[server];
      const requestId = last?.key === key && Date.now() - last.at < REPEAT_MS ? last.id : newId();
      const mine = unanswered[server] = { key, id: requestId, at: Date.now() };
      const done = () => { if (unanswered[server] === mine) delete unanswered[server]; };
      for (let attempt = 1; ; attempt++) {
        try {
          const body = await invoke(server, action, payload, requestId);
          done();
          return body;
        } catch (error) {
          if (!['network', 'server'].includes(error.code)) { done(); throw error; }
          // O fim do estudo tem as próprias repetições, no app.js de cada app.
          if (attempt > 1 || action.endsWith('.finish') || navigator.onLine === false) throw error;
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }
    const act = (action, payload) => perform('game', action, payload);

    // O banco devolve no máximo 1000 linhas por vez.
    const PAGE = 1000;
    const lastCreated = {};
    const table = (name, order) => ({
      async list() {
        const rows = [];
        for (;;) {
          const page = check(await client.from(name).select('*').order(order, { ascending: true }).order('id').range(rows.length, rows.length + PAGE - 1)) || [];
          rows.push(...page);
          if (page.length < PAGE) return rows;
        }
      },
      // O id nasce aqui: se a resposta se perder, repetir não cria outro igual.
      async create(fields) {
        const key = JSON.stringify([currentUserId, fields]);
        const id = lastCreated[name]?.key === key ? lastCreated[name].id : newId();
        lastCreated[name] = { key, id };
        const answer = await client.from(name).insert({ id, ...fields }).select().single();
        const row = answer.error?.code === '23505' ? check(await client.from(name).select('*').eq('id', id).single()) : check(answer);
        delete lastCreated[name];
        return row;
      },
      async update(id, fields) {
        return check(await client.from(name).update(fields).eq('id', id).select().single());
      },
      async remove(id) {
        check(await client.from(name).delete().eq('id', id));
      }
    });

    return {
      mode: 'supabase',
      auth,
      act,
      act2: (action, payload) => perform('moncards2', action, payload),
      async loadPlayer() {
        const row = check(await client.from('game_state')
          .select('state, version, profile:profiles(user_id, username, display_name)')
          .eq('user_id', currentUserId).maybeSingle());
        return row ? { profile: row.profile, state: row.state, version: Number(row.version) } : null;
      },
      decks: table('decks', 'created_at'),
      flashcards: table('flashcards', 'created_at'),
      async activity(limit = 200) {
        return check(await client.from('activity').select('title, detail, created_at').order('id', { ascending: false }).limit(limit));
      },
      challenges: {
        async list() {
          return check(await client.from('challenges')
            .select('id, challenger_id, opponent_id, challenger_name, opponent_name, status, bet, mode, created_at, expires_at, resolved_at, winner_id')
            .order('created_at', { ascending: false }).limit(60));
        },
        async result(id) {
          return check(await client.from('challenges').select('*').eq('id', id).single());
        }
      },
      ranking: {
        async list(board, season) {
          const query = client.from('ranking')
            .select('user_id, season, trophies, best_trophies, wins, total_wins, profile:profiles(username, display_name)');
          return check(await (board === 'season'
            ? query.eq('season', season).order('trophies', { ascending: false }).order('updated_at', { ascending: true })
            : query.order('total_wins', { ascending: false }).order('best_trophies', { ascending: false })).limit(100));
        },
        async countAbove(board, season, score) {
          const query = client.from('ranking').select('user_id', { count: 'exact', head: true });
          const answer = await (board === 'season' ? query.eq('season', season).gt('trophies', score) : query.gt('total_wins', score));
          check(answer);
          return answer.count || 0;
        }
      },
      async friends() {
        return check(await client.rpc('my_friends')) || [];
      },
      async findPlayers(prefix) {
        const clean = String(prefix || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (clean.length < 2) return [];
        return check(await client.from('profiles').select('user_id, username, display_name')
          .like('username', `${clean}%`).neq('user_id', currentUserId).limit(8));
      }
    };
  }

  // ---------------- Local (desenvolvimento) ----------------

  function createLocalBackend(catalogs) {
    const DB_KEY = 'moncards-dev-db';
    const SESSION_KEY = 'moncards-dev-session';
    const saved = JSON.parse(localStorage.getItem(DB_KEY) || 'null');
    const store = MonCardsMemoryStore.createMemoryStore(saved || {});
    const persist = () => localStorage.setItem(DB_KEY, JSON.stringify(store.db));
    const listeners = [];
    const session = () => {
      const id = localStorage.getItem(SESSION_KEY);
      const user = id && store.db.users[id];
      return user ? { user: { id, email: user.email } } : null;
    };
    const emit = event => listeners.forEach(callback => setTimeout(() => callback(event, session()), 0));
    const requireUser = () => {
      const current = session();
      if (!current) throw gameError('Sua sessão expirou. Entre novamente.', 'unauthorized');
      return current.user.id;
    };
    const random = () => {
      const buffer = new Uint32Array(1);
      crypto.getRandomValues(buffer);
      return buffer[0] / 0x100000000;
    };
    const base = () => ({
      now: Date.now(),
      catalogs,
      random,
      randomInt: max => MonCardsIdentity.randomInt(max),
      uuid: () => crypto.randomUUID()
    });

    const auth = {
      async session() { return session(); },
      onChange(callback) { listeners.push(callback); },
      async signUp(email, password) {
        if (Object.values(store.db.users).some(user => user.email === email)) throw gameError('Já existe uma conta com este e-mail.', 'auth');
        if (String(password).length < 8) throw gameError('A senha precisa ter pelo menos 8 caracteres.', 'auth');
        const id = crypto.randomUUID();
        store.db.users[id] = { email, password };
        persist();
        localStorage.setItem(SESSION_KEY, id);
        emit('SIGNED_IN');
        return { needsConfirmation: false };
      },
      async signIn(email, password) {
        const entry = Object.entries(store.db.users).find(([, user]) => user.email === email && user.password === password);
        if (!entry) throw gameError('E-mail ou senha incorretos. Se a conta é nova, confirme seu e-mail primeiro: toque no link que enviamos (veja também o spam). Se não lembra a senha, toque em "Esqueci minha senha".', 'invalid_credentials');
        localStorage.setItem(SESSION_KEY, entry[0]);
        emit('SIGNED_IN');
      },
      async resendConfirmation() {
        throw gameError('No modo local não há e-mails de confirmação.', 'auth');
      },
      async verifyEmailLink() {
        throw gameError('Links de e-mail só funcionam no site publicado.', 'auth');
      },
      async signOut() {
        localStorage.removeItem(SESSION_KEY);
        emit('SIGNED_OUT');
      },
      async requestPasswordReset() {
        throw gameError('No modo local não há envio de e-mail.', 'auth');
      },
      async updatePassword(password) {
        store.db.users[requireUser()].password = password;
        persist();
      }
    };

    const ownTable = (name, fieldsAllowed) => ({
      async list() {
        const userId = requireUser();
        return Object.values(store.db[name]).filter(row => row.user_id === userId)
          .sort((a, b) => a.created_at.localeCompare(b.created_at));
      },
      async create(fields) {
        const userId = requireUser();
        if (name === 'flashcards' && store.db.decks[fields.deck_id]?.user_id !== userId) throw gameError('Baralho inválido.');
        const row = { id: crypto.randomUUID(), user_id: userId, created_at: new Date().toISOString(),
          ...(name === 'flashcards' ? { interval: 0, due: null, repetitions: 0, ease_factor: 2.5, reviews: 0 } : {}) };
        for (const key of fieldsAllowed) if (key in fields) row[key] = fields[key];
        store.db[name][row.id] = row;
        persist();
        return { ...row };
      },
      async update(id, fields) {
        const row = store.db[name][id];
        if (!row || row.user_id !== requireUser()) throw gameError('Registro não encontrado.');
        for (const key of fieldsAllowed) if (key in fields) row[key] = fields[key];
        persist();
        return { ...row };
      },
      async remove(id) {
        const row = store.db[name][id];
        if (!row || row.user_id !== requireUser()) return;
        delete store.db[name][id];
        if (name === 'decks') {
          for (const [cardId, card] of Object.entries(store.db.flashcards)) if (card.deck_id === id) delete store.db.flashcards[cardId];
        }
        persist();
      }
    });

    // Ferramentas de teste: existem SÓ neste backend local (localhost, dados no localStorage).
    // Mexem direto no store local; o servidor real (Edge Function) não tem nenhuma ação assim.
    const RIVAL = 'rival_teste';
    const clampLevel = value => Math.max(1, Math.min(50, Math.round(Number(value) || 1)));
    const speciesId = monster => monster.monsterId || monster.id;
    const newMonster = (id, level, active = false, variant = null) => ({
      id, monsterId: id,
      instanceId: MonCardsIdentity.createInstanceId(),
      variant: variant || MonCardsDiscovery.chooseVariant([], catalogs.monsters.find(monster => monster.id === id)),
      individualModifiers: MonCardsIdentity.generateIndividualModifiers(),
      level, xp: 0, active, images: null, equipment: []
    });
    const shuffled = list => {
      const copy = [...list];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    function editState(userId, title, edit) {
      const saved = store.db.states[userId];
      if (!saved) throw gameError('Crie o perfil antes de usar as ferramentas de teste.');
      const state = JSON.parse(JSON.stringify(saved.state));
      const detail = edit(state);
      store.db.states[userId] = { state, version: saved.version + 1 };
      store.db.activity.unshift({ user_id: userId, title: `Teste: ${title}`, detail: detail || '', created_at: new Date().toISOString() });
      persist();
      return detail;
    }

    function setLevels(state, monsters, level) {
      for (const monster of monsters) {
        monster.level = level;
        monster.xp = 0;
        const slots = MonCardsEconomy.slotsForLevel(level);
        const extra = (monster.equipment || []).splice(slots);
        state.collection.push(...extra);
      }
    }

    function rivalId() {
      return Object.values(store.db.profiles).find(profile => profile.username === RIVAL)?.user_id || null;
    }

    async function ensureRival(level) {
      let id = rivalId();
      if (!id) {
        id = crypto.randomUUID();
        store.db.users[id] = { email: `${RIVAL}@teste.local`, password: crypto.randomUUID() };
        await MonCardsServer.handleAction(store, id, 'player.bootstrap', { username: RIVAL, displayName: 'Rival de Teste', timeZone: 'UTC' }, base());
      }
      editState(id, 'equipe do rival', state => {
        const species = shuffled(catalogs.monsters.map(monster => monster.id)).slice(0, 3);
        state.monsters = species.map(monsterId => newMonster(monsterId, clampLevel(level), true));
        state.discoveredSpecies = species;
        return `${species.join(', ')} no nível ${clampLevel(level)}`;
      });
      return id;
    }

    const devTools = {
      rivalUsername: RIVAL,
      grantAllSpecies(level) {
        const target = clampLevel(level);
        return editState(requireUser(), 'todas as espécies', state => {
          const owned = new Set(state.monsters.map(speciesId));
          const missing = catalogs.monsters.filter(monster => !owned.has(monster.id));
          for (const monster of missing) state.monsters.push(newMonster(monster.id, target));
          state.discoveredSpecies = [...new Set([...(state.discoveredSpecies || []), ...catalogs.monsters.map(monster => monster.id)])];
          return missing.length ? `${missing.length} espécie(s) no nível ${target}` : 'Você já tinha todas as espécies';
        });
      },
      // Um exemplar de cada variação de carta que ainda falta, nas espécies que têm mais de uma.
      grantAllVariants(level) {
        const target = clampLevel(level);
        return editState(requireUser(), 'todas as variações', state => {
          let added = 0;
          for (const definition of catalogs.monsters) {
            for (const variant of MonCardsDiscovery.variantsOf(definition)) {
              const has = state.monsters.some(monster => speciesId(monster) === definition.id &&
                MonCardsDiscovery.variantIdOf(definition, monster) === variant.id);
              if (!has) { state.monsters.push(newMonster(definition.id, target, false, variant.id)); added++; }
            }
          }
          return added ? `${added} variação(ões) no nível ${target}` : 'Você já tinha todas as variações';
        });
      },
      setLevel(level, { onlyActive = false } = {}) {
        const target = clampLevel(level);
        return editState(requireUser(), `nível ${target}`, state => {
          const monsters = state.monsters.filter(monster => !onlyActive || monster.active);
          setLevels(state, monsters, target);
          return `${monsters.length} monstro(s) no nível ${target}`;
        });
      },
      activateFirstThree() {
        // Os três primeiros de espécies diferentes (a batalha não aceita espécie repetida).
        return editState(requireUser(), 'equipe ativa', state => {
          const chosen = [];
          for (const monster of state.monsters) {
            monster.active = chosen.length < 3 && !chosen.some(other => speciesId(other) === speciesId(monster));
            if (monster.active) chosen.push(monster);
          }
          return chosen.map(speciesId).join(', ');
        });
      },
      addCoins(amount) {
        const value = Math.max(0, Math.min(1000000, Math.round(Number(amount) || 0)));
        return editState(requireUser(), 'moedas', state => {
          state.profile.coins += value;
          return `+${value} moedas`;
        });
      },
      addBrilhos(amount) {
        return editState(requireUser(), 'Brilhos', state => {
          state.profile.brilhos = (Number(state.profile.brilhos) || 0) + amount;
          return `+${amount} Brilhos`;
        });
      },
      // +1: como se o jogador tivesse estudado mais um dia, com os prêmios de verdade do marco.
      // -1: volta um dia e libera de novo os marcos acima dele (inclusive o ovo único), para repetir o teste.
      changeStreak(delta) {
        let reward = null;
        const detail = editState(requireUser(), 'sequência', state => {
          const ctx = MonCardsServer.makeContext(base(), state.timeZone);
          const alive = MonCardsGame.streakAlive(state.streak, ctx);
          if (delta > 0) {
            if (alive) state.streak.lastDate = ctx.yesterday;
            reward = MonCardsGame.markStudy(state, ctx, []);
            return `Sequência: ${state.streak.count} dia(s)`;
          }
          const count = Math.max(0, (alive ? state.streak.count : 0) - 1);
          state.streak = { ...state.streak, count, lastDate: count ? state.streak.lastDate : null, claimed: (state.streak.claimed || []).filter(days => days <= count) };
          const locked = Object.entries(MonCardsEconomy.economy.streakMilestones).filter(([days, item]) => item.egg && Number(days) > count).map(([, item]) => `egg:${item.egg}`);
          state.rewardsGranted = (state.rewardsGranted || []).filter(key => !locked.includes(key));
          return `Sequência: ${count} dia(s)`;
        });
        return { detail, reward };
      },
      addEgg() {
        return editState(requireUser(), 'ovo', state => {
          state.eggs.basic = (state.eggs.basic || 0) + 1;
          return '+1 ovo básico: abra na Loja';
        });
      },
      addAllCards() {
        return editState(requireUser(), 'cartas', state => {
          state.collection.push(...catalogs.cards.map(card => card.id));
          return `+${catalogs.cards.length} cartas (uma de cada)`;
        });
      },
      async createRival(level) {
        await ensureRival(level);
        persist();
        return `@${RIVAL} pronto, com 3 monstros no nível ${clampLevel(level)}`;
      },
      // Adversários para o ranking: seis jogadores com equipes e troféus variados na temporada atual.
      async createRankedRivals(level) {
        const ranking = MonCardsRanking;
        const season = ranking.seasonOf(Date.now());
        for (let index = 1; index <= 6; index++) {
          const username = `rival_ranking${index}`;
          let id = Object.values(store.db.profiles).find(profile => profile.username === username)?.user_id;
          if (!id) {
            id = crypto.randomUUID();
            store.db.users[id] = { email: `${username}@teste.local`, password: crypto.randomUUID() };
            await MonCardsServer.handleAction(store, id, 'player.bootstrap', { username, displayName: `Rival ${index}`, timeZone: 'UTC' }, base());
          }
          const wins = index * 7;
          const trophies = [40, 180, 390, 720, 1150, 1900][index - 1];
          editState(id, 'equipe do ranking', state => {
            const species = shuffled(catalogs.monsters.map(monster => monster.id)).slice(0, 3);
            state.monsters = species.map(monsterId => newMonster(monsterId, clampLevel(clampLevel(level) + (index - 3) * 2), true));
            state.ranked = { ...ranking.current(null, season), trophies, best: trophies, wins, totalWins: wins };
            store.db.ranking[id] = { user_id: id, ...ranking.rowFor(state.ranked), updated_at: new Date().toISOString() };
            return species.join(', ');
          });
        }
        persist();
        return '6 adversários prontos na aba Ranking';
      },
      // Os adversários do ranking convidam o jogador ou respondem ao convite dele.
      async friendRequests() {
        const me = requireUser();
        const username = store.db.profiles[me].username;
        await devTools.createRankedRivals(20);
        for (const profile of Object.values(store.db.profiles)) {
          if (!profile.username.startsWith('rival_ranking')) continue;
          try { await MonCardsServer.handleAction(store, profile.user_id, 'friend.request', { username }, base()); } catch { /* já convidou ou já é amigo */ }
        }
        persist();
        return 'Convites de amizade recebidos: veja a aba Amigos';
      },
      resetRankedQuota() {
        return editState(requireUser(), 'batalhas ranqueadas', state => {
          state.daily.rankedUsed = 0;
          return 'Batalhas ranqueadas de hoje liberadas de novo';
        });
      },
      // Desafio de verdade (mesmo fluxo do servidor): você desafia o rival e ele aceita na hora.
      async quickBattle({ level, mode = 'normal', newTeam = false }) {
        const me = requireUser();
        let rival = rivalId();
        if (!rival || newTeam) rival = await ensureRival(level);
        try {
          const created = await MonCardsServer.handleAction(store, me, 'challenge.create', { opponent: RIVAL, bet: 0, mode }, base());
          await MonCardsServer.handleAction(store, rival, 'challenge.accept', { challengeId: created.result.challengeId }, base());
          return created.result.challengeId;
        } catch (error) {
          throw gameError(error.message, error.code || 'invalid');
        } finally {
          persist();
        }
      }
    };

    return {
      mode: 'local',
      devTools,
      auth,
      async act(action, payload = {}) {
        try {
          const result = await MonCardsServer.handleAction(store, requireUser(), action, payload, base());
          if (action === 'account.delete') {
            localStorage.removeItem(SESSION_KEY);
          }
          persist();
          return { ok: true, ...JSON.parse(JSON.stringify(result)) };
        } catch (error) {
          persist();
          throw gameError(error.message, error.code || 'invalid');
        }
      },
      async loadPlayer() {
        return store.getPlayer(requireUser());
      },
      decks: ownTable('decks', ['name', 'category']),
      flashcards: ownTable('flashcards', ['deck_id', 'front', 'back', 'interval', 'due', 'repetitions', 'ease_factor', 'reviews']),
      async activity(limit = 200) {
        const userId = requireUser();
        return store.db.activity.filter(entry => entry.user_id === userId).slice(0, limit);
      },
      challenges: {
        async list() {
          const userId = requireUser();
          return Object.values(store.db.challenges)
            .filter(row => row.challenger_id === userId || row.opponent_id === userId)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map(({ result, ...row }) => row);
        },
        async result(id) {
          const userId = requireUser();
          const row = store.db.challenges[id];
          if (!row || (row.challenger_id !== userId && row.opponent_id !== userId)) throw gameError('Desafio não encontrado.');
          return JSON.parse(JSON.stringify(row));
        }
      },
      ranking: {
        async list(board, season) {
          requireUser();
          return Object.values(store.db.ranking)
            .filter(row => board !== 'season' || row.season === season)
            .sort((a, b) => board === 'season'
              ? b.trophies - a.trophies || a.updated_at.localeCompare(b.updated_at)
              : b.total_wins - a.total_wins || b.best_trophies - a.best_trophies)
            .slice(0, 100)
            .map(row => ({ ...row, profile: store.db.profiles[row.user_id] }));
        },
        async countAbove(board, season, score) {
          return Object.values(store.db.ranking)
            .filter(row => (board === 'season' ? row.season === season && row.trophies > score : row.total_wins > score)).length;
        }
      },
      async friends() {
        return store.myFriends(requireUser());
      },
      async findPlayers(prefix) {
        const userId = requireUser();
        const clean = String(prefix || '').toLowerCase();
        if (clean.length < 2) return [];
        return Object.values(store.db.profiles).filter(profile => profile.user_id !== userId && profile.username.startsWith(clean)).slice(0, 8);
      }
    };
  }

  function create(catalogs) {
    const config = window.MONCARDS_CONFIG || {};
    const configured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
    const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const forceLocal = new URLSearchParams(location.search).get('backend') === 'local';
    if (isLocalHost && (forceLocal || !configured)) return createLocalBackend(catalogs);
    if (configured && window.supabase?.createClient) return createSupabaseBackend(config);
    return null;
  }

  return { create };
})();
