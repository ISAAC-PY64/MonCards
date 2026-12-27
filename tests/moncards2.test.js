'use strict';
// MonCards2 (em construção): regras, mapa gravado e separação do MonCards.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'MonCards2');
const N = require('../MonCards2/rules/numbers.js');
const G = require('../MonCards2/rules/game.js');
const engine = require('../MonCards2/rules/engine.js');
const read = name => JSON.parse(fs.readFileSync(path.join(root, 'data', `${name}.json`), 'utf8'));
const data = {
  monsters: read('monsters').monsters, abilities: read('abilities').abilities, cards: read('cards').cards,
  elements: read('elements'), rules: read('combat_rules'), battleEffects: read('battle_effects'), region: read('region-1')
};

function player(starter = 'Ignis') {
  const self = { now: Date.UTC(2027, 0, 10, 8), today: '2027-01-10', yesterday: '2027-01-09', ids: 0 };
  let seed = 7;
  self.ctx = () => ({ now: self.now, today: self.today, yesterday: self.yesterday, data, uuid: () => `m${++self.ids}`, randomInt: max => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * max); } });
  self.state = G.createState(self.ctx());
  self.act = (action, payload) => { const { state, result } = G.applyAction(self.state, action, payload, self.ctx()); self.state = state; return result; };
  self.focus = (minutes, done = minutes) => { self.act('focus.start', { minutes }); self.now += done * 60000; return self.act('focus.finish'); };
  self.start = () => { self.act('starter.choose', { id: starter }); self.act('demo.start'); self.now += N.demo.seconds * 1000; self.act('demo.finish'); return self; };
  self.nextDay = () => { const day = offset => new Date(self.now + offset * 86400000).toISOString().slice(0, 10); self.now += 86400000; self.today = day(0); self.yesterday = day(-1); };
  return self;
}

test('MonCards2: começo dá energia e XP uma vez só', () => {
  const p = player().start();
  assert.equal(G.energyOf(p.state), N.demo.energy);
  assert.equal(p.state.monsters[0].xp, N.demo.xp);
  assert.throws(() => p.act('demo.start'), G.GameError);
  assert.throws(() => p.act('starter.choose', { id: 'Sylvi' }), G.GameError);
  assert.throws(() => player().act('starter.choose', { id: 'Costantheon' }), G.GameError);
});

test('MonCards2: 30 minutos dão 5 de energia, e a energia fica mais lenta na 2ª e na 3ª hora', () => {
  assert.equal(G.pointsFor(30, 0) / N.energy.pointsPerEnergy, 5);
  assert.equal(G.pointsFor(60, 0) / N.energy.pointsPerEnergy, 10);
  assert.equal(G.pointsFor(60, 60) / N.energy.pointsPerEnergy, 5);
  assert.equal(G.pointsFor(60, 120) / N.energy.pointsPerEnergy, 2.5);
  assert.equal(G.pointsFor(60, 30), G.pointsFor(30, 30) + G.pointsFor(30, 60), 'passar da 1ª para a 2ª hora no meio da sessão');
});

test('MonCards2: encerrar antes vale pelo tempo feito, e esquecer aberto não passa do escolhido', () => {
  const early = player().start();
  assert.equal(early.focus(60, 25).minutes, 25);
  const late = player().start();
  assert.equal(late.focus(30, 600).minutes, 30);
  assert.throws(() => late.act('focus.start', { minutes: 500 }), G.GameError);
});

test('MonCards2: sequência é uma por dia, cresce no dia seguinte e quebra com um dia parado', () => {
  const p = player().start();
  assert.equal(p.focus(10).streak || 0, 0);
  assert.equal(p.focus(10).streak, 1);
  assert.equal(p.focus(30).streak, 1);
  Object.assign(p, { now: p.now + 86400000, today: '2027-01-11', yesterday: '2027-01-10' });
  assert.equal(p.focus(20).streak, 2);
  Object.assign(p, { now: p.now + 3 * 86400000, today: '2027-01-14', yesterday: '2027-01-13' });
  assert.equal(G.streakNow(p.state, p.ctx()), 0);
});

