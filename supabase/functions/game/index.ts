// Edge Function "game": única porta de entrada para tudo que muda a economia.
// Recebe { action, payload } de um jogador logado, aplica as regras de shared/ e grava
// com public.commit_game (transação única, com verificação de versão).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { DEFAULT_ALLOWED_ORIGINS } from './origins.ts';
import { createPush } from './push.ts';

// Módulos compartilhados (cópias geradas por `npm run sync`). A ordem importa.
import '../_shared/moncards/economy.js';
import '../_shared/moncards/engine.js';
import '../_shared/moncards/progression.js';
import '../_shared/moncards/study-rewards.js';
import '../_shared/moncards/identity.js';
import '../_shared/moncards/discovery.js';
import '../_shared/moncards/missions.js';
import '../_shared/moncards/ranking.js';
import '../_shared/moncards/notifications.js';
import '../_shared/moncards/web-push.js';
import '../_shared/moncards/game-actions.js';
import '../_shared/moncards/game-server.js';
import monsters from '../_shared/moncards/data/monsters.json' with { type: 'json' };
import cards from '../_shared/moncards/data/cards.json' with { type: 'json' };
import abilities from '../_shared/moncards/data/abilities.json' with { type: 'json' };
import elements from '../_shared/moncards/data/elements.json' with { type: 'json' };
import combatRules from '../_shared/moncards/data/combat_rules.json' with { type: 'json' };
import battleEffects from '../_shared/moncards/data/battle_effects.json' with { type: 'json' };
import discovery from '../_shared/moncards/data/discovery.json' with { type: 'json' };
import missions from '../_shared/moncards/data/missions.json' with { type: 'json' };
import characters from '../_shared/moncards/data/characters.json' with { type: 'json' };

// deno-lint-ignore no-explicit-any
const Server = (globalThis as any).MonCardsServer;

const catalogs = {
  monsters: monsters.monsters,
  cards: cards.cards,
  abilities: abilities.abilities,
  elements,
  rules: combatRules,
  battleEffects,
  discovery,
  missions,
  characters: characters.characters
};

// Chave de servidor: a antiga (service_role) ou, nos projetos só com chaves novas, a primeira
// chave secreta que o Supabase injeta. Nunca sai da função.
function serverKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    const first = Object.values(keys).find(value => typeof value === 'string');
    if (first) return first as string;
  } catch { /* formato inesperado: cai no erro abaixo */ }
  throw new Error('Chave de servidor do Supabase ausente na Edge Function.');
}

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  serverKey(),
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || DEFAULT_ALLOWED_ORIGINS.join(',') || '*').split(',').map(origin => origin.trim()).filter(Boolean);

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin') || '';
  const allow = ALLOWED_ORIGINS.includes('*') ? '*' : ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    // Aceita os cabeçalhos que o supabase-js pedir (a lista muda entre versões); a origem continua restrita.
    'Access-Control-Allow-Headers': request.headers.get('access-control-request-headers') || 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin, Access-Control-Request-Headers'
  };
}

function codeError(message: string, code: string) {
  return Object.assign(new Error(message), { code });
}

// Falha do banco ou do Auth. Tem nome próprio para o handleAction não confundir com um erro de
// regra do jogo (name 'Error') e devolver a mensagem interna ao navegador: vira 500, sem detalhes.
class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreError';
  }
}

// deno-lint-ignore no-explicit-any
function check<T>(result: { data: T; error: any }): T {
  if (result.error) {
    const message = String(result.error.message || result.error);
    if (message.includes('conflict')) throw codeError('conflict', 'conflict');
    if (message.includes('username_taken')) throw codeError('username_taken', 'username_taken');
    throw new StoreError(`Banco de dados: ${message}`);
  }
  return result.data;
}

const push = createPush({
  admin,
  check,
  functionUrl: `${Deno.env.get('SUPABASE_URL')}/functions/v1/game`,
  // Identifica o remetente para os serviços de notificação (VAPID): o endereço do próprio site.
  subject: ALLOWED_ORIGINS.find(origin => origin.startsWith('https://')) || Deno.env.get('SUPABASE_URL')!
});

