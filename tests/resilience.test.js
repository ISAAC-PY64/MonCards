'use strict';

// Garante que dados salvos nunca fiquem "órfãos" e que um item com problema não trave o site:
// - todo id que já existiu (espécie, ovo, carta) continua no catálogo ou em `formerIds`;
// - estados com ids antigos são convertidos na leitura, no servidor e no site;
// - a interface desenha cada item e cada seção isoladamente (safeHtml).

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

for (const file of ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'game-actions', 'game-server', 'memory-store']) {
  require(path.join(__dirname, '..', 'shared', `${file}.js`));
}
const data = name => require(path.join(__dirname, '..', 'data', `${name}.json`));
const catalogs = {
  monsters: data('monsters').monsters,
  cards: data('cards').cards,
  abilities: data('abilities').abilities,
  elements: data('elements'),
  rules: data('combat_rules'),
  battleEffects: data('battle_effects'),
  discovery: data('discovery')
};
const history = require('./fixtures/catalog-ids.json');
const Game = globalThis.MonCardsGame;
const { handleAction } = globalThis.MonCardsServer;
const { createMemoryStore } = globalThis.MonCardsMemoryStore;
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const groups = {
  species: catalogs.monsters.map(monster => [monster.id, monster]),
  eggs: Object.entries(catalogs.discovery.eggs),
  cards: catalogs.cards.map(card => [card.id, card])
};

for (const [group, entries] of Object.entries(groups)) {
  test(`nenhum id de ${group} que já existiu ficou sem destino`, () => {
    const current = new Set(entries.map(([id]) => id));
    const former = new Map();
    for (const [id, entry] of entries) {
      for (const old of entry.formerIds || []) {
        assert.ok(!current.has(old), `${old} é id atual e também formerIds de ${id}`);
        assert.ok(!former.has(old), `${old} aparece em formerIds de ${former.get(old)} e de ${id}`);
        former.set(old, id);
      }
    }
    for (const id of history[group]) {
      assert.ok(current.has(id) || former.has(id),
        `O id "${id}" saiu do catálogo. Coloque-o em formerIds de quem o substituiu, para as contas antigas continuarem abrindo.`);
    }
    // Ids novos entram no histórico, para que uma remoção futura seja detectada.
    for (const id of current) {
      assert.ok(history[group].includes(id), `Acrescente "${id}" em tests/fixtures/catalog-ids.json (${group}).`);
    }
  });
}

test('toda referência a espécie nos catálogos aponta para uma espécie atual', () => {
  const species = new Set(catalogs.monsters.map(monster => monster.id));
  for (const ability of catalogs.abilities) if (ability.monsterId) assert.ok(species.has(ability.monsterId), `abilities: ${ability.monsterId}`);
  for (const id of catalogs.discovery.starterPool) assert.ok(species.has(id), `starterPool: ${id}`);
  for (const [type, egg] of Object.entries(catalogs.discovery.eggs)) {
    for (const id of Object.keys(egg.weights)) assert.ok(species.has(id), `ovo ${type}: ${id}`);
  }
  for (const id of Object.keys(catalogs.battleEffects.abilityTriggers || {})) assert.ok(species.has(id), `battle_effects: ${id}`);
  for (const milestone of Object.values(globalThis.MonCardsEconomy.economy.streakMilestones)) {
    if (milestone.egg) assert.ok(catalogs.discovery.eggs[milestone.egg], `marco com ovo inexistente: ${milestone.egg}`);
  }
});

test('battleScale, quando existe, é uma escala uniforme razoável', () => {
  for (const monster of catalogs.monsters) {
    if (monster.battleScale === undefined) continue;
    assert.equal(typeof monster.battleScale, 'number', monster.id);
    assert.ok(monster.battleScale >= 0.5 && monster.battleScale <= 1.6, monster.id);
  }
});

function legacyState() {
  return {
    schema: Game.SCHEMA,
    monsters: [
      { id: 'Templário', monsterId: 'Templário', instanceId: 'a', level: 3, xp: 0, active: true, equipment: ['CARD-HP-BRONZE'] },
      { id: 'Ignis', monsterId: 'Ignis', instanceId: 'b', level: 1, xp: 0, active: false, equipment: [] }
    ],
    discoveredSpecies: ['Ignis', 'Templário'],
    discoveryHistory: [{ speciesId: 'Templário', instanceId: 'a' }],
    pendingDiscovery: { speciesId: 'Templário', instanceId: 'a' },
    eggs: { basic: 2, templario: 1, costantheon: 1 },
    rewardsGranted: ['egg:templario'],
    collection: ['CARD-HP-BRONZE']
  };
}

test('upgradeState converte ids antigos e não mexe no resto', () => {
  const old = legacyState();
  const snapshot = JSON.stringify(old);
  const next = Game.upgradeState(old, catalogs);
  assert.equal(JSON.stringify(old), snapshot, 'não altera o estado recebido');
  assert.deepEqual(next.monsters.map(monster => [monster.id, monster.monsterId]), [['Costantheon', 'Costantheon'], ['Ignis', 'Ignis']]);
  assert.deepEqual(next.monsters[0].equipment, ['CARD-HP-BRONZE']);
  assert.deepEqual(next.discoveredSpecies, ['Ignis', 'Costantheon']);
  assert.equal(next.discoveryHistory[0].speciesId, 'Costantheon');
  assert.equal(next.pendingDiscovery.speciesId, 'Costantheon');
  assert.deepEqual(next.eggs, { basic: 2, costantheon: 2 });
  assert.deepEqual(next.rewardsGranted, ['egg:costantheon']);
  // Idempotente, e devolve o mesmo objeto quando não há nada a converter.
  assert.equal(Game.upgradeState(next, catalogs), next);
  assert.deepEqual(Game.upgradeState(Game.upgradeState(old, catalogs), catalogs), next);
});