test('MonCards2: paradas fechadas, falta de energia e ação desconhecida são recusadas sem mudar nada', () => {
  const p = player().start();
  const before = JSON.stringify(p.state);
  assert.throws(() => p.act('stop.fight', { stop: 2 }), G.GameError);
  assert.throws(() => p.act('stop.fight', { stop: 999 }), G.GameError);
  assert.throws(() => p.act('stop.platinum', { stop: 1 }), G.GameError);
  assert.throws(() => p.act('constructor'), G.GameError);
  assert.throws(() => p.act('team.set', { ids: [] }), G.GameError);
  p.state.energyPoints = 0;
  assert.throws(() => p.act('stop.fight', { stop: 1 }), G.GameError);
  p.state.energyPoints = N.demo.energy * N.energy.pointsPerEnergy;
  assert.equal(JSON.stringify(p.state), before);
});

test('MonCards2: treino leva o inicial do nível 1 ao 2, uma vez, e abre a primeira luta', () => {
  for (const starter of N.starters) {
    const p = player(starter).start();
    assert.equal(p.state.monsters[0].level, 1);
    assert.throws(() => p.act('stop.fight', { stop: 1 }), G.GameError, 'fechada antes do treino');
    p.act('stop.training', { stop: 0 });
    assert.equal(p.state.monsters[0].level, 2);
    assert.equal(G.energyOf(p.state), N.demo.energy, 'o treino é grátis');
    assert.throws(() => p.act('stop.training', { stop: 0 }), G.GameError);
    p.act('stop.fight', { stop: 1 });
  }
});

test('MonCards2: o primeiro adversário é um só, de nível 1 e neutro para os três iniciais', () => {
  const { foes } = data.region.stops.find(stop => stop.id === 1).fights[0];
  assert.equal(foes.length, 1);
  assert.equal(foes[0].level, 1);
  const element = id => data.monsters.find(monster => monster.id === id).element;
  for (const starter of N.starters) {
    assert.equal(engine.elementMultiplier(element(starter), element(foes[0].monsterId), data.elements), 1);
    assert.equal(engine.elementMultiplier(element(foes[0].monsterId), element(starter), data.elements), 1);
  }
});

test('MonCards2: o Granito novo é só adversário, e principal apenas na primeira luta', () => {
  const id = 'GranitoNormal';
  let extra = 0;
  for (const stop of data.region.stops) {
    [...(stop.fights || []), ...(stop.platinum ? [stop.platinum] : [])].forEach((fight, index) => {
      const place = fight.foes.findIndex(foe => foe.monsterId === id);
      if (place < 0) return;
      if (stop.id === 1 && index === 0) return assert.equal(place, 0);
      assert.ok(place > 0 && stop.kind !== 'boss', `parada ${stop.id}`);
      extra++;
    });
  }
  assert.ok(extra > 0);
  assert.equal(data.region.stops[1].fights[0].foes[0].monsterId, id);
  // Quem já tem todos os outros não o recebe nem no ovo.
  const p = player().start();
  p.act('stop.training', { stop: 0 });
  p.state.energyPoints = 9999;
  for (const stop of [1, 2, 3, 4]) p.state.stops[stop] = { wins: 3, seen: [], done: true, platinum: false, platinumSeen: false };
  for (const monster of data.monsters) if (monster.cardRarity === 'Comum' && !monster.foeOnly && monster.id !== 'Ignis') p.state.monsters.push({ ...p.state.monsters[0], instanceId: monster.id, id: monster.id });
  assert.throws(() => p.act('stop.egg', { stop: 5 }), /todos os monstros/);
  // Os nomes na tela não se repetem.
  assert.equal(new Set(data.monsters.map(monster => monster.name)).size, data.monsters.length);
});

test('MonCards2: todo monstro diz para que lado a arte olha', () => {
  for (const monster of data.monsters) assert.ok(['left', 'right'].includes(monster.facing), monster.id);
});

