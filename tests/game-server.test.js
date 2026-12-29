'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

for (const file of ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'missions', 'game-actions', 'ranking', 'game-server', 'memory-store']) {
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
  discovery: data('discovery'),
  missions: data('missions')
};
const { handleAction, localDate, previousDate } = globalThis.MonCardsServer;
const { createMemoryStore } = globalThis.MonCardsMemoryStore;
const Game = globalThis.MonCardsGame;

const START = Date.parse('2026-12-22T09:00:00Z');
const MIN = 60000;
const DAY = 86400000;

function seededRandom(seed = 1) {
  let value = seed;
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value / 2147483648;
  };
}

function world() {
  const store = createMemoryStore();
  const random = seededRandom(7);
  let counter = 0;
  const clock = { now: START };
  const base = () => ({
    now: clock.now,
    catalogs,
    random,
    randomInt: n => Math.floor(random() * n),
    uuid: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`
  });
  const act = (userId, action, payload) => handleAction(store, userId, action, payload, base());
  return { store, clock, act };
}

async function player(w, userId, username, extra = null) {
  await w.act(userId, 'player.bootstrap', { username, displayName: username.toUpperCase(), timeZone: 'Europe/Rome' });
  if (extra) {
    const saved = w.store.db.states[userId];
    extra(saved.state);
  }
  return w.store.db.states[userId].state;
}

function giveTeam(state) {
  const base = state.monsters[0];
  state.monsters = ['Ignis', 'Aquilo', 'Sylvi'].map((id, index) => ({
    ...base,
    id,
    monsterId: id,
    instanceId: `inst-${String(index + 1).repeat(32)}`,
    level: 10,
    active: true,
    equipment: []
  }));
}

test('perfil novo começa com 80 moedas, um monstro inicial e os itens preservados', async () => {
  const w = world();
  const state = await player(w, 'u1', 'ana');
  assert.equal(state.profile.coins, 80);
  assert.equal(state.monsters.length, 1);
  assert.ok(catalogs.discovery.starterPool.includes(state.monsters[0].monsterId));
  assert.deepEqual(state.items, { 'ITEM-POTION-S': 2, 'ITEM-FUSION-DUST': 3 });
  assert.equal(w.store.db.profiles.u1.username, 'ana');
  const again = await w.act('u1', 'player.bootstrap', { username: 'outro' });
  assert.equal(again.result.created, false);
  await assert.rejects(w.act('u2', 'player.bootstrap', { username: 'ana' }), /já está em uso/);
  await assert.rejects(w.act('u3', 'player.bootstrap', { username: 'A!' }), /nome de usuário/);
});

test('estudo usa o horário do servidor: 10 XP e 5 moedas por bloco de 10 minutos', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  await w.act('u1', 'study.start');
  w.clock.now += 25 * MIN;
  const { state, result } = await w.act('u1', 'study.finish');
  assert.equal(result.reward.blocks, 2);
  assert.equal(state.profile.coins, 90);
  assert.equal(state.daily.generalXp, 20);
  assert.equal(state.activeStudySession, null);
  await assert.rejects(w.act('u1', 'study.finish'), /Nenhuma sessão/);
  assert.equal(state.streak.count, 1, '20 minutos contam para a sequência');
});

test('o limite diário de 120 minutos é respeitado', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  await w.act('u1', 'study.start');
  w.clock.now += 300 * MIN;
  const { state, result } = await w.act('u1', 'study.finish');
  assert.equal(result.reward.creditedMinutes, 120);
  assert.equal(result.reward.coins, 60);
  assert.equal(state.profile.coins, 140);
});

test('marcos de sequência voltam a valer depois que a sequência quebra', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  const studyDay = async () => {
    await w.act('u1', 'study.start');
    w.clock.now += 20 * MIN;
    const response = await w.act('u1', 'study.finish');
    w.clock.now += DAY - 20 * MIN;
    return response;
  };
  await studyDay();
  await studyDay();
  const third = await studyDay();
  assert.equal(third.result.milestone.days, 3);
  assert.equal(third.result.milestone.coins, 50);
  w.clock.now += 3 * DAY;
  const restarted = await studyDay();
  assert.equal(restarted.state.streak.count, 1);
  assert.deepEqual(restarted.state.streak.claimed, []);
  await studyDay();
  const again = await studyDay();
  assert.equal(again.result.milestone?.coins, 50);
});

test('baús cobram o preço e aplicam a proteção contra azar', async () => {
  const w = world();
  await player(w, 'u1', 'ana', state => { state.profile.coins = 1000; });
  const { state, result } = await w.act('u1', 'chest.open', { type: 'intermediario' });
  assert.equal(state.profile.coins, 925);
  assert.equal(result.cards.length, 3);
  assert.equal(state.collection.length, 3);
  await assert.rejects(w.act('u1', 'chest.open', { type: 'lendario' }), /desconhecido/);
  w.store.db.states.u1.state.profile.coins = 10;
  await assert.rejects(w.act('u1', 'chest.open', { type: 'basico' }), /insuficientes/);
});

test('fusão exige três cartas iguais e não perde cartas quando falha', async () => {
  const w = world();
  const bronze = catalogs.cards.find(card => card.rarity === 'Bronze');
  await player(w, 'u1', 'ana', state => { state.collection = [bronze.id, bronze.id]; });
  await assert.rejects(w.act('u1', 'card.fuse', { cardId: bronze.id }), /três cartas/);
  assert.equal(w.store.db.states.u1.state.collection.length, 2);
  w.store.db.states.u1.state.collection.push(bronze.id);
  const { state, result } = await w.act('u1', 'card.fuse', { cardId: bronze.id });
  assert.equal(state.collection.length, 1);
  assert.equal(catalogs.cards.find(card => card.id === result.cardId).rarity, 'Prata');
  assert.equal(state.profile.coins, 70);
});

test('equipar respeita espaços por nível e compatibilidade de elemento', async () => {
  const w = world();
  const universal = catalogs.cards.find(card => card.compatibility === 'universal');
  await player(w, 'u1', 'ana', state => { state.collection = [universal.id, universal.id]; });
  const instanceId = w.store.db.states.u1.state.monsters[0].instanceId;
  await assert.rejects(w.act('u1', 'card.equip', { instanceId, cardId: universal.id }), /espaço/);
  w.store.db.states.u1.state.monsters[0].level = 5;
  const equipped = await w.act('u1', 'card.equip', { instanceId, cardId: universal.id });
  assert.deepEqual(equipped.state.monsters[0].equipment, [universal.id]);
  const removed = await w.act('u1', 'card.unequip', { instanceId, slot: 0 });
  assert.equal(removed.state.collection.length, 2);
});

test('palavras de idioma pagam 1 XP e 2 moedas uma vez por dia', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  w.store.db.decks.d1 = { id: 'd1', user_id: 'u1', name: 'Inglês', category: 'Idioma' };
  w.store.db.decks.d2 = { id: 'd2', user_id: 'u1', name: 'História', category: 'História' };
  w.store.db.flashcards.c1 = { id: 'c1', user_id: 'u1', deck_id: 'd1', front: 'Apple', back: 'Maçã' };
  w.store.db.flashcards.c2 = { id: 'c2', user_id: 'u1', deck_id: 'd2', front: '1500', back: 'Brasil' };
  const first = await w.act('u1', 'flashcard.review', { cardId: 'c1', rating: 'good' });
  assert.equal(first.result.reward.status, 'rewarded');
  assert.equal(first.state.profile.coins, 82);
  const repeat = await w.act('u1', 'flashcard.review', { cardId: 'c1', rating: 'good' });
  assert.equal(repeat.result.reward.status, 'already');
  assert.equal(w.store.db.flashcards.c1.reviews, 2);
  const other = await w.act('u1', 'flashcard.review', { cardId: 'c2', rating: 'easy' });
  assert.equal(other.result.reward.status, 'not-language');
  await assert.rejects(w.act('u2', 'flashcard.review', { cardId: 'c1', rating: 'good' }), /perfil|não encontrado/);
});

test('desafio retém a aposta, o servidor roda a batalha e paga o vencedor', async () => {
  const w = world();
  await player(w, 'a', 'ana', state => { giveTeam(state); state.profile.coins = 100; });
  await player(w, 'b', 'bia', state => { giveTeam(state); state.profile.coins = 100; });
  const created = await w.act('a', 'challenge.create', { opponent: 'bia', bet: 40, mode: 'normal' });
  assert.equal(created.state.profile.coins, 60);
  const id = created.result.challengeId;
  await assert.rejects(w.act('a', 'challenge.accept', { challengeId: id }), /não é para você/);
  const accepted = await w.act('b', 'challenge.accept', { challengeId: id });
  const challenge = w.store.db.challenges[id];
  assert.equal(challenge.status, 'completed');
  assert.ok(Array.isArray(challenge.result.log) && challenge.result.log.length > 0);
  const coins = [w.store.db.states.a.state.profile.coins, w.store.db.states.b.state.profile.coins];
  assert.equal(coins[0] + coins[1], 200, 'a soma das moedas se conserva');
  if (accepted.result.winnerId === 'a') assert.deepEqual(coins, [140, 60]);
  else if (accepted.result.winnerId === 'b') assert.deepEqual(coins, [60, 140]);
  else assert.deepEqual(coins, [100, 100]);
  await assert.rejects(w.act('b', 'challenge.accept', { challengeId: id }), /encerrado/);
});

test('recusar, cancelar ou expirar devolve a aposta a quem desafiou', async () => {
  const w = world();
  await player(w, 'a', 'ana', state => { giveTeam(state); state.profile.coins = 100; });
  await player(w, 'b', 'bia', state => { giveTeam(state); state.profile.coins = 5; });
  const c1 = (await w.act('a', 'challenge.create', { opponent: 'bia', bet: 30 })).result.challengeId;
  await assert.rejects(w.act('b', 'challenge.accept', { challengeId: c1 }), /insuficientes/);
  await w.act('b', 'challenge.decline', { challengeId: c1 });
  assert.equal(w.store.db.states.a.state.profile.coins, 100);
  const c2 = (await w.act('a', 'challenge.create', { opponent: 'bia', bet: 30 })).result.challengeId;
  await w.act('a', 'challenge.cancel', { challengeId: c2 });
  assert.equal(w.store.db.states.a.state.profile.coins, 100);
  const c3 = (await w.act('a', 'challenge.create', { opponent: 'bia', bet: 30 })).result.challengeId;
  w.clock.now += 8 * DAY;
  await assert.rejects(w.act('b', 'challenge.accept', { challengeId: c3 }), /expirou/);
  assert.equal(w.store.db.challenges[c3].status, 'expired');
  assert.equal(w.store.db.states.a.state.profile.coins, 100);
  await assert.rejects(w.act('a', 'challenge.create', { opponent: 'ana' }), /si mesmo/);
  await assert.rejects(w.act('a', 'challenge.create', { opponent: 'bia', bet: 51 }), /aposta/i);
  w.store.db.states.a.state.profile.coins = 20;
  await assert.rejects(w.act('a', 'challenge.create', { opponent: 'bia', bet: 50 }), /insuficientes/);
});

test('desafios enviados que expiraram devolvem a aposta e liberam o limite ao desafiar de novo', async () => {
  const w = world();
  await player(w, 'a', 'ana', state => { giveTeam(state); state.profile.coins = 100; });
  await player(w, 'b', 'bia', state => { giveTeam(state); });
  for (let i = 0; i < 5; i++) await w.act('a', 'challenge.create', { opponent: 'bia', bet: 10 });
  assert.equal(w.store.db.states.a.state.profile.coins, 50);
  await assert.rejects(w.act('a', 'challenge.create', { opponent: 'bia', bet: 10 }), /aguardando resposta/);
  w.clock.now += 8 * DAY;
  await w.act('a', 'challenge.create', { opponent: 'bia', bet: 10 });
  const statuses = Object.values(w.store.db.challenges).map(c => c.status).sort();
  assert.deepEqual(statuses, ['expired', 'expired', 'expired', 'expired', 'expired', 'pending']);
  assert.equal(w.store.db.states.a.state.profile.coins, 90);
});

test('excluir a conta devolve apostas pendentes de outros jogadores', async () => {
  const w = world();
  await player(w, 'a', 'ana', state => { giveTeam(state); state.profile.coins = 100; });
  await player(w, 'b', 'bia', state => { giveTeam(state); });
  await w.act('a', 'challenge.create', { opponent: 'bia', bet: 50 });
  await assert.rejects(w.act('b', 'account.delete', { confirm: 'sim' }), /Confirmação/);
  await w.act('b', 'account.delete', { confirm: 'EXCLUIR' });
  assert.equal(w.store.db.states.a.state.profile.coins, 100);
  assert.equal(w.store.db.profiles.b, undefined);
});

test('uma gravação concorrente é detectada e a ação é repetida com os dados novos', async () => {
  const w = world();
  await player(w, 'u1', 'ana', state => { state.profile.coins = 300; });
  const original = w.store.getPlayer;
  let interfered = false;
  w.store.getPlayer = async userId => {
    const result = await original(userId);
    if (!interfered) {
      interfered = true;
      w.store.db.states.u1.version += 1;
      w.store.db.states.u1.state.profile.coins = 200;
    }
    return result;
  };
  const { state } = await w.act('u1', 'chest.open', { type: 'basico' });
  assert.equal(state.profile.coins, 170, 'a segunda tentativa parte das 200 moedas atuais');
});

test('as regras não alteram o estado recebido', () => {
  const ctx = { catalogs, now: START, today: '2026-12-22', yesterday: '2026-12-21', random: () => 0.5, randomInt: () => 0, uuid: () => 'x' };
  const state = Game.createInitialState(ctx, { timeZone: 'UTC' });
  state.profile.coins = 500;
  const before = JSON.stringify(state);
  Game.applyAction(state, 'chest.open', { type: 'basico' }, ctx);
  assert.equal(JSON.stringify(state), before);
});

test('datas seguem o fuso do jogador e o dia anterior não depende de 24 horas', () => {
  assert.equal(localDate(Date.parse('2026-12-21T23:30:00Z'), 'Europe/Rome'), '2026-12-22');
  assert.equal(localDate(Date.parse('2026-12-21T23:30:00Z'), 'America/Sao_Paulo'), '2026-12-21');
  assert.equal(previousDate('2026-03-30'), '2026-03-29');
  assert.equal(previousDate('2026-03-01'), '2026-02-28');
  assert.equal(localDate(0, 'Fuso/Inexistente'), '1970-01-01');
});

test('ovo repetido não entra na equipe ativa e a equipe não aceita a mesma espécie duas vezes', async () => {
  const w = world();
  await player(w, 'u1', 'ana', state => { state.profile.coins = 1000; });
  const starter = w.store.db.states.u1.state.monsters[0].monsterId;
  const original = catalogs.discovery.eggs.basic.weights;
  catalogs.discovery.eggs.basic.weights = { [starter]: 1 };
  try {
    await w.act('u1', 'egg.buy', { type: 'basic' });
    await w.act('u1', 'egg.open', { type: 'basic' });
  } finally {
    catalogs.discovery.eggs.basic.weights = original;
  }
  const state = w.store.db.states.u1.state;
  assert.equal(state.monsters.length, 2, 'a duplicata foi mantida como outro exemplar');
  assert.deepEqual(state.monsters.map(monster => monster.active), [true, false]);
  await assert.rejects(
    w.act('u1', 'monster.setActive', { instanceId: state.monsters[1].instanceId, active: true }),
    /mesma espécie/
  );
});

test('conta antiga com espécie repetida na equipe: não desafia e o desafio pendente é devolvido', async () => {
  const w = world();
  const repeat = state => {
    giveTeam(state);
    state.monsters[1] = { ...state.monsters[1], id: 'Ignis', monsterId: 'Ignis' };
    state.profile.coins = 100;
  };
  await player(w, 'a', 'ana', repeat);
  await player(w, 'b', 'bia', state => { giveTeam(state); state.profile.coins = 100; });
  await assert.rejects(w.act('a', 'challenge.create', { opponent: 'bia', bet: 10 }), /mesma espécie/);
  // Desafio criado antes da correção, com a equipe repetida: ao aceitar, é cancelado e a aposta volta.
  w.store.db.states.a.state.monsters[1] = { ...w.store.db.states.a.state.monsters[1], id: 'Aquilo', monsterId: 'Aquilo' };
  const id = (await w.act('a', 'challenge.create', { opponent: 'bia', bet: 30 })).result.challengeId;
  w.store.db.states.a.state.monsters[1] = { ...w.store.db.states.a.state.monsters[1], id: 'Ignis', monsterId: 'Ignis' };
  await assert.rejects(w.act('b', 'challenge.accept', { challengeId: id }), /cancelado e a aposta devolvida/);
  assert.equal(w.store.db.challenges[id].status, 'cancelled');
  assert.equal(w.store.db.states.a.state.profile.coins, 100);
  assert.equal(w.store.db.states.b.state.profile.coins, 100);
  // Quem aceita com a equipe repetida recebe um aviso claro, e o desafio continua aberto.
  const other = (await w.act('b', 'challenge.create', { opponent: 'ana', bet: 0 })).result.challengeId;
  await assert.rejects(w.act('a', 'challenge.accept', { challengeId: other }), /mesma espécie/);
  assert.equal(w.store.db.challenges[other].status, 'pending');
});

test('a categoria Idioma vale com maiúsculas, minúsculas e espaços', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  w.store.db.decks.d1 = { id: 'd1', user_id: 'u1', name: 'Inglês', category: ' idioma ' };
  w.store.db.flashcards.c1 = { id: 'c1', user_id: 'u1', deck_id: 'd1', front: 'Apple', back: 'Maçã' };
  const review = await w.act('u1', 'flashcard.review', { cardId: 'c1', rating: 'good' });
  assert.equal(review.result.reward.status, 'rewarded');
});

test('palavra de idioma paga mesmo sem monstro que possa evoluir (como o estudo geral)', async () => {
  const w = world();
  await player(w, 'u1', 'ana', state => { state.monsters.forEach(monster => { monster.level = 50; monster.xp = 0; }); });
  w.store.db.decks.d1 = { id: 'd1', user_id: 'u1', name: 'Inglês', category: 'Idioma' };
  w.store.db.flashcards.c1 = { id: 'c1', user_id: 'u1', deck_id: 'd1', front: 'Apple', back: 'Maçã' };
  const { state, result } = await w.act('u1', 'flashcard.review', { cardId: 'c1', rating: 'good' });
  assert.equal(result.reward.status, 'rewarded');
  assert.equal(result.reward.monstersGotXp, false);
  assert.equal(state.profile.coins, 82);
  assert.equal(state.totalXp, 1);
  assert.equal(state.daily.languageXp, 1);
  assert.equal(state.monsters[0].level, 50);
});

test('o tempo informado ao finalizar o cronômetro só pode diminuir o registro', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  await w.act('u1', 'study.start');
  w.clock.now += 300 * MIN;
  await assert.rejects(w.act('u1', 'study.finish', { minutes: -5 }), /inválido/);
  const forgotten = await w.act('u1', 'study.finish', { minutes: 30 });
  assert.equal(forgotten.result.reward.creditedMinutes, 30);
  assert.equal(forgotten.state.totalMinutes, 30);
  await w.act('u1', 'study.start');
  w.clock.now += 20 * MIN;
  const more = await w.act('u1', 'study.finish', { minutes: 999 });
  assert.equal(more.result.reward.elapsedMinutes, 20, 'não dá para informar mais do que passou');
});

test('sessão com duração escolhida: o tempo pontuado não passa da duração', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  for (const minutes of [0, -10, 1.5, 241, '30 min']) {
    await assert.rejects(w.act('u1', 'study.start', { minutes }), /Duração da sessão de estudo inválida/);
  }
  const started = await w.act('u1', 'study.start', { minutes: 30 });
  assert.equal(started.state.activeStudySession.targetMinutes, 30);
  // Pedir de novo não troca a sessão aberta.
  const again = await w.act('u1', 'study.start', { minutes: 90 });
  assert.equal(again.state.activeStudySession.targetMinutes, 30);
  // Fechou o site e só voltou 5 horas depois: valem os 30 minutos escolhidos.
  w.clock.now += 300 * MIN;
  const late = await w.act('u1', 'study.finish');
  assert.equal(late.result.reward.elapsedMinutes, 30);
  assert.equal(late.result.reward.creditedMinutes, 30);
  assert.equal(late.state.activeStudySession, null);
  // Encerrou antes: vale o tempo que passou.
  await w.act('u1', 'study.start', { minutes: 60 });
  w.clock.now += 25 * MIN;
  const early = await w.act('u1', 'study.finish');
  assert.equal(early.result.reward.elapsedMinutes, 25);
  // Sessão antiga, sem duração, continua igual.
  await w.act('u1', 'study.start');
  w.clock.now += 50 * MIN;
  const legacy = await w.act('u1', 'study.finish');
  assert.equal(legacy.result.reward.elapsedMinutes, 50);
});

test('fuso horário: troca no máximo a cada 3 dias e viajar para o oeste não zera o dia nem a sequência', async () => {
  const w = world();
  await w.act('u1', 'player.bootstrap', { username: 'ana', displayName: 'Ana', timeZone: 'Asia/Tokyo' });
  // 18:00 em Tóquio (22/12): estuda 25 min.
  await w.act('u1', 'study.start');
  w.clock.now += 25 * MIN;
  await w.act('u1', 'study.finish');
  // Seis horas depois já é 23/12 em Tóquio: estuda de novo, sequência 2.
  w.clock.now += 6 * 60 * MIN;
  await w.act('u1', 'study.start');
  w.clock.now += 25 * MIN;
  const tokyo = await w.act('u1', 'study.finish');
  assert.equal(tokyo.state.daily.date, '2026-12-23');
  assert.equal(tokyo.state.streak.count, 2);
  await assert.rejects(w.act('u1', 'settings.timeZone', { timeZone: 'Marte/Base' }), /inválido/);
  // Viaja para Los Angeles, onde ainda é 22/12.
  const moved = await w.act('u1', 'settings.timeZone', { timeZone: 'America/Los_Angeles' });
  assert.equal(moved.result.changed, true);
  const again = await w.act('u1', 'settings.timeZone', { timeZone: 'Europe/Rome' });
  assert.deepEqual([again.result.changed, again.result.waiting], [false, true]);
  await w.act('u1', 'study.start');
  w.clock.now += 25 * MIN;
  const la = await w.act('u1', 'study.finish');
  assert.equal(la.state.timeZone, 'America/Los_Angeles');
  assert.equal(la.state.daily.date, '2026-12-23', 'o dia já registrado continua valendo');
  assert.equal(la.state.daily.generalMinutes, 50, 'os limites do dia não foram zerados');
  assert.equal(la.state.streak.count, 2, 'a sequência não quebrou');
  w.clock.now += 3 * DAY;
  const later = await w.act('u1', 'settings.timeZone', { timeZone: 'Europe/Rome' });
  assert.equal(later.result.changed, true);
});

test('batalha com dois monstros: tamanhos iguais no desafio e na ranqueada, e um só não basta', async () => {
  const w = world();
  const withTeam = n => state => {
    state.profile.coins = 100;
    state.monsters = catalogs.monsters.slice(0, 3).map((monster, index) => ({ ...state.monsters[0], instanceId: `${state.monsters[0].instanceId}-${index}`, monsterId: monster.id, speciesId: monster.id, level: 10, active: index < n, equipment: [] }));
  };
  await player(w, 'u1', 'ana', withTeam(2));
  await player(w, 'u2', 'bia', withTeam(3));
  await player(w, 'u3', 'caio', withTeam(1));
  await assert.rejects(w.act('u3', 'challenge.create', { opponent: 'ana', bet: 0 }), /pelo menos dois/);
  const fight = async (from, to, toName) => {
    const { result } = await w.act(from, 'challenge.create', { opponent: toName, bet: 10 });
    await w.act(to, 'challenge.accept', { challengeId: result.challengeId });
    return w.store.db.challenges[result.challengeId].result;
  };
  for (const battle of [await fight('u1', 'u2', 'bia'), await fight('u2', 'u1', 'ana')]) {
    assert.deepEqual(battle.teams.map(team => team.length), [2, 2]);
    assert.deepEqual(battle.teamsInput.map(team => team.length), [2, 2]);
    assert.ok([0, 1, null].includes(battle.winner));
  }
  assert.equal(w.store.db.states.u2.state.monsters.filter(monster => monster.active).length, 3, 'o terceiro continua ativo');
  for (const id of ['u1', 'u2']) {
    const { result } = await w.act(id, 'ranked.battle', {});
    assert.deepEqual(result.battle.teams.map(team => team.length), [2, 2]);
  }
  await assert.rejects(w.act('u3', 'ranked.battle', {}), /pelo menos dois/);
  w.store.db.states.u1.state.monsters[2].active = true;
  assert.deepEqual((await fight('u1', 'u2', 'bia')).teams.map(team => team.length), [3, 3], 'dois lados com três: 3×3');
});

test('presente temporário desligado: ninguém recebe moedas', async () => {
  const w = world();
  await player(w, 'u1', 'ana');
  const before = w.store.db.states.u1.state.profile.coins;
  await assert.rejects(w.act('u1', 'gift.claim', {}), /encerrado/);
  assert.equal(w.store.db.states.u1.state.profile.coins, before);
});

test('Brilhos: estudo e missões pagam uma vez só, e a loja cobra o preço', async () => {
  const w = world();
  w.clock.now = Date.parse('2026-12-25T09:00:00Z');
  await player(w, 'u1', 'ana', state => { delete state.profile.brilhos; delete state.missionsClaimed; });
  await w.act('u1', 'study.start', { minutes: 30 });
  w.clock.now += 30 * MIN;
  const studied = await w.act('u1', 'study.finish', {});
  assert.equal(studied.state.profile.brilhos, 3);
  const claimed = await w.act('u1', 'missions.claim', {});
  assert.equal(claimed.result.missions, 1);
  assert.equal(claimed.state.profile.brilhos, 6);
  assert.equal(claimed.result.coins, 20);
  assert.equal(claimed.state.profile.coins - studied.state.profile.coins, 20);
  const again = await w.act('u1', 'missions.claim', {}).then(r => r.state, () => w.store.db.states.u1.state);
  assert.equal(again.profile.brilhos, 6, 'a mesma missão não paga duas vezes');
  assert.equal(again.profile.coins, claimed.state.profile.coins);

  await assert.rejects(w.act('u1', 'ornament.buy', { id: 'santuario-flores' }), /Brilhos insuficientes/);
  w.store.db.states.u1.state.profile.brilhos = 90;
  const bought = await w.act('u1', 'ornament.buy', { id: 'santuario-flores' });
  assert.equal(bought.state.profile.brilhos, 70);
  await assert.rejects(w.act('u1', 'ornament.buy', { id: 'santuario-flores' }));
  await assert.rejects(w.act('u1', 'ornament.buy', { id: 'nao-existe' }));
  const instanceId = bought.state.monsters[0].instanceId;
  const shiny = await w.act('u1', 'monster.shine', { instanceId });
  assert.equal(shiny.state.profile.brilhos, 10);
  assert.equal(shiny.state.monsters[0].shine, true);
  await assert.rejects(w.act('u1', 'monster.shine', { instanceId }), /já é brilhante/);
});

test('enfeites: +2% de XP de estudo por enfeite, só para os monstros, sem perder frações e com limite', async () => {
  const Economy = globalThis.MonCardsEconomy;
  const { ornaments, ornamentXpMaxPercent } = Economy.economy.brilhos;
  assert.equal(Economy.sanctuaryXpPercent({ cosmetics: ['streak-frame-14', 'santuario-flores', 'santuario-flores'] }), 2);
  assert.equal(Economy.sanctuaryXpPercent(undefined), 0);
  assert.ok(Economy.sanctuaryXpPercent({ cosmetics: ornaments.map(item => item.id) }) <= ornamentXpMaxPercent);

  const w = world();
  const total = state => globalThis.MonCardsProgression.totalXP(state.monsters[0], globalThis.MonCardsEngine.xpForNext);
  // Conta antiga (sem o campo novo), com três enfeites, todos guardados: 6%.
  await player(w, 'u1', 'ana', state => { state.profile.cosmetics = ornaments.slice(0, 3).map(item => item.id); state.sanctuary = { shown: [] }; delete state.sanctuaryXpRest; });
  await player(w, 'u2', 'bia');
  const study = async id => {
    const before = w.store.db.states[id].state;
    const [xp, coins, mine] = [total(before), before.profile.coins, before.totalXp || 0];
    let bonus = 0;
    for (let i = 0; i < 5; i++) {
      await w.act(id, 'study.start', { minutes: 10 });
      w.clock.now += 10 * MIN;
      bonus += (await w.act(id, 'study.finish', {})).result.reward.sanctuaryXp;
    }
    const after = w.store.db.states[id].state;
    return { monster: total(after) - xp, coins: after.profile.coins - coins, player: after.totalXp - mine, bonus };
  };
  assert.deepEqual(await study('u1'), { monster: 53, coins: 25, player: 50, bonus: 3 });
  assert.deepEqual(await study('u2'), { monster: 50, coins: 25, player: 50, bonus: 0 });
});

test('amigos: convite, aceite, recusa, remoção e quem vê o quê', async () => {
  const w = world();
  for (const [id, name] of [['a', 'ana'], ['b', 'bia'], ['c', 'caio']]) await player(w, id, name);
  const friends = id => w.store.myFriends(id);
  assert.equal((await w.act('a', 'friend.request', { username: ' @Bia ' })).result.status, 'pending');
  await assert.rejects(w.act('a', 'friend.request', { username: 'bia' }), /já enviou/);
  await assert.rejects(w.act('a', 'friend.request', { username: 'ana' }), /próprio/);
  await assert.rejects(w.act('a', 'friend.request', { username: 'ninguem' }), /não encontrado/);
  // Quem convidou não aceita o próprio convite, nem outra pessoa.
  await assert.rejects(w.act('a', 'friend.accept', { userId: 'b' }), /não existe mais/);
  await assert.rejects(w.act('c', 'friend.accept', { userId: 'a' }), /não existe mais/);
  assert.deepEqual((await friends('b')).map(item => [item.username, item.incoming, item.streak]), [['ana', true, null]]);
  await w.act('b', 'friend.accept', { userId: 'a' });
  const [bia] = await friends('a');
  assert.equal(bia.status, 'accepted');
  assert.doesNotMatch(JSON.stringify(bia), /monster|team/i, 'os monstros do amigo só aparecem na batalha');
  await assert.rejects(w.act('b', 'friend.request', { username: 'ana' }), /já são amigos/);
  await w.act('a', 'friend.remove', { userId: 'b' });
  assert.deepEqual(await friends('b'), []);
  // Recusado: qualquer um dos dois pode convidar de novo, e o convite espera resposta como o primeiro.
  await w.act('a', 'friend.request', { username: 'caio' });
  await w.act('c', 'friend.decline', { userId: 'a' });
  assert.deepEqual(await friends('a'), []);
  assert.equal((await w.act('a', 'friend.request', { username: 'caio' })).result.status, 'pending');
  await w.act('c', 'friend.decline', { userId: 'a' });
  // Recusa guardada por uma versão antiga também não impede.
  w.store.db.friendships['c|a'] = { requester_id: 'c', addressee_id: 'a', status: 'declined', created_at: '2026-12-01T00:00:00Z', answered_at: null };
  assert.equal((await w.act('a', 'friend.request', { username: 'caio' })).result.status, 'pending');
  assert.equal((await w.act('c', 'friend.request', { username: 'ana' })).result.status, 'accepted');
  // Pelo id (adversário de um desafio).
  await w.act('b', 'friend.request', { userId: 'c' });
  await assert.rejects(w.act('b', 'friend.request', { userId: 'nao-existe' }), /não encontrado/);
  await w.act('b', 'friend.cancel', { userId: 'c' });
  // Convite cancelado some dos dois lados; excluir a conta apaga as amizades.
  await w.act('a', 'friend.request', { username: 'bia' });
  await w.act('a', 'friend.cancel', { userId: 'b' });
  assert.deepEqual(await friends('b'), []);
  await w.act('a', 'account.delete', { confirm: 'EXCLUIR' });
  assert.deepEqual(await friends('c'), []);
});

test('amigos: dois convites cruzados ao mesmo tempo viram amizade, e os limites valem', async () => {
  const w = world();
  for (const [id, name] of [['a', 'ana'], ['b', 'bia']]) await player(w, id, name);
  const results = await Promise.all([w.act('a', 'friend.request', { username: 'bia' }), w.act('b', 'friend.request', { username: 'ana' })]);
  assert.deepEqual(results.map(item => item.result.status).sort(), ['accepted', 'pending']);
  assert.equal(Object.keys(w.store.db.friendships).length, 1);
  const { max, maxPending } = globalThis.MonCardsEconomy.economy.friends;
  for (let i = 0; i < maxPending; i++) w.store.db.friendships[`a|x${i}`] = { requester_id: 'a', addressee_id: `x${i}`, status: 'pending' };
  await player(w, 'c', 'caio');
  await assert.rejects(w.act('a', 'friend.request', { username: 'caio' }), /aguardando resposta/);
  for (let i = 0; i < max; i++) w.store.db.friendships[`b|y${i}`] = { requester_id: 'b', addressee_id: `y${i}`, status: 'accepted' };
  await w.act('c', 'friend.request', { username: 'bia' });
  await assert.rejects(w.act('b', 'friend.accept', { userId: 'c' }), /máximo permitido/);
});

test('missões: semanal dá 50 moedas; mensal dá 80 e um baú intermediário, uma vez só', async () => {
  const w = world();
  w.clock.now = Date.parse('2027-01-31T20:00:00Z');
  await player(w, 'u1', 'ana', state => {
    state.dayLog = Object.fromEntries(['26', '27', '28', '29', '30'].map(day => [`2027-01-${day}`, { minutes: 120 }]));
    state.collection = [];
  });
  const before = w.store.db.states.u1.state.profile;
  const { state, result } = await w.act('u1', 'missions.claim', {});
  // Concluídas: as diárias de estudo de 26 a 30, as duas semanais de estudo e a mensal (10 horas).
  const daily = result.missions - 3;
  assert.ok(daily >= 1);
  assert.equal(result.coins, daily * 20 + 2 * 50 + 80);
  assert.equal(result.brilhos, daily * 3 + 2 * 10 + 25);
  assert.equal(result.cards.length, 3, 'o baú intermediário tem 3 cartas');
  assert.deepEqual(state.collection, result.cards);
  assert.equal(state.profile.coins - before.coins, result.coins);
  const again = await w.act('u1', 'missions.claim', {});
  assert.deepEqual([again.result.missions, again.result.coins, again.result.cards], [0, 0, []]);
});
