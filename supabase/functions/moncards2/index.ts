// Edge Function "moncards2": única porta de entrada para o progresso do MonCards2.
// Separada da função "game" de propósito: uma falha aqui não atinge o MonCards.
// As regras são cópias de MonCards2/rules e MonCards2/data (npm run sync).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { DEFAULT_ALLOWED_ORIGINS } from '../game/origins.ts';
import { createPush } from '../game/push.ts';
import '../_shared/moncards/web-push.js';
import '../_shared/moncards2/numbers.js';
import '../_shared/moncards2/engine.js';
import '../_shared/moncards2/live.js';
import '../_shared/moncards2/goals.js';
import '../_shared/moncards2/rooms.js';
import '../_shared/moncards2/sanctuary.js';
import '../_shared/moncards2/game.js';
import '../_shared/moncards2/notices.js';
import '../_shared/moncards2/server.js';
import monsters from '../_shared/moncards2/data/monsters.json' with { type: 'json' };
import abilities from '../_shared/moncards2/data/abilities.json' with { type: 'json' };
import cards from '../_shared/moncards2/data/cards.json' with { type: 'json' };
import elements from '../_shared/moncards2/data/elements.json' with { type: 'json' };
import rules from '../_shared/moncards2/data/combat_rules.json' with { type: 'json' };
import battleEffects from '../_shared/moncards2/data/battle_effects.json' with { type: 'json' };
import region from '../_shared/moncards2/data/region-1.json' with { type: 'json' };

// deno-lint-ignore no-explicit-any
const Server = (globalThis as any).MC2Server;
const data = { monsters: monsters.monsters, abilities: abilities.abilities, cards: cards.cards, elements, rules, battleEffects, region };

// Chave de servidor: a antiga (service_role) ou a primeira chave secreta nova. Nunca sai da função.
function serverKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const first = Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')).find(value => typeof value === 'string');
    if (first) return first as string;
  } catch { /* formato inesperado: cai no erro abaixo */ }
  throw new Error('Chave de servidor do Supabase ausente na Edge Function.');
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, serverKey(), { auth: { persistSession: false, autoRefreshToken: false } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || DEFAULT_ALLOWED_ORIGINS.join(',') || '*').split(',').map(origin => origin.trim()).filter(Boolean);

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes('*') ? '*' : ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': request.headers.get('access-control-request-headers') || 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin, Access-Control-Request-Headers'
  };
}

const conflict = () => Object.assign(new Error('conflict'), { code: 'conflict' });

// deno-lint-ignore no-explicit-any
function check<T>(result: { data: T; error: any }): T {
  if (result.error) {
    if (result.error.code === '23505') throw conflict();
    // Conta sem perfil: o cadastro do MonCards precisa ser concluído antes.
    if (result.error.code === '23503') throw new Server.ServerError('Crie seu perfil antes de jogar.', 'no_profile');
    throw new Error(`Banco de dados: ${result.error.message || result.error}`);
  }
  return result.data;
}