test('MonCards2: o nível mostrado é a força de verdade', () => {
  // Fora o chefe (mais vida, avisado na tela), nenhum adversário tem ajuste escondido.
  for (const stop of data.region.stops) for (const fight of [...(stop.fights || []), ...(stop.platinum ? [stop.platinum] : [])]) for (const foe of fight.foes) {
    assert.deepEqual(Object.keys(foe).sort(), stop.kind === 'boss' ? ['boss', 'hpScale', 'level', 'monsterId'] : ['level', 'monsterId'], `parada ${stop.id}`);
  }
  // A mesma espécie no mesmo nível tem os mesmos atributos dos dois lados.
  const one = { monsterId: 'Ignis', level: 1, cardIds: [] };
  const { teams } = engine.simulateBattle({ mode: 'normal', teams: [[one], [{ ...one, strength: .5 }]] }, data, 1);
  assert.deepEqual(teams[0][0].stats, teams[1][0].stats);
  // Um monstro de nível 1 nunca vence três de nível 2.
  const common = data.monsters.filter(monster => monster.cardRarity === 'Comum').map(monster => monster.id);
  let wins = 0;
  for (const starter of N.starters) for (let i = 0; i < 200; i++) {
    const foes = [0, 1, 2].map(k => ({ monsterId: common[(i + k * 4) % common.length], level: 2, cardIds: [] }));
    wins += engine.simulateBattle({ mode: 'normal', teams: [[{ monsterId: starter, instanceId: 'a', level: 1, cardIds: [] }], foes] }, data, i * 7919).winner === 0;
  }
  assert.equal(wins, 0);
});

test('MonCards2: loja e itens de uso único', () => {
  const p = player().start();
  p.act('stop.training', { stop: 0 });
  p.state.gold = 200;
  assert.throws(() => p.act('shop.buy', { item: 'vida' }), G.GameError, 'fechada no nível 1');
  p.state.xp = N.player.levels[N.player.unlocks.shop - 1];
  p.act('shop.buy', { item: 'vida' });
  assert.equal(p.state.gold, 50);
  assert.throws(() => p.act('shop.buy', { item: 'vida' }), G.GameError, 'sem ouro');
  assert.throws(() => p.act('shop.buy', { item: 'nada' }), G.GameError);
  const me = p.state.monsters[0].instanceId;
  assert.throws(() => p.act('stop.fight', { stop: 1, item: { id: 'forca', instanceId: me } }), G.GameError);
  assert.throws(() => p.act('stop.fight', { stop: 1, item: { id: 'vida', instanceId: 'outro' } }), G.GameError);
  assert.equal(p.state.items.vida, 1, 'erro não gasta o item');
  const { battle } = p.act('stop.fight', { stop: 1, item: { id: 'vida', instanceId: me } });
  assert.equal(p.state.items.vida, undefined);
  assert.equal(battle.teams[0][0].itemId, 'vida');
  const normal = p.act('stop.fight', { stop: 1 }).battle.teams[0][0].maxHp;
  assert.ok(Math.abs(battle.teams[0][0].maxHp / normal - 1.2) < .02);
  // Progresso salvo antes de existirem itens continua funcionando.
  delete p.state.items;
  p.state.gold = 150;
  p.act('shop.buy', { item: 'escudo' });
  assert.equal(p.state.items.escudo, 1);
});

test('MonCards2: mapa gravado é coerente, com caminho até o fim', () => {
  const { stops } = data.region;
  const ids = new Set(stops.map(stop => stop.id));
  assert.equal(ids.size, stops.length);
  const reached = new Set();
  for (const stop of stops) {
    assert.ok(stop.after.every(id => ids.has(id) && id < stop.id), `parada ${stop.id}`);
    if (!stop.after.length || stop.after.some(id => reached.has(id))) reached.add(stop.id);
    const foes = [...(stop.fights || []).flatMap(fight => fight.foes), ...(stop.platinum?.foes || [])];
    for (const foe of foes) assert.ok(data.monsters.some(monster => monster.id === foe.monsterId), foe.monsterId);
    if (stop.kind === 'fight') assert.ok(stop.fights.length === 3 && stop.platinum);
    if (stop.kind === 'boss') assert.equal(stop.fights[0].foes.length, 1);
  }
  assert.equal(reached.size, stops.length);
});