// Continua depois da resposta, sem atrasar o jogador.
function inBackground(task: Promise<unknown>) {
  const safe = task.catch(error => console.error('game: notificação não enviada', error));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(safe);
}

const store = {
  async getPlayer(userId: string) {
    if (!UUID.test(userId)) return null;
    const row = check(await admin.from('game_state')
      .select('state, version, profile:profiles(user_id, username, display_name)')
      .eq('user_id', userId).maybeSingle());
    // deno-lint-ignore no-explicit-any
    const data = row as any;
    return data ? { profile: data.profile, state: data.state, version: Number(data.version) } : null;
  },
  async getProfileByUsername(username: string) {
    return check(await admin.from('profiles').select('user_id, username, display_name').eq('username', username).maybeSingle());
  },
  async getChallenge(id: string) {
    if (!UUID.test(id)) return null;
    return check(await admin.from('challenges').select('*').eq('id', id).maybeSingle());
  },
  async listChallenges(userId: string, { status, role }: { status: string; role: string }) {
    const column = role === 'challenger' ? 'challenger_id' : 'opponent_id';
    return check(await admin.from('challenges').select('id, challenger_id, opponent_id, challenger_name, opponent_name, status, bet, mode, created_at, expires_at, resolved_at, winner_id')
      .eq(column, userId).eq('status', status).order('created_at', { ascending: false }).limit(500)) || [];
  },
  async getFlashcard(userId: string, cardId: string) {
    if (!UUID.test(cardId)) return null;
    const row = check(await admin.from('flashcards')
      .select('*, deck:decks(id, user_id, name, category)')
      .eq('id', cardId).eq('user_id', userId).maybeSingle());
    // deno-lint-ignore no-explicit-any
    const data = row as any;
    if (!data || !data.deck || data.deck.user_id !== userId) return null;
    const { deck, ...card } = data;
    return { card, deck };
  },
  async createPlayer({ userId, username, displayName, state }: { userId: string; username: string; displayName: string; state: unknown }) {
    check(await admin.rpc('create_player', { p_user_id: userId, p_username: username, p_display_name: displayName, p_state: state }));
  },
  async commit(changes: unknown) {
    check(await admin.rpc('commit_game', { p_changes: changes }));
  },
  async rankedOpponents(userId: string, { trophies, limit, minTeam }: { trophies: number; limit: number; minTeam: number }) {
    return check(await admin.rpc('ranked_opponents', { p_user_id: userId, p_trophies: trophies, p_limit: limit, p_min_team: minTeam })) || [];
  },
  async listFriendships(userId: string) {
    if (!UUID.test(userId)) return [];
    return check(await admin.from('friendships').select('requester_id, addressee_id, status').or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)) || [];
  },
  async addFriendship(requesterId: string, addresseeId: string) {
    const result = await admin.from('friendships').insert({ requester_id: requesterId, addressee_id: addresseeId });
    // Os dois se convidaram ao mesmo tempo (índice único do par): lê de novo e vira amizade.
    if (result.error?.code === '23505') throw codeError('conflict', 'conflict');
    check(result);
  },
  async answerFriendship(requesterId: string, addresseeId: string, { from, status }: { from: string; status: string }) {
    const rows = check(await admin.from('friendships').update({ status, answered_at: new Date().toISOString() })
      .eq('requester_id', requesterId).eq('addressee_id', addresseeId).eq('status', from).select('status'));
    if (!rows?.length) throw codeError('conflict', 'conflict');
  },
  async deleteFriendship(userId: string, otherId: string) {
    for (const [requester, addressee] of [[userId, otherId], [otherId, userId]]) {
      check(await admin.from('friendships').delete().eq('requester_id', requester).eq('addressee_id', addressee));
    }
  },
  async pushPublicKey() {
    return (await push.config(true))!.publicKey;
  },
  async savePushSubscription({ userId, endpoint, p256dh, auth }: { userId: string; endpoint: string; p256dh: string; auth: string }) {
    check(await admin.rpc('save_push_subscription', { p_user_id: userId, p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth }));
  },
  async deletePushSubscription(userId: string, endpoint: string) {
    check(await admin.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint));
  },
  async deleteUser(userId: string) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw new StoreError(`Não foi possível excluir a conta: ${error.message}`);
  }
};

