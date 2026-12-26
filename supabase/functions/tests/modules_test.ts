// Verifica, no runtime Deno das Edge Functions, que os módulos compartilhados carregam
// pelos mesmos imports da função "game" e que uma partida completa funciona.
// Rodar: npx deno test supabase/functions/tests/  (a partir da raiz, com deno.json local)
import '../_shared/moncards/economy.js';
import '../_shared/moncards/engine.js';
import '../_shared/moncards/progression.js';
import '../_shared/moncards/study-rewards.js';
import '../_shared/moncards/identity.js';
import '../_shared/moncards/discovery.js';
import '../_shared/moncards/ranking.js';
import '../_shared/moncards/notifications.js';
import '../_shared/moncards/web-push.js';
import '../_shared/moncards/missions.js';
import '../_shared/moncards/game-actions.js';
import '../_shared/moncards/game-server.js';
import './memory-store.js';
import { createPush } from '../game/push.ts';
import monsters from '../_shared/moncards/data/monsters.json' with { type: 'json' };
import cards from '../_shared/moncards/data/cards.json' with { type: 'json' };
import abilities from '../_shared/moncards/data/abilities.json' with { type: 'json' };
import elements from '../_shared/moncards/data/elements.json' with { type: 'json' };
import combatRules from '../_shared/moncards/data/combat_rules.json' with { type: 'json' };
import battleEffects from '../_shared/moncards/data/battle_effects.json' with { type: 'json' };
import discovery from '../_shared/moncards/data/discovery.json' with { type: 'json' };
import characters from '../_shared/moncards/data/characters.json' with { type: 'json' };

// deno-lint-ignore no-explicit-any
const g = globalThis as any;
const catalogs = { monsters: monsters.monsters, cards: cards.cards, abilities: abilities.abilities, elements, rules: combatRules, battleEffects, discovery, characters: characters.characters };

Deno.test('módulos carregam no Deno e uma partida completa funciona', async () => {
  const store = g.MonCardsMemoryStore.createMemoryStore();
  const base = { now: Date.now(), catalogs, random: Math.random, randomInt: (n: number) => Math.floor(Math.random() * n), uuid: () => crypto.randomUUID() };
  const act = (user: string, action: string, payload = {}) => g.MonCardsServer.handleAction(store, user, action, payload, base);
  for (const [id, name] of [['a', 'ana'], ['b', 'bia']]) {
    await act(id, 'player.bootstrap', { username: name, timeZone: 'Europe/Rome' });
    const state = store.db.states[id].state;
    state.profile.coins = 300;
    state.monsters = ['Ignis', 'Aquilo', 'Sylvi'].map((species, index) => ({ ...state.monsters[0], id: species, monsterId: species, instanceId: `inst-${String(index + 1).repeat(32)}`, active: true }));
  }
  await act('a', 'chest.open', { type: 'basico' });
  const created = await act('a', 'challenge.create', { opponent: 'bia', bet: 20 });
  await act('b', 'challenge.accept', { challengeId: created.result.challengeId });
  const challenge = store.db.challenges[created.result.challengeId];
  if (challenge.status !== 'completed' || !challenge.result.log.length) throw new Error('batalha não concluída');
  const total = store.db.states.a.state.profile.coins + store.db.states.b.state.profile.coins;
  const expected = 600 - g.MonCardsEconomy.economy.chests.prices.basico;
  if (total !== expected) throw new Error(`moedas não se conservaram: ${total}`);
  const ranked = await act('a', 'ranked.battle');
  if (!ranked.result.battle.log.length || store.db.states.a.state.daily.rankedUsed !== 1) throw new Error('batalha ranqueada não concluída');
});

// Envio completo com um banco e um serviço de notificação simulados: cria as chaves uma vez,
// respeita o limite do dia, cifra o conteúdo e esquece o aparelho que cancelou a inscrição.
Deno.test('notificações: chaves, limite por dia e aparelho removido', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const p256dh = g.MonCardsWebPush.toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const auth = g.MonCardsWebPush.toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  let saved: unknown = null;
  let created = 0;
  let claims = 0;
  const removed: string[] = [];
  const subscriptions = ['ok', 'gone'].map(name => ({ endpoint: `https://web.push.apple.com/${name}`, p256dh, auth }));
  const player = { timeZone: 'UTC', settings: {}, streak: { count: 3, lastDate: '2026-12-21' }, daily: null, studying: false, pending: [] };
  const admin = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: saved && { value: saved } }) }) }),
      upsert: (row: { value: unknown }) => { saved ??= row.value; created++; return Promise.resolve({ data: null }); },
      delete: () => ({ eq: (_: string, endpoint: string) => { removed.push(endpoint); return Promise.resolve({ data: null }); } })
    }),
    rpc: (name: string) => Promise.resolve({ data: name === 'claim_push' ? ++claims === 1 : [{ user_id: 'a', player, subscriptions }] })
  };
  // deno-lint-ignore no-explicit-any
  const push = createPush({ admin, check: (result: any) => result.data, functionUrl: 'https://exemplo.com/game', subject: 'https://exemplo.com' });
  if (await push.config(false) !== null) throw new Error('não deveria criar as chaves só para conferir o agendador');
  await push.config(true);
  await push.config(true);
  if (created !== 1) throw new Error('as chaves devem ser criadas uma única vez');

  const sent: Array<{ url: string; body: Uint8Array }> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init: RequestInit) => {
    sent.push({ url, body: init.body as Uint8Array });
    return Promise.resolve(new Response(null, { status: url.endsWith('gone') ? 410 : 201 }));
  }) as typeof fetch;
  try {
    const evening = Date.parse('2026-12-22T20:10:00Z');
    await push.sendReminders(evening);
    await push.sendReminders(evening);
  } finally {
    globalThis.fetch = realFetch;
  }
  if (sent.length !== 2) throw new Error(`esperava 2 envios (um por aparelho), saíram ${sent.length}`);
  if (sent[0].body.length < 100) throw new Error('conteúdo cifrado ausente');
  if (removed.join() !== 'https://web.push.apple.com/gone') throw new Error('o aparelho cancelado deveria ser esquecido');
});