const store = {
  async getState(userId: string) {
    const row = check(await admin.from('mc2_state').select('state, version').eq('user_id', userId).maybeSingle());
    return row ? { state: row.state, version: Number(row.version) } : null;
  },
  async createState(userId: string, state: unknown) {
    check(await admin.from('mc2_state').insert({ user_id: userId, state }));
  },
  async saveState(userId: string, state: unknown, version: number) {
    const rows = check(await admin.from('mc2_state').update({ state, version: version + 1, updated_at: new Date().toISOString() })
      .eq('user_id', userId).eq('version', version).select('version'));
    if (!rows?.length) throw conflict();
  },
  async people(ids: string[]) {
    const [profiles, states] = await Promise.all([
      admin.from('profiles').select('user_id, username, display_name').in('user_id', ids).then(check),
      admin.from('mc2_state').select('user_id, state').in('user_id', ids).then(check)
    ]);
    const byId = new Map((states || []).map(row => [row.user_id, row.state]));
    return (profiles || []).map(row => ({ userId: row.user_id, username: row.username, displayName: row.display_name, state: byId.get(row.user_id) || null }));
  },
  async personByUsername(username: string) {
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return null;
    const row = check(await admin.from('profiles').select('user_id, username, display_name').eq('username', username).maybeSingle());
    return row ? { userId: row.user_id, username: row.username, displayName: row.display_name } : null;
  },
  async friendships(userId: string) {
    return check(await admin.from('friendships').select('requester_id, addressee_id, status').or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)) || [];
  },
  async cheers(userId: string, since: string) {
    return check(await admin.from('mc2_cheers').select('from_id, to_id, day, cheer').or(`from_id.eq.${userId},to_id.eq.${userId}`)
      .gte('day', since).order('created_at', { ascending: false }).limit(300)) || [];
  },
  async addCheer({ from, to, day, cheer }: { from: string; to: string; day: string; cheer: string }) {
    check(await admin.from('mc2_cheers').insert({ from_id: from, to_id: to, day, cheer }));
  },
  async duels(userId: string) {
    return check(await admin.from('mc2_duels').select('low_id, high_id, low_wins, high_wins').or(`low_id.eq.${userId},high_id.eq.${userId}`)) || [];
  },
  async addDuel(winnerId: string, loserId: string) {
    check(await admin.rpc('mc2_add_duel', { p_winner: winnerId, p_loser: loserId }));
  },
  async duos(ids: string[]) {
    const list = ids.join(',');
    return check(await admin.from('mc2_duos').select('low_id, high_id, asked_by, since').or(`low_id.in.(${list}),high_id.in.(${list})`)) || [];
  },
  async askDuo({ from, to }: { from: string; to: string }) {
    const [low, high] = [from, to].sort();
    check(await admin.from('mc2_duos').insert({ low_id: low, high_id: high, asked_by: from }));
  },
  async startDuo({ a, b, since, max }: { a: string; b: string; since: string; max: number }) {
    return check(await admin.rpc('mc2_start_duo', { p_a: a, p_b: b, p_since: since, p_max: max })) === true;
  },
  async endDuo({ a, b, since }: { a: string; b: string; since: string | null }) {
    const [low, high] = [a, b].sort();
    const row = admin.from('mc2_duos').delete().eq('low_id', low).eq('high_id', high);
    check(await (since ? row.eq('since', since) : row.is('since', null)));
  },
  async messages(userId: string, otherId: string, limit: number) {
    const rows = check(await admin.from('mc2_messages').select('id, from_id, body, created_at')
      .or(`and(from_id.eq.${userId},to_id.eq.${otherId}),and(from_id.eq.${otherId},to_id.eq.${userId})`)
      .order('id', { ascending: false }).limit(limit)) || [];
    return rows.reverse();
  },
  async addMessage({ from, to, body, now, requestId }: { from: string; to: string; body: string; now: number; requestId: string | null }) {
    const result = await admin.from('mc2_messages').insert({ from_id: from, to_id: to, body, created_at: new Date(now).toISOString(), request_id: requestId });
    // O mesmo pedido, repetido porque a resposta se perdeu: a mensagem já foi enviada.
    if (requestId && result.error?.code === '23505') return false;
    check(result);
    return true;
  },
  async readMessages(userId: string, otherId: string, now: number) {
    check(await admin.from('mc2_messages').update({ read_at: new Date(now).toISOString() }).eq('to_id', userId).eq('from_id', otherId).is('read_at', null));
  },
  async unread(userId: string) {
    return check(await admin.from('mc2_messages').select('from_id').eq('to_id', userId).is('read_at', null).limit(300)) || [];
  },
  async sentSince(userId: string, time: number) {
    const answer = await admin.from('mc2_messages').select('id', { count: 'exact', head: true }).eq('from_id', userId).gte('created_at', new Date(time).toISOString());
    check(answer);
    return answer.count || 0;
  },
  async reportsSince(userId: string, time: number) {
    const answer = await admin.from('mc2_reports').select('id', { count: 'exact', head: true }).eq('reporter_id', userId).gte('created_at', new Date(time).toISOString());
    check(answer);
    return answer.count || 0;
  },
  async setPresence({ userId, tab, now }: { userId: string; tab: string; now: number }) {
    check(await admin.from('mc2_presence').upsert({ user_id: userId, tab, seen_at: new Date(now).toISOString() }));
  },
  async clearPresence(userId: string, tab: string) {
    check(await admin.from('mc2_presence').delete().eq('user_id', userId).eq('tab', tab));
  },
  async online(ids: string[], since: number) {
    return (check(await admin.from('mc2_presence').select('user_id').in('user_id', ids).gte('seen_at', new Date(since).toISOString())) || []).map(row => row.user_id);
  },
  async addReport({ from, about, messages, now }: { from: string; about: string; messages: unknown; now: number }) {
    check(await admin.from('mc2_reports').insert({ reporter_id: from, reported_id: about, messages, created_at: new Date(now).toISOString() }));
  },
  async devs(ids: string[]) {
    return ids.length ? (check(await admin.from('mc2_dev').select('user_id').in('user_id', ids)) || []).map(row => row.user_id) : [];
  },
  async isDev(userId: string) {
    return check(await admin.rpc('mc2_is_dev', { p_user: userId })) === true;
  },
  async addLive({ id, from, to, mode, now }: { id: string; from: string; to: string; mode: string; now: number }) {
    check(await admin.from('mc2_live').delete().or(`from_id.eq.${from},created_at.lt.${new Date(now - 86400000).toISOString()}`));
    check(await admin.from('mc2_live').insert({ id, from_id: from, to_id: to, mode, created_at: new Date(now).toISOString() }));
  },
  async lives(userId: string, since: number) {
    return check(await admin.from('mc2_live').select('id, from_id, to_id, mode, teams, created_at').or(`from_id.eq.${userId},to_id.eq.${userId}`)
      .gte('created_at', new Date(since).toISOString()).order('created_at', { ascending: false }).limit(20)) || [];
  },
  async startLive(id: string, teams: unknown) {
    return Boolean(check(await admin.from('mc2_live').update({ teams }).eq('id', id).is('teams', null).select('id'))?.length);
  },
  async dropLive(id: string) {
    check(await admin.from('mc2_live').delete().eq('id', id));
  },
  async endLive({ id, userId, round, winner }: { id: string; userId: string; round: number; winner: string }) {
    return check(await admin.rpc('mc2_live_end', { p_id: id, p_user: userId, p_round: round, p_winner: winner })) === true;
  }
};

