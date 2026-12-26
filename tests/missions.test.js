'use strict';

// Missões do Início e linha do tempo da sequência (shared/missions.js + data/missions.json),
// e o registro por dia (state.dayLog) que o servidor grava.

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

for (const file of ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'game-actions', 'game-server', 'memory-store', 'missions']) {
  require(path.join(__dirname, '..', 'shared', `${file}.js`));
}
const data = name => require(path.join(__dirname, '..', 'data', `${name}.json`));
const catalog = data('missions');
const Missions = globalThis.MonCardsMissions;
const { economy } = globalThis.MonCardsEconomy;

test('o catálogo de missões é válido e tem uma missão diária para cada dia da semana de estreia', () => {
  for (const mission of catalog.missions) assert.ok(Missions.validMission(mission), mission.id);
  assert.equal(new Set(catalog.missions.map(mission => mission.id)).size, catalog.missions.length, 'ids únicos');
  const days = catalog.missions.filter(mission => mission.period === 'daily').map(mission => mission.start);
  assert.deepEqual(days, Missions.datesBetween('2026-12-23', '2027-01-31'), 'uma por dia, sem buraco');
  for (const day of days) assert.ok(Missions.activeMissions(catalog, day).weekly, `sem missão semanal em ${day}`);
  for (const day of days) assert.ok(Missions.activeMissions(catalog, day).monthly, `sem missão mensal em ${day}`);
  assert.ok(catalog.missions.some(mission => mission.period === 'weekly'));
});

test('só aparecem os períodos que têm missão valendo', () => {
  const groups = Missions.activeMissions(catalog, '2026-12-23');
  assert.deepEqual(Object.keys(groups), ['daily', 'weekly', 'monthly']);
  assert.equal(groups.daily.length, 1);
  const onlyMonth = { missions: catalog.missions.filter(mission => mission.id === 'mensal-2026-12') };
  assert.deepEqual(Object.keys(Missions.activeMissions(onlyMonth, '2026-12-30')), ['monthly'], 'sem "Missões semanais" vazio depois da semana');
  assert.deepEqual(Missions.activeMissions(catalog, '2027-02-01'), {});
});

test('o progresso usa o registro por dia, o dia de hoje e as batalhas do período', () => {
  const state = {
    daily: { date: '2026-12-24', generalMinutes: 25, languageWords: ['apple'] },
    dayLog: { '2026-12-23': { minutes: 40, reviews: 12 }, '2026-12-24': { minutes: 20, reviews: 3 } },
    streak: { count: 2, lastDate: '2026-12-24' }
  };
  const ctx = { today: '2026-12-24', yesterday: '2026-12-23', userId: 'u1', challenges: [
    { status: 'completed', resolved_at: '2026-12-24T10:00:00Z', challenger_id: 'u1', opponent_id: 'u2' },
    { status: 'declined', resolved_at: '2026-12-24T10:00:00Z', challenger_id: 'u1', opponent_id: 'u2' }
  ] };
  const byId = id => catalog.missions.find(mission => mission.id === id);
  // 24/12: revisar 10 flashcards (só 3 hoje).
  assert.deepEqual(Missions.progress(byId('diaria-2026-12-24'), state, ctx), { value: 3, target: 10, done: false, unit: 'reviews' });
  // 23/12: estudar 20 min (40 no registro) — concluída.
  assert.equal(Missions.progress(byId('diaria-2026-12-23'), state, ctx).done, true);
  // Semana: 40 + 25 (hoje vale o maior entre o registro e o daily) = 65 de 120.
  assert.equal(Missions.progress(byId('semanal-2026-12-23-horas'), state, ctx).value, 65);
  assert.equal(Missions.progress(byId('semanal-2026-12-23-dias'), state, ctx).value, 2);
  assert.equal(Missions.progress(byId('semanal-2026-12-23-batalha'), state, ctx).done, true, 'só batalhas concluídas contam');
});