test('MonCards2: torneio tem cinco lutas contra cinco pessoas, e o prêmio sai só na final', () => {
  const { npcs } = read('npcs');
  const talk = read('torneio');
  const stop = data.region.stops.find(item => item.kind === 'tournament');
  assert.equal(stop.fights.length, 5);
  assert.equal(new Set(stop.fights.map(fight => fight.npc)).size, 5);
  assert.equal(stop.participants, 2 ** stop.fights.length);
  assert.equal(talk.fights.length, stop.fights.length);
  for (const fight of stop.fights) {
    const npc = npcs.find(item => item.id === fight.npc);
    assert.ok(fight.foes.every(foe => npc.monsters.includes(foe.monsterId) && !foe.hpScale), fight.npc);
  }
  for (const line of [...talk.intro, ...talk.champion, ...talk.fights.flatMap(fight => fight.before)]) assert.ok(npcs.some(npc => npc.id === line.npc));
  const p = player().start();
  for (const item of data.region.stops) if (item.id < stop.id) p.state.stops[item.id] = { wins: 3, seen: [], done: true };
  p.state.monsters[0].level = 40;
  p.state.energyPoints = 9999;
  p.act('stop.intro', { stop: stop.id });
  assert.equal(p.state.stops[stop.id].intro, true);
  const { gold, xp } = p.state;
  stop.fights.forEach((fight, index) => {
    const result = p.act('stop.fight', { stop: stop.id });
    assert.ok(result.won);
    assert.equal(result.done, index === 4);
  });
  assert.equal(p.state.gold - gold, stop.reward.gold);
  assert.equal(p.state.xp - xp, stop.reward.xp);
  assert.equal(data.cards.find(card => card.id === Object.keys(p.state.cards)[0]).rarity, 'Prata');
});

test('MonCards2: todo monstro do jogador tem o rosto das três cartas para o ícone', () => {
  for (const monster of data.monsters.filter(item => !item.foeOnly)) {
    assert.equal(monster.variants.length, 3, monster.id);
    for (const variant of monster.variants) assert.ok(fs.existsSync(path.join(root, 'art', 'rostos', `${monster.id}-${variant.id}.webp`)), `${monster.id}-${variant.id}`);
  }
});

const Server = require('../MonCards2/rules/server.js');
const Local = require('../MonCards2/js/local.js');

// Dois ou mais jogadores no mesmo servidor, com o banco em memória.
function world(names) {
  const store = Local.createStore();
  const self = { store, now: Date.UTC(2027, 0, 10, 12) };
  let ids = 0; let seed = 11;
  for (const name of names) store.db.people[name] = { username: name, displayName: name.toUpperCase() };
  self.act = (who, action, payload) => Server.handleAction(store, who, action, payload, { now: self.now, data, uuid: () => `u${++ids}`, randomInt: max => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * max); } });
  self.begin = async (who, starter = 'Ignis') => {
    await self.act(who, 'load', { timeZone: 'America/Sao_Paulo' });
    await self.act(who, 'starter.choose', { id: starter });
    await self.act(who, 'demo.start'); self.now += N.demo.seconds * 1000; await self.act(who, 'demo.finish');
  };
  self.focus = async (who, minutes) => { await self.act(who, 'focus.start', { minutes }); self.now += minutes * 60000; return self.act(who, 'focus.finish'); };
  self.friends = (a, b, status = 'accepted') => store.db.links.push({ requester_id: a, addressee_id: b, status });
  return self;
}