// Mesmos aparelhos, chaves e limites de envio do MonCards; só os avisos são outros.
const push = createPush({
  admin, check,
  functionUrl: `${Deno.env.get('SUPABASE_URL')}/functions/v1/game`,
  subject: ALLOWED_ORIGINS.find(origin => origin.startsWith('https://')) || Deno.env.get('SUPABASE_URL')!,
  // deno-lint-ignore no-explicit-any
  rules: (globalThis as any).MC2Notices,
  playersRpc: 'mc2_push_players'
});

// Continua depois da resposta, sem atrasar quem joga.
function inBackground(task: Promise<unknown>) {
  const safe = task.catch(error => console.error('moncards2: notificação não enviada', error));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(safe);
}

// Mensagem: espera um pouco. Se a pessoa está com a conversa aberta, ela já leu e o aviso não sai.
// deno-lint-ignore no-explicit-any
async function sendFriendNotice(event: any) {
  if (event.kind === 'message') {
    await new Promise(resolve => setTimeout(resolve, 8000));
    if (!(await store.unread(event.userId)).some(item => item.from_id === event.friend.id)) return;
  }
  await push.sendBattleNotice(event, Date.now());
}

function randomInt(max: number) {
  if (!Number.isSafeInteger(max) || max < 1 || max > 0x100000000) throw new Error('Intervalo aleatório inválido.');
  const buffer = new Uint32Array(1);
  const ceiling = Math.floor(0x100000000 / max) * max;
  do crypto.getRandomValues(buffer); while (buffer[0] >= ceiling);
  return buffer[0] % max;
}

// Mesma validação da função "game": assinatura do token e, se não der, consulta ao Auth.
async function authenticatedUserId(token: string): Promise<string | null> {
  if (!token) return null;
  // deno-lint-ignore no-explicit-any
  const auth = admin.auth as any;
  if (typeof auth.getClaims === 'function') {
    try {
      const { data: found, error } = await auth.getClaims(token);
      const claims = found?.claims;
      if (!error && claims?.role === 'authenticated' && typeof claims.sub === 'string' && UUID.test(claims.sub)) return claims.sub;
      if (!error && claims) return null;
    } catch { /* cai no getUser */ }
  }
  const { data: found, error } = await admin.auth.getUser(token);
  return !error && found?.user?.id ? found.user.id : null;
}

Deno.serve(async request => {
  const headers = { ...corsHeaders(request), 'Content-Type': 'application/json' };
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return answer({ ok: false, error: 'Método não permitido.' }, 405);

  // Chamada do agendador do banco (pg_cron), sem jogador: só envia os lembretes.
  const cronSecret = request.headers.get('x-moncards-cron');
  if (cronSecret !== null) {
    try {
      const config = await push.config(false);
      if (!config || cronSecret !== config.cronSecret) return answer({ ok: false }, 401);
      inBackground(push.sendReminders(Date.now()));
      return answer({ ok: true });
    } catch (error) {
      console.error('moncards2: lembretes', error);
      return answer({ ok: false }, 500);
    }
  }

  let action: unknown;
  try {
    const userId = await authenticatedUserId((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
    if (!userId) return answer({ ok: false, code: 'unauthorized', error: 'Sua sessão expirou. Entre novamente.' }, 401);
    let body: { action?: unknown; payload?: unknown; requestId?: unknown };
    try { body = await request.json(); } catch { return answer({ ok: false, code: 'invalid', error: 'Pedido inválido.' }, 400); }
    action = body?.action;
    const result = await Server.handleAction(store, userId, action, body?.payload, { now: Date.now(), data, randomInt, uuid: () => crypto.randomUUID(), requestId: body?.requestId,
      // deno-lint-ignore no-explicit-any
      notify: (event: any) => inBackground(sendFriendNotice(event)) });
    return answer({ ok: true, ...result });
  } catch (error) {
    // deno-lint-ignore no-explicit-any
    const failure = error as any;
    if (failure?.name === 'ServerError') return answer({ ok: false, code: failure.code, error: failure.message });
    console.error('moncards2: erro inesperado', action, failure);
    return answer({ ok: false, code: 'server', error: 'Erro no servidor. Tente novamente em instantes.' }, 500);
  }
});
