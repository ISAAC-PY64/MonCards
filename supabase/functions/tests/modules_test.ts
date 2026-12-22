// Verifica, no runtime Deno das Edge Functions, que os módulos compartilhados carregam
// pelos mesmos imports da função "game" e que uma partida completa funciona.
// Rodar: npx deno test supabase/functions/tests/  (a partir da raiz, com deno.json local)
import '../_shared/moncards/economy.js';
import '../_shared/moncards/engine.js';
import '../_shared/moncards/progression.js';
import '../_shared/moncards/study-rewards.js';
import '../_shared/moncards/identity.js';
import '../_shared/moncards/discovery.js';
import '../_shared/moncards/game-actions.js';
import '../_shared/moncards/game-server.js';
import './memory-store.js';
import monsters from '../_shared/moncards/data/monsters.json' with { type: 'json' };
import cards from '../_shared/moncards/data/cards.json' with { type: 'json' };
import abilities from '../_shared/moncards/data/abilities.json' with { type: 'json' };
import elements from '../_shared/moncards/data/elements.json' with { type: 'json' };
import combatRules from '../_shared/moncards/data/combat_rules.json' with { type: 'json' };
import battleEffects from '../_shared/moncards/data/battle_effects.json' with { type: 'json' };
import discovery from '../_shared/moncards/data/discovery.json' with { type: 'json' };

// deno-lint-ignore no-explicit-any
const g = globalThis as any;
const catalogs = { monsters: monsters.monsters, cards: cards.cards, abilities: abilities.abilities, elements, rules: combatRules, battleEffects, discovery };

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
  if (total !== 500) throw new Error(`moedas não se conservaram: ${total}`);
});