test('MonCards2, servidor: amigos do MonCards aparecem sozinhos; torcida e duelo só entre amigos', async () => {
  const w = world(['ana', 'bia', 'caio', 'duda']);
  w.friends('ana', 'bia'); w.friends('bia', 'caio'); w.friends('duda', 'ana', 'pending');
  let { social } = await w.act('ana', 'load', { timeZone: 'Europe/Rome' });
  assert.deepEqual(social.friends.map(person => [person.username, person.started]), [['bia', false]], 'amizade do MonCards, mesmo sem ter aberto o MonCards2');
  assert.deepEqual(social.incoming.map(person => person.username), ['duda']);
  await assert.rejects(w.act('ana', 'friend.duel', { username: 'bia' }), /ainda não começou/);
  for (const name of ['ana', 'bia', 'caio']) await w.begin(name);
  await w.act('ana', 'profile.set', { monster: 'Ignis', variant: '3' });
  await assert.rejects(w.act('ana', 'profile.set', { monster: 'Sylvi', variant: '1' }), Server.ServerError);
  await assert.rejects(w.act('ana', 'friend.duel', { username: 'caio' }), /precisam ser amigos/);
  await w.act('ana', 'friend.cheer', { username: 'bia', cheer: 'foco' });
  await assert.rejects(w.act('ana', 'friend.cheer', { username: 'bia', cheer: 'foco' }), /já torceu/);
  ({ social } = await w.act('bia', 'social'));
  assert.deepEqual(social.received, [{ username: 'ana', cheer: 'foco' }]);
  assert.equal(social.friends.find(person => person.username === 'ana').profile.variant, '3');
  const before = JSON.stringify(w.store.db.states.ana);
  const { result } = await w.act('ana', 'friend.duel', { username: 'bia' });
  assert.equal(result.size, 1);
  assert.equal(result.score.wins + result.score.losses, 1);
  assert.equal(JSON.stringify(w.store.db.states.ana), before, 'o duelo não gasta nem dá nada');
  const seen = (await w.act('bia', 'social')).social.duels.ana;
  assert.deepEqual(seen, { wins: result.score.losses, losses: result.score.wins }, 'o placar é o mesmo dos dois lados');
});

test('MonCards2, servidor: a equipe e os dados de foco só saem para quem pode ver', async () => {
  const w = world(['ana', 'bia', 'caio', 'eva']);
  w.friends('ana', 'bia'); w.friends('bia', 'caio');
  for (const name of ['ana', 'bia', 'caio', 'eva']) await w.begin(name);
  const { person: bia } = await w.act('ana', 'person', { username: 'bia' });
  assert.equal(bia.relation, 'friend');
  assert.deepEqual(bia.friends.map(person => person.username).sort(), ['ana', 'caio']);
  const { person: caio } = await w.act('ana', 'person', { username: 'caio' });
  assert.equal(caio.relation, 'none');
  assert.deepEqual(caio.friends, []);
  for (const key of ['totalMinutes', 'weekMinutes', 'todayMinutes', 'streakDays']) assert.ok(!(key in caio), key);
  await assert.rejects(w.act('ana', 'person', { username: 'eva' }), /Não encontramos/);
  assert.doesNotMatch(JSON.stringify([bia, caio]), /equipment|instanceId|"team"|"monsters"/);
});

test('MonCards2, servidor: aba dupla ou ação desconhecida não estragam o progresso', async () => {
  const w = world(['ana']);
  await assert.rejects(w.act('ana', 'focus.start', { minutes: 20 }), error => error.code === 'no_state');
  await w.begin('ana');
  const save = w.store.saveState;
  let clash = true;
  w.store.saveState = async (...args) => { if (clash) { clash = false; throw Object.assign(new Error('conflict'), { code: 'conflict' }); } return save(...args); };
  await w.act('ana', 'focus.start', { minutes: 20 });
  assert.ok(w.store.db.states.ana.state.focus, 'conflito de versão: tenta de novo');
  for (const action of ['constructor', '__proto__', 'toString', '', null, 'dev.gold']) await assert.rejects(w.act('ana', action, {}), Server.ServerError);
  w.now += 60 * 60000;
  const { result } = await w.act('ana', 'focus.finish');
  assert.equal(result.minutes, 20);
});