function random() {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0] / 0x100000000;
}

function randomInt(max: number) {
  if (!Number.isSafeInteger(max) || max < 1 || max > 0x100000000) throw new Error('Intervalo aleatório inválido.');
  const buffer = new Uint32Array(1);
  const ceiling = Math.floor(0x100000000 / max) * max;
  do crypto.getRandomValues(buffer); while (buffer[0] >= ceiling);
  return buffer[0] % max;
}

// Valida a sessão do jogador. getClaims confere a assinatura do token localmente (chaves
// assimétricas do projeto, sem ida ao Auth); com a chave antiga (HS256) ele mesmo consulta o Auth.
// Se não estiver disponível ou falhar por outro motivo, cai no getUser, que sempre consulta o Auth.
// Um token válido de conta excluída não chega a nada: o perfil some junto com a conta (no_profile).
async function authenticatedUserId(token: string): Promise<string | null> {
  if (!token) return null;
  // deno-lint-ignore no-explicit-any
  const auth = admin.auth as any;
  if (typeof auth.getClaims === 'function') {
    try {
      const { data, error } = await auth.getClaims(token);
      const claims = data?.claims;
      if (!error && claims && claims.role === 'authenticated' && typeof claims.sub === 'string' && UUID.test(claims.sub)) {
        return claims.sub;
      }
      if (!error && claims) return null; // token válido, mas não é de um jogador (ex.: chave anon)
    } catch { /* cai no getUser */ }
  }
  const { data, error } = await admin.auth.getUser(token);
  return !error && data?.user?.id ? data.user.id : null;
}

Deno.serve(async request => {
  const headers = { ...corsHeaders(request), 'Content-Type': 'application/json' };
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return new Response(JSON.stringify({ ok: false, error: 'Método não permitido.' }), { status: 405, headers });

  // Chamada do agendador do banco (pg_cron), sem jogador: só envia os lembretes.
  const cronSecret = request.headers.get('x-moncards-cron');
  if (cronSecret !== null) {
    try {
      const config = await push.config(false);
      if (!config || cronSecret !== config.cronSecret) return new Response(JSON.stringify({ ok: false }), { status: 401, headers });
      inBackground(push.sendReminders(Date.now()));
      return new Response(JSON.stringify({ ok: true }), { headers });
    } catch (error) {
      console.error('game: lembretes', error);
      return new Response(JSON.stringify({ ok: false }), { status: 500, headers });
    }
  }

  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const userId = await authenticatedUserId(token);
  if (!userId) {
    return new Response(JSON.stringify({ ok: false, code: 'unauthorized', error: 'Sua sessão expirou. Entre novamente.' }), { status: 401, headers });
  }

  let body: { action?: unknown; payload?: unknown; requestId?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, code: 'invalid', error: 'Pedido inválido.' }), { status: 400, headers });
  }

  try {
    const result = await Server.handleAction(store, userId, body.action, body.payload, {
      now: Date.now(),
      catalogs,
      random,
      randomInt,
      uuid: () => crypto.randomUUID(),
      requestId: body.requestId,
      // deno-lint-ignore no-explicit-any
      notify: (event: any) => inBackground(push.sendBattleNotice(event, Date.now()))
    });
    return new Response(JSON.stringify({ ok: true, ...result }), { headers });
  } catch (error) {
    // deno-lint-ignore no-explicit-any
    const failure = error as any;
    if (failure?.name === 'ServerError') {
      // Erros esperados (regras do jogo) voltam com status 200 para o site mostrar a mensagem.
      return new Response(JSON.stringify({ ok: false, code: failure.code, error: failure.message }), { headers });
    }
    console.error('game: erro inesperado', body?.action, failure);
    return new Response(JSON.stringify({ ok: false, code: 'server', error: 'Erro no servidor. Tente novamente em instantes.' }), { status: 500, headers });
  }
});