test('linha do tempo da sequência começa no próximo marco e esconde o ovo como recompensa misteriosa', () => {
  const state = { streak: { count: 5, lastDate: '2026-12-23' }, rewardsGranted: [] };
  const timeline = Missions.streakTimeline(state, economy, { today: '2026-12-23', yesterday: '2026-12-22', count: 5 });
  assert.equal(timeline.current, 5);
  assert.equal(timeline.studiedToday, true);
  assert.deepEqual(timeline.upcoming.map(item => item.days), [7, 10, 14, 21, 30]);
  assert.deepEqual(timeline.upcoming[0], { days: 7, mystery: true, label: 'Recompensa misteriosa', remaining: 2 });
  assert.equal(timeline.upcoming[2].label, 'Baú avançado + Moldura especial');
  // Quem já ganhou o ovo vê o que o marco de 7 dias ainda dá.
  const granted = Missions.streakTimeline({ ...state, rewardsGranted: ['egg:costantheon'] }, economy, { today: '2026-12-23', yesterday: '2026-12-22' });
  assert.equal(granted.upcoming[0].label, 'Baú básico');
  // Sequência quebrada começa do zero; depois do 100, a cada 30 dias.
  const broken = Missions.streakTimeline({ streak: { count: 9, lastDate: '2026-12-01' } }, economy, { today: '2026-12-23', yesterday: '2026-12-22', count: 2 });
  assert.deepEqual([broken.current, broken.upcoming[0].days], [0, 3]);
  const long = Missions.streakTimeline({ streak: { count: 100, lastDate: '2026-12-23' } }, economy, { today: '2026-12-23', yesterday: '2026-12-22', count: 2 });
  assert.deepEqual(long.upcoming.map(item => item.days), [130, 160]);
});

test('o servidor registra minutos, flashcards e palavras de cada dia (e guarda só os últimos dias)', async () => {
  const { handleAction } = globalThis.MonCardsServer;
  const store = globalThis.MonCardsMemoryStore.createMemoryStore();
  const catalogs = {
    monsters: data('monsters').monsters, cards: data('cards').cards, abilities: data('abilities').abilities,
    elements: data('elements'), rules: data('combat_rules'), battleEffects: data('battle_effects'), discovery: data('discovery')
  };
  let now = Date.parse('2026-12-23T09:00:00Z');
  let id = 0;
  const base = () => ({ now, catalogs, random: Math.random, randomInt: n => Math.floor(Math.random() * n), uuid: () => `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}` });
  const act = (action, payload) => handleAction(store, 'u1', action, payload, base());
  await act('player.bootstrap', { username: 'ana', displayName: 'Ana', timeZone: 'UTC' });
  assert.deepEqual(store.db.states.u1.state.dayLog, {});
  await act('study.start');
  now += 30 * 60000;
  await act('study.finish');
  store.db.decks.d1 = { id: 'd1', user_id: 'u1', name: 'Inglês', category: 'Idioma' };
  store.db.decks.d2 = { id: 'd2', user_id: 'u1', name: 'História', category: 'História' };
  store.db.flashcards.c1 = { id: 'c1', user_id: 'u1', deck_id: 'd1', front: 'Apple', back: 'Maçã' };
  store.db.flashcards.c2 = { id: 'c2', user_id: 'u1', deck_id: 'd2', front: '1500', back: 'Brasil' };
  await act('flashcard.review', { cardId: 'c1', rating: 'good' });
  await act('flashcard.review', { cardId: 'c1', rating: 'good' });
  await act('flashcard.review', { cardId: 'c2', rating: 'easy' });
  assert.deepEqual(store.db.states.u1.state.dayLog['2026-12-23'], { minutes: 30, reviews: 3, words: 1 });
  // Estado antigo, sem dayLog: o campo é criado na primeira gravação.
  delete store.db.states.u1.state.dayLog;
  await act('flashcard.review', { cardId: 'c2', rating: 'good' });
  assert.deepEqual(store.db.states.u1.state.dayLog, { '2026-12-23': { reviews: 1 } });
  // Guarda no máximo 62 dias.
  const log = {};
  for (const date of Missions.datesBetween('2026-10-01', '2026-12-22')) log[date] = { minutes: 1 };
  store.db.states.u1.state.dayLog = log;
  await act('flashcard.review', { cardId: 'c2', rating: 'good' });
  const dates = Object.keys(store.db.states.u1.state.dayLog).sort();
  assert.equal(dates.length, 62);
  assert.equal(dates.at(-1), '2026-12-23');
});
