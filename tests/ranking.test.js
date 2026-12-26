'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

for (const file of ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'ranking', 'notifications', 'game-actions', 'game-server', 'memory-store']) {
  require(path.join(__dirname, '..', 'shared', `${file}.js`));
}
const data = name => require(path.join(__dirname, '..', 'data', `${name}.json`));
const catalogs = {
  monsters: data('monsters').monsters, cards: data('cards').cards, abilities: data('abilities').abilities,
  elements: data('elements'), rules: data('combat_rules'), battleEffects: data('battle_effects'), discovery: data('discovery')
};
const Ranking = globalThis.MonCardsRanking;
const { handleAction } = globalThis.MonCardsServer;
const { createMemoryStore } = globalThis.MonCardsMemoryStore;
const START = Date.parse('2026-12-28T09:00:00Z');

const characters = data('characters').characters;

function world(extra = {}) {
  const store = createMemoryStore();
  const clock = { now: START };
  const notices = [];
  let counter = 0;
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const act = (user, action, payload) => handleAction(store, user, action, payload, {
    now: clock.now, catalogs: { ...catalogs, ...extra }, random, randomInt: n => Math.floor(random() * n),
    uuid: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    notify: event => notices.push(event)
  });
  return { store, clock, act, notices };
}

async function join(w, id, level = 10, team = true) {
  await w.act(id, 'player.bootstrap', { username: `jogador_${id}`, displayName: id, timeZone: 'Europe/Rome' });
  const { state } = w.store.db.states[id];
  if (team) {
    state.monsters = ['Ignis', 'Aquilo', 'Sylvi'].map((species, index) => ({
      ...state.monsters[0], id: species, monsterId: species, instanceId: `inst-${String(index + 1).repeat(32)}`, level, active: true, equipment: []
    }));
  }
  return state;
}

test('troféus: ~30 na vitória e ~20 na derrota, ajustados pela diferença e nunca abaixo de zero', () => {
  assert.equal(Ranking.trophyChange('win', 500, 500), 30);
  assert.equal(Ranking.trophyChange('loss', 500, 500), -20);
  assert.ok(Ranking.trophyChange('win', 500, 900) > 30);
  assert.equal(Ranking.trophyChange('win', 2000, 0), 15);
  assert.equal(Ranking.trophyChange('loss', 2000, 0), -30);
  assert.equal(Ranking.trophyChange('loss', 5, 5), -5);
  assert.equal(Ranking.trophyChange('draw', 500, 900), 0);
});

test('ligas e virada da temporada: só o que passa de 1000 cai pela metade, uma vez por mês', () => {
  assert.equal(Ranking.leagueFor(0).id, 'madeira');
  assert.equal(Ranking.leagueFor(300).id, 'bronze');
  assert.equal(Ranking.leagueFor(9999).id, 'mestre');
  assert.equal(Ranking.leagueFor(9999).next, null);
  const saved = { season: '2026-12', trophies: 1800, best: 1900, wins: 9, totalWins: 40 };
  assert.equal(Ranking.current(saved, '2026-12').wins, 9);
  const january = Ranking.current(saved, '2027-01');
  assert.deepEqual([january.trophies, january.wins, january.totalWins, january.best], [1400, 0, 40, 1900]);
  assert.equal(Ranking.current(saved, '2027-02').trophies, 1200);
  assert.equal(Ranking.current({ ...saved, trophies: 700 }, '2027-02').trophies, 700);
  assert.equal(Ranking.seasonEnd('2026-12'), Date.UTC(2027, 0, 1));
  for (const odd of [null, undefined, 'x', { season: 5, trophies: -3, wins: 'a' }]) assert.equal(Ranking.current(odd, '2026-12').trophies, 0);
});

test('batalha ranqueada: só quem joga muda, sem moedas nem medalhas', async () => {
  const w = world();
  await join(w, 'ana', 40);
  await join(w, 'bia', 1);
  const coins = w.store.db.states.ana.state.profile.coins;
  const before = JSON.stringify(w.store.db.states.bia);
  const { result, state } = await w.act('ana', 'ranked.battle');
  assert.equal(result.outcome, 'win');
  assert.equal(result.change, 30);
  assert.equal(result.opponent.name, 'bia');
  assert.ok(result.battle.log.length && result.battle.teams.length === 2);
  assert.deepEqual([state.profile.coins, state.profile.medals], [coins, 0]);
  assert.equal(state.ranked.trophies, 30);
  assert.equal(JSON.stringify(w.store.db.states.bia), before);
  assert.deepEqual([w.store.db.ranking.ana.trophies, w.store.db.ranking.ana.total_wins], [30, 1]);
  assert.equal(w.store.db.ranking.bia, undefined);
  assert.equal(w.notices.length, 0);
});