test('upgradeState nunca lança erro com dados estranhos', () => {
  for (const weird of [null, undefined, 5, 'x', {}, { monsters: null }, { monsters: [null, 7, {}] }, { eggs: null, rewardsGranted: [1, null] }]) {
    assert.doesNotThrow(() => Game.upgradeState(weird, catalogs));
  }
  assert.doesNotThrow(() => Game.upgradeState(legacyState(), {}));
  assert.doesNotThrow(() => Game.upgradeState(legacyState(), null));
});

test('o servidor converte o estado antigo e grava a conversão no próximo commit', async () => {
  const store = createMemoryStore();
  let counter = 0;
  const base = () => ({
    now: Date.parse('2026-12-23T09:00:00Z'),
    catalogs,
    random: () => 0.5,
    randomInt: () => 0,
    uuid: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`
  });
  await handleAction(store, 'u1', 'player.bootstrap', { username: 'antigo', displayName: 'Antigo', timeZone: 'Europe/Rome' }, base());
  const saved = store.db.states.u1.state;
  saved.monsters.push({ id: 'Templário', monsterId: 'Templário', instanceId: 'velho', level: 2, xp: 0, active: false, equipment: [], individualModifiers: saved.monsters[0].individualModifiers });
  saved.eggs.templario = 1;
  const response = await handleAction(store, 'u1', 'rewards.sync', {}, base());
  assert.ok(response.state.monsters.some(monster => monster.instanceId === 'velho' && monster.monsterId === 'Costantheon'));
  assert.equal(response.state.eggs.costantheon, 1);
  assert.equal(store.db.states.u1.state.eggs.templario, undefined);
  assert.ok(store.db.states.u1.state.monsters.every(monster => monster.monsterId !== 'Templário'));
  // E o ovo antigo pode ser aberto pelo id novo.
  const opened = await handleAction(store, 'u1', 'egg.open', { type: 'costantheon' }, base());
  assert.equal(opened.result.discovery.speciesId, 'Costantheon');
});

test('o site desenha cada carta, cada monstro e cada seção isoladamente', () => {
  const app = read('MonCards/js/app.js');
  const battle = read('MonCards/js/battle.js');
  // A seção inteira e os diálogos passam pela proteção.
  assert.match(app, /paint\(app, safeHtml\(/);
  assert.match(app, /renderOverlaySafely\(\);\n\}/);
  assert.doesNotMatch(app.replace(/function renderOverlaySafely[\s\S]*?\n\}\n/, ''), /^\s*renderOverlay\(\);/m);
  // Uma carta com problema vira "Carta indisponível".
  assert.match(app, /function monsterCardHtml[\s\S]*?return safeHtml\(/);
  assert.match(app, /state\.monsters\.map\(monster => safeHtml\(/);
  assert.match(battle, /function challengeRow[\s\S]*?return safeHtml\(/);
  // O site aceita ids antigos e converte o estado recebido.
  assert.match(app, /formerIds/);
  assert.match(app, /App\.state = upgradedState\(player\.state\)/);
  assert.match(app, /next = upgradedState\(next\)/);
  // Erros não tratados viram aviso, em vez de deixar a tela parada.
  assert.match(app, /addEventListener\('unhandledrejection'/);
});

test('a Edge Function usa o mesmo handleAction (com a conversão de ids antigos)', () => {
  const edge = read('supabase/functions/game/index.ts');
  assert.match(edge, /handleAction\(/);
  assert.match(read('shared/game-server.js'), /withStateUpgrade\(rawStore/);
});

test('falhas do banco na Edge Function viram erro 500, sem a mensagem interna', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'supabase', 'functions', 'game', 'index.ts'), 'utf8');
  // O handleAction devolve ao navegador a mensagem de qualquer erro com name 'Error' (regras do jogo).
  // Erros do banco e do Auth precisam de outro nome para não chegarem ao jogador.
  assert.match(source, /class StoreError extends Error/);
  assert.doesNotMatch(source, /throw new Error\(`(Banco de dados|Não foi possível excluir)/);
});

test('nenhum ajuste de entrada (fuso, idioma, ovo da sequência, avisos) impede o jogador de entrar', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../MonCards/js/app.js'), 'utf8');
  // O ovo pendente precisa do catálogo: sem ele, quem tinha 7+ dias de sequência não conseguia entrar.
  const claim = source.slice(source.indexOf('async function claimStreakEggs'), source.indexOf('async function enterGame'));
  assert.match(claim, /makeContext\(\{[^}]*catalogs: C\b/);
  const enter = source.slice(source.indexOf('async function enterGame'), source.indexOf('Não foi possível carregar seu perfil'));
  assert.match(enter, /for \(const step of \[syncTimeZone, syncLanguage, claimStreakEggs, [^\]]*\]\) \{\s*try \{ await step\(\); \} catch/);
});