test('MonCards2, servidor: o fuso vem do aparelho e muda no máximo a cada 3 dias', async () => {
  const w = world(['ana']);
  await w.act('ana', 'load', { timeZone: 'Europe/Rome' });
  assert.equal((await w.act('ana', 'load', { timeZone: 'Asia/Tokyo' })).state.timeZone, 'Europe/Rome');
  w.now += 4 * 86400000;
  assert.equal((await w.act('ana', 'load', { timeZone: 'Asia/Tokyo' })).state.timeZone, 'Asia/Tokyo');
  assert.equal((await w.act('ana', 'load', { timeZone: 'nada' })).state.timeZone, 'Asia/Tokyo');
});

test('MonCards2: a sequência em dupla conta os dias seguidos em que os dois focaram', () => {
  const days = (count, lastDate) => ({ count, lastDate });
  const duo = (a, b) => G.duoStreak(a, b, '2027-01-09');
  assert.equal(duo(days(5, '2027-01-10'), days(3, '2027-01-10')), 3);
  assert.equal(duo(days(5, '2027-01-10'), days(3, '2027-01-09')), 3, 'hoje só um focou: vale até ontem');
  assert.equal(duo(days(1, '2027-01-10'), days(9, '2027-01-09')), 0, 'quem recomeçou hoje ainda não tem dia em comum');
  assert.equal(duo(days(5, '2027-01-10'), days(9, '2027-01-08')), 0, 'um dia sem um dos dois quebra');
  assert.equal(duo(days(0, null), days(9, '2027-01-10')), 0);
});

test('MonCards2: quem derruba o último adversário vence, mesmo sangrando', () => {
  const ids = data.monsters.map(monster => monster.id);
  let seed = 3;
  const pick = max => { seed = seed * 48271 % 2147483647; return seed % max; };
  for (let i = 0; i < 6000; i++) {
    const team = size => { const left = [...ids]; return Array.from({ length: size }, () => ({ monsterId: left.splice(pick(left.length), 1)[0], level: 1 + pick(12), cardIds: [] })); };
    const result = engine.simulateBattle({ mode: 'normal', teams: [team(1 + pick(3)), [{ monsterId: 'Polektor', level: 1 + pick(12), cardIds: [] }]] }, data, i * 7919 + 1);
    const alive = result.remaining.map(side => side.some(hp => hp > 0));
    assert.deepEqual(alive, [result.winner === 0, result.winner === 1], `semente ${result.seed}`);
  }
});

test('MonCards2: perder sempre gasta a energia da luta, em qualquer parada', () => {
  assert.ok(data.region.stops.every(stop => !stop.freeLosses));
  const rules = fs.readFileSync(path.join(root, 'rules', 'game.js'), 'utf8');
  assert.equal(rules.match(/state\.energyPoints \+=/g).length, 2, 'energia só entra pela demonstração e pelo foco');
});

test('MonCards2: foco da semana começa de novo na segunda-feira', () => {
  const p = player().start();
  p.focus(30);
  assert.equal(G.minutesThisWeek(p.state, '2027-01-10'), 30);
  assert.equal(G.minutesThisWeek(p.state, '2027-01-11'), 0);
});

test('MonCards2: não usa nem altera os dados do MonCards normal', () => {
  const app = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
  const net = fs.readFileSync(path.join(root, 'js', 'net.js'), 'utf8');
  assert.match(net, /SAVE_KEY = 'moncards2-/);
  assert.doesNotMatch(app + net, /moncards-dev|client\.from\(|service_role/i);
  assert.match(net, /isLocal = \(\) => \['localhost'/, 'as pessoas de exemplo e os testes só existem no computador do dono');
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261228000000_moncards2.sql'), 'utf8');
  assert.doesNotMatch(migration, /alter table public\.(?!mc2_)|drop |public\.game_state/i, 'a migração não toca nas tabelas do MonCards');
});