test('limite do dia: cinco batalhas, mais uma a cada 20 minutos de estudo', async () => {
  const w = world();
  await join(w, 'ana', 20);
  await join(w, 'bia', 20);
  for (let i = 0; i < 5; i++) await w.act('ana', 'ranked.battle');
  await assert.rejects(w.act('ana', 'ranked.battle'), /batalhas ranqueadas de hoje/);
  await w.act('ana', 'study.start', { minutes: 20 });
  await assert.rejects(w.act('ana', 'ranked.battle'), /sessão de estudo/);
  w.clock.now += 20 * 60000;
  await w.act('ana', 'study.finish');
  await w.act('ana', 'ranked.battle');
  await assert.rejects(w.act('ana', 'ranked.battle'), /batalhas ranqueadas de hoje/);
  w.clock.now += 86400000;
  await w.act('ana', 'ranked.battle');
});

test('adversário: pula equipes que não podem lutar e evita repetir o último', async () => {
  const w = world();
  await join(w, 'ana', 10);
  await assert.rejects(w.act('ana', 'ranked.battle'), /Ainda não há outro jogador/);
  await join(w, 'solo', 10, false);
  const repeated = await join(w, 'repetido', 10);
  repeated.monsters[1].monsterId = repeated.monsters[1].id = 'Ignis';
  await assert.rejects(w.act('ana', 'ranked.battle'), /Ainda não há outro jogador/);
  await join(w, 'bia', 10);
  await join(w, 'caio', 10);
  const met = [];
  for (let i = 0; i < 4; i++) met.push((await w.act('ana', 'ranked.battle')).result.opponent.name);
  for (let i = 1; i < met.length; i++) assert.notEqual(met[i], met[i - 1]);
});

test('personagens: lutam sem outro jogador, sem repetir o último, valem troféus e não entram no ranking', async () => {
  const w = world({ characters });
  await join(w, 'ana', 40);
  const met = [];
  for (let i = 0; i < 5; i++) {
    const { result, state } = await w.act('ana', 'ranked.battle');
    const character = characters.find(item => item.id === result.opponent.character);
    assert.deepEqual([result.opponent.name, result.opponent.username, result.opponent.trophies], [character.name, null, character.trophies]);
    assert.equal(result.outcome, 'win');
    assert.ok(result.change >= 15);
    assert.deepEqual(result.battle.teams[1].map(monster => monster.id), character.team.map(member => member.monsterId));
    assert.equal(state.ranked.lastOpponent, `character:${character.id}`);
    met.push(character.id);
  }
  for (let i = 1; i < met.length; i++) assert.notEqual(met[i], met[i - 1]);
  assert.deepEqual(Object.keys(w.store.db.ranking), ['ana']);
  assert.deepEqual(Object.keys(w.store.db.states), ['ana']);
});

test('personagens: dividem o sorteio com jogadores reais e os distantes ficam de fora', async () => {
  const w = world({ characters });
  const ana = await join(w, 'ana', 10);
  await join(w, 'bia', 10);
  await join(w, 'caio', 10);
  const seen = { real: 0, character: 0 };
  for (let day = 0; day < 6; day++, w.clock.now += 86400000) for (let i = 0; i < 5; i++) {
    const { opponent } = (await w.act('ana', 'ranked.battle')).result;
    seen[opponent.character ? 'character' : 'real']++;
    w.store.db.states.ana.state.ranked.trophies = 0;
    if (opponent.character) assert.ok(['toby', 'lina'].includes(opponent.character), opponent.character);
  }
  assert.ok(seen.real > 5 && seen.character > 5, JSON.stringify(seen));
  w.store.db.states.ana.state.ranked.trophies = 1500;
  for (let i = 0; i < 5; i++) {
    assert.equal((await w.act('ana', 'ranked.battle')).result.opponent.character, undefined);
    w.store.db.states.ana.state.ranked.trophies = 1500;
  }
});

test('conta antiga, sem os campos novos, disputa o ranking normalmente', async () => {
  const w = world();
  const old = await join(w, 'ana', 10);
  delete old.ranked;
  delete old.daily.rankedUsed;
  await join(w, 'bia', 10);
  const { state } = await w.act('ana', 'ranked.battle');
  assert.equal(state.daily.rankedUsed, 1);
});

test('desafios avisam quem precisa saber, só depois de gravados', async () => {
  const w = world();
  await join(w, 'ana', 10);
  await join(w, 'bia', 10);
  const first = await w.act('ana', 'challenge.create', { opponent: 'jogador_bia' });
  await w.act('bia', 'challenge.accept', { challengeId: first.result.challengeId });
  const second = await w.act('ana', 'challenge.create', { opponent: 'jogador_bia' });
  await w.act('bia', 'challenge.decline', { challengeId: second.result.challengeId });
  await assert.rejects(w.act('ana', 'challenge.create', { opponent: 'ninguem' }));
  assert.deepEqual(w.notices.map(item => [item.userId, item.kind]), [['bia', 'incoming'], ['ana', 'result'], ['bia', 'incoming'], ['ana', 'declined']]);
});
