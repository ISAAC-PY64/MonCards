'use strict';
// MonCards2 (em construção): regras, mapa gravado e separação do MonCards.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'MonCards2');
const N = require('../MonCards2/rules/numbers.js');
const G = require('../MonCards2/rules/game.js');
const Haven = require('../MonCards2/rules/sanctuary.js');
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
  for (let i = 0; i < 200; i++) {
    const before = p.state;
    assert.notEqual(p.act('stop.egg', { stop: 5 }).monster.id, id);
    p.state = before;
  }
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

test('MonCards2: com dois monstros iguais na equipe, o resumo do foco diz qual descansou, treinou e subiu de nível', () => {
  const p = player().start();
  const [first] = p.state.monsters;
  p.state.xp = N.player.levels[2];
  Object.assign(first, { level: 1, xp: engine.xpForNext(1) - 5, life: .5 });
  p.state.monsters.push({ instanceId: 'igual', id: first.id, level: 1, xp: 0, variant: first.variant, equipment: [] });
  p.state.team = [first.instanceId, 'igual'];
  const result = p.focus(30);
  assert.equal(result.trained, 1);
  assert.deepEqual(result.rested.map(item => item.instanceId), [first.instanceId]);
  assert.ok(result.levelUps.some(item => item.instanceId === first.instanceId), 'quem descansou também sobe de nível');
  assert.equal(p.state.monsters[1].xp, 30);
  // A tela separa os dois pelo exemplar, nunca pela espécie.
  const app = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
  assert.match(app, /rested\.some\(item => item\.instanceId === monster\.instanceId\)/);
});

test('MonCards2: quem já venceu lutas do torneio recebe o XP delas uma vez só', () => {
  const stop = data.region.stops.find(item => item.kind === 'tournament');
  const old = (wins, done = false) => { const state = player().start().state; delete state.cupXp; delete state.cupGift; state.xp = N.player.levels[3] - 5; state.stops[stop.id] = { wins, seen: [], done }; return state; };
  for (const [wins, done, xp] of [[0, false, 0], [2, false, 20], [4, false, 40], [5, true, 40]]) {
    const before = old(wins, done);
    const copy = JSON.stringify(before);
    const next = G.upgradeState(before, data);
    assert.equal(JSON.stringify(before), copy, 'o estado recebido não muda');
    assert.equal(next.xp - before.xp, xp);
    assert.equal(next.cupGift?.xp || 0, xp);
    if (xp) assert.deepEqual(next.cupGift.levelUp.unlocks, ['platinum']);
    assert.deepEqual(G.upgradeState(next, data), next, 'abrir de novo não dá outra vez');
  }
  const p = player().start();
  p.state = old(3);
  p.act('cup.seen');
  assert.equal(p.state.cupGift, null);
  assert.equal(p.state.xp, N.player.levels[3] + 25);
  assert.equal(G.upgradeState(p.state, data).cupGift, null);
  assert.equal(G.upgradeState(old(3)).cupXp, undefined, 'sem o mapa, a entrega espera');
  assert.equal(G.upgradeState(player().start().state, data).cupGift, null, 'conta nova não recebe');
});

test('MonCards2: torneio tem cinco lutas contra cinco pessoas, cada vitória dá XP, e o prêmio sai só na final', () => {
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
    assert.equal(result.rewards.xp, index === 4 ? stop.reward.xp : N.rewards.cupWin.xp);
  });
  assert.equal(p.state.gold - gold, stop.reward.gold);
  assert.equal(p.state.xp - xp, stop.reward.xp + 4 * N.rewards.cupWin.xp);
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
  const mine = w.store.db.states.ana.state.profile;
  const other = ['1', '2', '3'].find(variant => variant !== mine.variant);
  await assert.rejects(w.act('ana', 'profile.set', { monster: 'Ignis', variant: other }), /ainda não tem esta capa/);
  await w.act('ana', 'profile.set', mine);
  await assert.rejects(w.act('ana', 'profile.set', { monster: 'Sylvi', variant: '1' }), Server.ServerError);
  await assert.rejects(w.act('ana', 'friend.duel', { username: 'caio' }), /precisam ser amigos/);
  await w.act('ana', 'friend.cheer', { username: 'bia', cheer: 'foco' });
  await assert.rejects(w.act('ana', 'friend.cheer', { username: 'bia', cheer: 'foco' }), /já torceu/);
  ({ social } = await w.act('bia', 'social'));
  assert.deepEqual(social.received, [{ username: 'ana', cheer: 'foco' }]);
  assert.equal(social.friends.find(person => person.username === 'ana').profile.variant, mine.variant);
  const kept = () => { const { stats, badges, inbox, ...rest } = w.store.db.states.ana.state; return JSON.stringify(rest); };
  const before = kept();
  const { result } = await w.act('ana', 'friend.duel', { username: 'bia' });
  assert.equal(result.size, 1);
  assert.equal(result.score.wins + result.score.losses, 1);
  assert.equal(kept(), before, 'o duelo não gasta nem dá nada: só conta para a conquista');
  const seen = (await w.act('bia', 'social')).social.duels.ana;
  assert.deepEqual(seen, { wins: result.score.losses, losses: result.score.wins }, 'o placar é o mesmo dos dois lados');
});

test('MonCards2, servidor: duelo ao vivo só entre amigos, com convite aceito, e placar só quando os dois concordam', async () => {
  const w = world(['ana', 'bia', 'caio']);
  w.friends('ana', 'bia');
  for (const name of ['ana', 'bia', 'caio']) await w.begin(name);
  const uuid = n => `00000000-0000-4000-8000-00000000000${n}`;
  let next = 0; const sent = [];
  const act = (who, action, payload) => Server.handleAction(w.store, who, action, payload, { now: w.now, data, uuid: () => uuid(++next), randomInt: () => 0, notify: event => sent.push([event.kind, event.userId]) });
  const before = JSON.stringify(w.store.db.states);
  await assert.rejects(act('ana', 'live.invite', { username: 'caio', mode: 'equipe' }), /precisam ser amigos/);
  await assert.rejects(act('ana', 'live.invite', { username: 'bia', mode: 'outro' }), /Modo desconhecido/);
  const { result: { id }, live } = await act('ana', 'live.invite', { username: 'bia', mode: 'cristais' });
  assert.deepEqual(live.mine, { id }, 'esperando a resposta');
  assert.deepEqual((await act('bia', 'live.check')).live.invites, [{ id, mode: 'cristais', friend: { username: 'ana', displayName: 'ANA' } }]);
  assert.deepEqual((await act('caio', 'live.check')).live, { invites: [], mine: null }, 'quem está de fora não vê nada');
  await assert.rejects(act('caio', 'live.answer', { id, accept: true }), /não vale mais/);
  await assert.rejects(act('ana', 'live.answer', { id, accept: true }), /não vale mais/, 'ninguém aceita o próprio convite');
  await assert.rejects(act('bia', 'live.invite', { username: 'ana', mode: 'equipe' }), /já chamou você/);
  const { fight } = (await act('bia', 'live.answer', { id, accept: true })).result;
  assert.deepEqual([fight.id, fight.host, fight.teams], [id, false, [['Ignis'], ['Ignis']]]);
  assert.deepEqual((await act('bia', 'live.answer', { id, accept: true })).result.fight, fight, 'a resposta repetida devolve a mesma luta');
  assert.equal((await act('ana', 'live.check')).live.mine.fight.host, true);
  // O placar só muda quando os dois contam a mesma coisa, e uma vez por luta.
  const end = async (who, round, won) => (await act(who, 'live.end', { id, round, won })).result.counted;
  assert.deepEqual([await end('ana', 1, true), await end('bia', 1, true)], [false, false], 'os dois dizem que venceram: não conta');
  assert.equal(await end('bia', 1, false), true);
  assert.equal(await end('ana', 1, true), false, 'a mesma luta não conta de novo');
  assert.equal(await end('caio', 2, true), false);
  assert.deepEqual([await end('ana', 2, false), await end('bia', 2, true)], [false, true], 'a revanche conta');
  assert.deepEqual((await act('ana', 'social')).social.duels.bia, { wins: 1, losses: 1 });
  assert.equal(JSON.stringify(w.store.db.states), before, 'o duelo não muda o progresso de ninguém');
  // Convite vencido, cancelado e recusado.
  const again = (await act('ana', 'live.invite', { username: 'bia', mode: 'cadeia' })).result.id;
  assert.deepEqual(sent, [['live', 'bia']], 'convidar de novo em seguida não manda outro aviso');
  w.now += (N.live.waitSeconds + 1) * 1000;
  assert.deepEqual((await act('bia', 'live.check')).live.invites, []);
  await assert.rejects(act('bia', 'live.answer', { id: again, accept: true }), /não vale mais/);
  const third = (await act('ana', 'live.invite', { username: 'bia', mode: 'cadeia' })).result.id;
  await act('bia', 'live.cancel', { id: third });
  assert.equal((await act('bia', 'live.check')).live.invites.length, 1, 'só quem convidou cancela');
  await act('bia', 'live.answer', { id: third, accept: false });
  assert.equal((await act('ana', 'live.check')).live.mine, null);
  const solo = (await act('ana', 'live.solo', { username: 'bia', mode: 'equipe' })).result.fight;
  assert.deepEqual([solo.id, solo.teams.map(team => team.length)], [null, [1, 1]]);
  await assert.rejects(act('ana', 'live.solo', { username: 'caio', mode: 'equipe' }), /precisam ser amigos/);
});

test('MonCards2, servidor: as ferramentas de teste só valem na conta de desenvolvedor, e só para ela', async () => {
  const w = world(['ana', 'bia']);
  for (const name of ['ana', 'bia']) await w.begin(name);
  w.store.db.devs = ['ana'];
  const load = who => w.act(who, 'load', { timeZone: 'America/Sao_Paulo' });
  assert.deepEqual([(await load('ana')).dev, 'dev' in await load('bia')], [true, false]);
  const other = JSON.stringify(w.store.db.states.bia);
  const { state } = await load('ana');
  const saved = await w.act('ana', 'dev.put', { state: { ...state, gold: 999 } });
  assert.equal(saved.state.gold, 999);
  assert.equal((await load('ana')).state.gold, 999);
  await assert.rejects(w.act('bia', 'dev.put', { state: { ...state, gold: 999 } }), /Ação desconhecida/);
  assert.equal(JSON.stringify(w.store.db.states.bia), other);
  await assert.rejects(w.act('ana', 'dev.put', { state: 'x' }), /Pedido inválido/);
  // Os amigos não veem o que ele ganhou nos testes; os números dos outros continuam aparecendo.
  w.store.db.states.ana.state = { ...state, totalMinutes: 4321, xp: 9000, badges: { foco: 3 } };
  w.friends('ana', 'bia');
  const seen = (await w.act('bia', 'social')).social.friends[0];
  const page = (await w.act('bia', 'person', { username: seen.username })).person;
  for (const view of [seen, page]) {
    assert.deepEqual([view.hidden, view.totalMinutes, view.weekMinutes, view.streak, view.level, view.badges, view.profile.level], [true, 0, 0, 0, 1, {}, null]);
    assert.doesNotMatch(JSON.stringify(view), /4321|9000/);
  }
  assert.equal('hidden' in (await w.act('ana', 'social')).social.friends[0], false);
  // O e-mail do dono não pode ficar escrito no código, que é público.
  const migration = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20270105000000_moncards2_desenvolvedor.sql'), 'utf8');
  assert.doesNotMatch(migration, /@\w+\.com/);
});

test('MonCards2, duelo: todo monstro tem status, golpe especial e poder próprios do duelo', () => {
  const root = path.join(__dirname, '../MonCards2/mundo/src');
  const [fighter, motor, modes] = ['d2lutador', 'd3motor', 'd4modos'].map(name => fs.readFileSync(path.join(root, `${name}.js`), 'utf8'));
  for (const monster of data.monsters) {
    const key = new RegExp(`(?<![\\p{L}])'?${monster.id}'?: `, 'u');
    assert.match(fighter.slice(fighter.indexOf('BT.STATUS'), fighter.indexOf('BT.PAPEIS')), key, monster.id);
    assert.match(motor.slice(motor.indexOf('BT.GOLPES'), motor.indexOf('BT.textoGolpe')), key, monster.id);
    assert.ok(fighter.includes(`  ${monster.ability.type}: {`) || fighter.includes(` ${monster.ability.type}: {`), monster.ability.type);
    assert.match(fighter.slice(fighter.indexOf('BT.PAPEIS')), new RegExp(`'?${monster.role}'?: '`), monster.role);
  }
  for (const mode of N.live.modes) assert.match(modes, new RegExp(`BT\\.modos\\.${mode} =`));
});

test('MonCards2, servidor: online só para amigos, e só com o jogo à vista', async () => {
  const w = world(['ana', 'bia', 'caio']);
  w.friends('ana', 'bia'); w.friends('ana', 'caio', 'pending');
  for (const name of ['ana', 'bia', 'caio']) await w.begin(name);
  const [one, two] = [1, 2].map(n => `00000000-0000-4000-8000-00000000000${n}`);
  const online = async who => (await w.act(who, 'social')).social.friends.filter(person => person.online).map(person => person.username);
  assert.deepEqual(await online('bia'), [], 'focar hoje não é estar online');
  const before = JSON.stringify(w.store.db.states.ana);
  await w.act('ana', 'presence', { on: true, tab: one });
  assert.equal(JSON.stringify(w.store.db.states.ana), before, 'o sinal não muda o progresso');
  assert.deepEqual(await online('bia'), ['ana']);
  assert.deepEqual((await w.act('bia', 'presence', { on: true, tab: two })).online, ['ana']);
  const { incoming } = (await w.act('caio', 'social')).social;
  assert.deepEqual([incoming.length, 'online' in incoming[0]], [1, false], 'quem ainda não é amigo não fica sabendo');
  assert.deepEqual((await w.act('caio', 'presence', { on: true, tab: two })).online, []);
  await w.act('ana', 'presence', { on: false, tab: one });
  assert.deepEqual(await online('bia'), [], 'escondeu a aba: sai na hora');
  await w.act('ana', 'presence', { on: true, tab: two });
  await w.act('ana', 'presence', { on: false, tab: one });
  assert.deepEqual(await online('bia'), ['ana'], 'esconder uma aba não apaga a que está à vista');
  w.now += (N.presence.onlineSeconds + 1) * 1000;
  assert.deepEqual(await online('bia'), [], 'a página fechou sem avisar: o sinal vence');
  assert.ok(N.presence.onlineSeconds > 2 * N.presence.beatSeconds, 'um sinal perdido não apaga a bolinha');
  await assert.rejects(w.act('ana', 'presence', { on: true, tab: 'x' }), Server.ServerError);
  w.store.online = async () => { throw new Error('banco'); };
  assert.equal((await w.act('bia', 'social')).social.friends.length, 1, 'sem a presença, a lista continua');
});

test('MonCards2, servidor: conversa só entre amigos, com lidas, limites e denúncia', async () => {
  const w = world(['ana', 'bia', 'caio']);
  w.friends('ana', 'bia'); w.friends('bia', 'caio');
  for (const name of ['ana', 'bia', 'caio']) await w.begin(name);
  const send = (who, username, text) => w.act(who, 'chat.send', { username, text });
  for (const action of ['chat.open', 'chat.send', 'chat.report']) await assert.rejects(w.act('ana', action, { username: 'caio', text: 'oi' }), /precisam ser amigos/);
  const before = JSON.stringify(w.store.db.states.ana);
  let { chat } = await send('ana', 'bia', '  Oi!\u202e\u0000\n\n\n\nTudo <b>bem</b>? 😀 ');
  assert.deepEqual(chat.messages.map(item => [item.mine, item.text]), [[true, 'Oi!\n\nTudo <b>bem</b>? 😀']]);
  assert.equal(JSON.stringify(w.store.db.states.ana), before, 'conversar não muda o progresso');
  await send('caio', 'bia', 'segredo');
  assert.deepEqual((await w.act('bia', 'social')).social.unread, { ana: 1, caio: 1 });
  ({ chat } = await w.act('bia', 'chat.open', { username: 'ana' }));
  assert.equal(chat.messages[0].mine, false);
  assert.doesNotMatch(JSON.stringify(chat), /segredo/, 'uma conversa nunca mistura outra');
  assert.deepEqual((await w.act('bia', 'social')).social.unread, { caio: 1 });
  for (const text of ['', '  \n ', '\u200b', null, 5, {}, 'a'.repeat(N.chat.maxLength + 1)]) await assert.rejects(send('ana', 'bia', text), Server.ServerError);
  await send('ana', 'bia', '😀'.repeat(N.chat.maxLength));
  await assert.rejects(w.act('ana', 'chat.report', { username: 'bia' }), /ainda não mandou/);
  await w.act('bia', 'chat.report', { username: 'ana' });
  assert.deepEqual([w.store.db.reports[0].reported_id, w.store.db.reports[0].messages.length], ['ana', 2]);
  for (let i = 2; i < N.chat.perMinute; i++) await send('ana', 'bia', `${i}`);
  await assert.rejects(send('ana', 'bia', 'mais uma'), /Espere um minuto/);
  w.now += 61000;
  await send('ana', 'bia', 'agora sim');
  w.store.db.links = w.store.db.links.filter(link => link.requester_id !== 'ana');
  await assert.rejects(w.act('bia', 'chat.open', { username: 'ana' }), /precisam ser amigos/);
  assert.deepEqual((await w.act('bia', 'social')).social.unread, { caio: 1 }, 'amizade desfeita: a conversa fecha');
});

test('MonCards2: cada pessoa do torneio com arte tem o recorte para o cenário', () => {
  for (const npc of read('npcs').npcs.filter(item => item.image)) assert.ok(fs.existsSync(path.join(root, 'art', 'torneio', `${npc.id}.webp`)), npc.id);
  assert.ok(fs.existsSync(path.join(root, 'art', 'torneio', 'fundo.webp')));
  assert.ok(fs.existsSync(path.join(root, 'art', 'torneio', 'fundo-celular.webp')));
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

test('MonCards2, servidor: a sequência em dupla precisa ser ativada, vai até 3 amigos e libera a vaga quando se perde', async () => {
  const names = ['ana', 'bia', 'caio', 'duda', 'eva'];
  const w = world(names);
  for (const name of names) { await w.begin(name); if (name !== 'ana') w.friends('ana', name); }
  const duos = async who => Object.fromEntries((await w.act(who, 'load', { timeZone: 'America/Sao_Paulo' })).social.friends.map(person => [person.username, person.duo?.status || null]));
  const nextDay = () => { w.now = Math.floor(w.now / 86400000) * 86400000 + 86400000 + 12 * 3600000; };
  for (const name of names) await w.focus(name, 20);
  assert.deepEqual(await duos('ana'), { bia: null, caio: null, duda: null, eva: null }, 'focar no mesmo dia não cria dupla');
  await assert.rejects(w.act('bia', 'duo.start', { username: 'caio' }), /precisam ser amigos/);

  await w.act('ana', 'duo.start', { username: 'bia' });
  await w.act('ana', 'duo.start', { username: 'bia' });
  assert.equal((await duos('ana')).bia, 'asked', 'convidar de novo não aceita sozinho');
  assert.equal((await duos('bia')).ana, 'invited');
  await w.act('bia', 'duo.decline', { username: 'ana' });
  assert.equal((await duos('ana')).bia, null);
  for (const name of ['bia', 'caio', 'duda']) { await w.act('ana', 'duo.start', { username: name }); await w.act(name, 'duo.start', { username: 'ana' }); }
  await w.act('bia', 'duo.decline', { username: 'ana' });
  assert.deepEqual(await duos('ana'), { bia: 'active', caio: 'active', duda: 'active', eva: null }, 'recusar não desfaz uma dupla ativa');
  await assert.rejects(w.act('ana', 'duo.start', { username: 'eva' }), /já tem 3 sequências/);
  await w.act('eva', 'duo.start', { username: 'ana' });
  await assert.rejects(w.act('ana', 'duo.start', { username: 'eva' }), /já tem 3 sequências/, 'nem aceitando um convite');
  assert.equal(await w.store.startDuo({ a: 'ana', b: 'eva', since: '2027-01-10', max: N.duo.max }), false, 'dois aceites ao mesmo tempo também não passam');

  nextDay();
  for (const name of ['ana', 'bia', 'caio']) await w.focus(name, 20);
  assert.equal((await duos('ana')).duda, 'active', 'hoje ainda dá tempo');
  assert.equal(w.store.db.states.ana.state.stats.bestDuo, 2);
  // Caio e duda ficam sem Protetor: um dia sem focar acaba com a dupla.
  for (const name of ['caio', 'duda']) w.store.db.states[name].state.freezes = 0;
  nextDay();
  for (const name of ['ana', 'bia', 'caio']) await w.focus(name, 20);
  assert.deepEqual(await duos('ana'), { bia: 'active', caio: 'active', duda: null, eva: 'invited' }, 'a dupla perdida libera a vaga');
  await w.act('ana', 'duo.start', { username: 'eva' });
  assert.equal((await duos('eva')).ana, 'active');

  // Quem falhou e voltou a focar antes de alguém conferir também perdeu.
  nextDay(); nextDay();
  w.store.db.states.caio.state.streak = { count: 1, lastDate: '2027-01-14' };
  assert.equal((await duos('ana')).caio, null);
  // Protetor: o dia coberto não acaba com a dupla.
  assert.equal(G.duoBroken({ count: 4, lastDate: '2027-01-14', frozen: ['2027-01-13'] }, '2027-01-10', { today: '2027-01-15', yesterday: '2027-01-14' }), false);
  assert.equal(G.duoBroken({ count: 0, lastDate: null }, '2027-01-10', { today: '2027-01-11', yesterday: '2027-01-10' }), false, 'o dia da ativação é livre');
  assert.equal(G.duoBroken({ count: 0, lastDate: null }, '2027-01-10', { today: '2027-01-12', yesterday: '2027-01-11' }), true);

  // Desfazer a amizade também encerra a dupla.
  w.store.db.links = w.store.db.links.filter(link => link.addressee_id !== 'eva');
  await w.act('eva', 'social');
  assert.ok(!w.store.db.duos.some(duo => [duo.low_id, duo.high_id].includes('eva')));
});

test('MonCards2: a sequência em dupla conta os dias seguidos em que os dois focaram', () => {
  const days = (count, lastDate) => ({ count, lastDate });
  const duo = (a, b, since = '2026-01-01') => G.duoStreak(a, b, '2027-01-09', since);
  assert.equal(duo(days(50, '2027-01-10'), days(30, '2027-01-10'), '2027-01-09'), 2, 'conta só desde a ativação');
  assert.equal(duo(days(5, '2027-01-10'), days(3, '2027-01-10')), 3);
  assert.equal(duo(days(5, '2027-01-10'), days(3, '2027-01-09')), 3, 'hoje só um focou: vale até ontem');
  assert.equal(duo(days(1, '2027-01-10'), days(9, '2027-01-09')), 0, 'quem recomeçou hoje ainda não tem dia em comum');
  assert.equal(duo(days(5, '2027-01-10'), days(9, '2027-01-08')), 0, 'um dia sem um dos dois quebra');
  assert.equal(duo(days(0, null), days(9, '2027-01-10')), 0);
  // Dupla de antes da ativação: fica com os mesmos dias e não conta como perdida.
  const since = G.duoStart(days(12, '2027-01-09'), { count: 33, lastDate: '2027-01-10', frozen: ['2027-01-02'] }, '2027-01-09');
  assert.equal(since, '2026-12-29');
  assert.equal(duo(days(12, '2027-01-09'), days(34, '2027-01-10'), since), 12);
  for (const streak of [days(12, '2027-01-09'), days(34, '2027-01-10')]) assert.equal(G.duoBroken(streak, since, { today: '2027-01-10', yesterday: '2027-01-09' }), false);
  assert.equal(G.duoStart(days(12, '2027-01-05'), days(34, '2027-01-10'), '2027-01-09'), null);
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

const Notices = require('../MonCards2/rules/notices.js');
test('MonCards2: foco encerrado sem conexão entra depois, só com o tempo que foi feito', () => {
  const p = player().start();
  p.act('focus.start', { minutes: 60 });
  const { startedAt } = p.state.focus;
  p.now += 5 * 3600000;
  for (const wrong of [{ minutes: -1 }, { minutes: 2.5 }, { minutes: '20' }, { minutes: 20, startedAt: startedAt - 1 }]) assert.throws(() => p.act('focus.finish', wrong), G.GameError);
  assert.equal(p.act('focus.finish', { minutes: 25, startedAt }).minutes, 25);
  p.act('focus.start', { minutes: 30 });
  p.now += 12 * 60000;
  assert.equal(p.act('focus.finish', { minutes: 30 }).minutes, 12, 'o aparelho nunca aumenta o tempo');
});

test('MonCards2, notificações: hora certa, silêncio à noite e sem susto para quem tem Protetor', () => {
  const at = (hour, minute = 0) => Date.UTC(2027, 0, 10, hour, minute);
  const base = { timeZone: 'UTC', settings: {}, started: true, streak: { count: 0, lastDate: null }, day: { date: '2027-01-09', minutes: 50 }, focus: null, freezes: 0 };
  const due = (change, now) => Notices.dueReminder({ ...base, ...change }, now);
  assert.equal(due({}, at(17, 59)), null);
  assert.deepEqual([due({}, at(18)).kind, due({}, at(18)).app], ['study', 2]);
  assert.equal(due({}, at(20)), null, 'só até 2 horas depois do horário');
  for (const change of [{ started: false }, { day: { date: '2027-01-10', minutes: 5 } }, { settings: { notifications: { study: false } } }]) assert.equal(due(change, at(18)), null);
  const streak = { streak: { count: 4, lastDate: '2027-01-09' }, day: { date: '2027-01-10', minutes: 12 } };
  assert.match(due(streak, at(20)).body, /Foque 8 min/);
  assert.match(due({ ...streak, settings: { language: 'en' } }, at(20)).title, /4-day streak/);
  assert.equal(due(streak, at(22)), null);
  const calm = due({ ...streak, freezes: 1 }, at(20));
  assert.equal(calm.title, 'Hora de focar');
  assert.match(calm.body, /Foque 8 min/);
  assert.doesNotMatch(calm.title + calm.body, /acaba|perder|Protetor/, 'com Protetor, a sequência não acaba hoje');
  assert.equal(due({ ...streak, freezes: 1, streak: { count: 4, lastDate: '2027-01-10' } }, at(20)), null, 'quem já fez o dia não recebe');
  assert.match(due({ ...streak, freezes: 1, streak: { count: 4, lastDate: '2027-01-08' } }, at(20)).title, /4/, 'o último Protetor já cobre ontem: hoje corre risco');
  const focus = { focus: { minutes: 30, startedAt: at(15) } };
  assert.equal(due(focus, at(15, 30)), null, 'espera o app aberto encerrar sozinho');
  assert.equal(due(focus, at(15, 31)).tag, 'mc2-focus');
  assert.equal(due(focus, at(18)), null, 'tarde demais');
  assert.equal(due({ focus: { minutes: 30, startedAt: at(21, 45) } }, at(22, 16)), null, 'à noite, nada');
  const message = { kind: 'message', friend: { id: 'x', name: 'Ana' } };
  assert.match(Notices.battleNotice(message, base, at(12)).body, /^Ana mandou uma mensagem/);
  assert.equal(Notices.battleNotice(message, { ...base, settings: { notifications: { friends: false } } }, at(12)), null);
  assert.equal(Notices.battleNotice({ kind: 'cheer', cheer: 'foco', friend: { id: 'x', name: 'Ana' } }, base, at(23)), null);
  assert.match(Notices.battleNotice({ ...message, kind: 'duo' }, base, at(12)).body, /^Ana quer fazer uma sequência/);
  assert.match(Notices.battleNotice({ ...message, kind: 'duo-on' }, base, at(12)).body, /^Ana aceitou/);
});

test('MonCards2, servidor: avisa a primeira mensagem sem ler e a torcida, sem o texto; preferências e idioma ficam salvos', async () => {
  const w = world(['ana', 'bia']);
  w.friends('ana', 'bia');
  for (const name of ['ana', 'bia']) await w.begin(name);
  const events = [];
  const act = (who, action, payload) => Server.handleAction(w.store, who, action, payload, { now: w.now, data, uuid: () => 'u', randomInt: () => 0, notify: event => events.push(event) });
  await act('ana', 'chat.send', { username: 'bia', text: 'segredo' });
  await act('ana', 'chat.send', { username: 'bia', text: 'segredo 2' });
  await act('ana', 'friend.cheer', { username: 'bia', cheer: 'foco' });
  assert.deepEqual(events.map(event => [event.kind, event.userId, event.friend]), [['message', 'bia', { id: 'ana', name: 'ANA' }], ['cheer', 'bia', { id: 'ana', name: 'ANA' }]]);
  assert.doesNotMatch(JSON.stringify(events), /segredo/);
  await act('bia', 'chat.open', { username: 'ana' });
  await act('ana', 'chat.send', { username: 'bia', text: 'oi' });
  assert.equal(events.length, 3, 'depois de ler, a próxima avisa de novo');
  await act('bia', 'settings.notifications', { study: false, hour: 9 });
  for (const wrong of [{ hour: 23 }, { hour: '9' }, { study: 'sim' }]) await assert.rejects(act('bia', 'settings.notifications', wrong), Server.ServerError);
  const { state } = await act('bia', 'load', { timeZone: 'America/Sao_Paulo', language: 'en' });
  assert.deepEqual(state.settings, { notifications: { study: false, hour: 9 }, language: 'en' });
  assert.equal(G.upgradeState({ ...state, settings: undefined }).settings.language, undefined, 'conta antiga abre');
});

test('MonCards2: recomeçar apaga só o progresso, pede confirmação e guarda fuso e preferências', () => {
  const ctx = { now: 5, today: '2026-12-27', yesterday: '2026-12-26', timeZone: 'Europe/Rome' };
  const state = { ...G.createState(ctx), starter: 'Ignis', gold: 90, xp: 500, talks: ['boas-vindas'], timeZone: 'Europe/Rome', timeZoneChangedAt: 3, settings: { language: 'en' }, extra: 1 };
  assert.throws(() => G.applyAction(state, 'account.reset', {}, ctx), /Confirme/);
  const { state: next } = G.applyAction(state, 'account.reset', { confirm: 'RECOMECAR' }, ctx);
  assert.deepEqual(next, { ...G.createState(ctx), timeZoneChangedAt: 3, settings: { language: 'en' } });
  assert.equal(state.gold, 90);
});

test('MonCards2: cada conversa da história aparece uma vez, com pessoas e paradas que existem', () => {
  const story = read('historia');
  const npcs = read('npcs').npcs;
  // O tutorial também aparece uma vez só, mas os textos dele ficam na tela do Santuário.
  assert.deepEqual([...Object.keys(story.talks), 'tutorial'].sort(), [...G.TALKS].sort());
  for (const [id, lines] of Object.entries(story.talks)) {
    // Só as boas-vindas têm uma versão única (decisão do dono); as outras têm variações.
    assert.equal(Array.isArray(lines[0]), id !== 'boas-vindas', id);
    for (const line of lines.flat()) assert.ok(npcs.some(npc => npc.id === line.npc && npc.image), id);
    if (id.startsWith('parada-')) assert.ok(data.region.stops.some(stop => stop.id === Number(id.slice(7))), id);
  }
  const ctx = { now: 0, today: '2026-12-27', yesterday: '2026-12-26' };
  const old = G.createState(ctx);
  delete old.talks;
  assert.deepEqual(G.upgradeState(old).talks, []);
  let state = G.applyAction(old, 'talk.seen', { id: 'boas-vindas' }, ctx).state;
  state = G.applyAction(state, 'talk.seen', { id: 'boas-vindas' }, ctx).state;
  assert.deepEqual(state.talks, ['boas-vindas']);
  assert.throws(() => G.applyAction(state, 'talk.seen', { id: '__proto__' }, ctx), /não encontrada/);
});

test('MonCards2: a Jornada conhece todas as paradas e pessoas, e nada do mundo em 3D sai do lugar', () => {
  const journey = read('jornada');
  const file = name => fs.readFileSync(path.join(root, name), 'utf8');
  assert.deepEqual(Object.keys(journey.places).map(Number), data.region.stops.map(stop => stop.id));
  assert.equal(new Set(Object.values(journey.places)).size, data.region.stops.length, 'nomes repetidos');
  assert.deepEqual(journey.regions.flatMap(region => Array.from({ length: region.to - region.from + 1 }, (_, index) => region.from + index)), data.region.stops.map(stop => stop.id));
  // As paradas do cenário são as mesmas do mapa: o progresso de quem já jogava continua valendo.
  const places = [...file('mundo/src/0dados.js').matchAll(/\{ id: (\d+), u:/g)].map(match => Number(match[1]));
  assert.deepEqual(places, data.region.stops.map(stop => stop.id));
  // Página do mundo: todos os arquivos existem e têm a versão do jogo.
  const version = file('index.html').match(/js\/app\.js\?v=(\d+)/)[1];
  const page = file('mundo/index.html');
  for (const name of ['index', 'santuario', 'escolha', 'duelo']) for (const [, source, number] of file(`mundo/${name}.html`).matchAll(/<script src="([^"?]+)\?v=(\d+)"/g)) {
    assert.ok(fs.existsSync(path.join(root, 'mundo', source)), source);
    assert.equal(number, version, `${name}: ${source}`);
  }
  for (const [, source, number] of page.matchAll(/<script src="(src\/[^"?]+)\?v=(\d+)"/g)) {
    assert.ok(fs.existsSync(path.join(root, 'mundo', source)), source);
    assert.equal(number, version, source);
  }
  for (const [, source] of [...file('mundo/src/8bichos.js').matchAll(/EM_3D = (\{[^}]+\})/g)][0][1].matchAll(/: '(\w+)'/g)) assert.ok(fs.existsSync(path.join(root, 'mundo/esculturas', `${source}.json`)), source);
  // Todo monstro esculpido tem o próprio poder desenhado na luta em 3D.
  const powers = file('mundo/src/8poderes.js');
  for (const [, name] of [...file('mundo/src/8bichos.js').matchAll(/EM_3D = (\{[^}]+\})/g)][0][1].matchAll(/: '(\w+)'/g)) assert.match(powers, new RegExp(`^  ${name}\\(c`, 'm'), name);
  // Quem fala no mundo tem fala, e nenhuma delas conta o que é surpresa.
  const code = file('mundo/src/8povo.js') + file('mundo/src/9jogo.js') + file('mundo/src/7vida.js');
  for (const who of Object.keys(journey.people)) assert.ok(code.includes(who) || code.toLowerCase().includes(who.replace('faisca', 'faísca')), who);
  assert.ok(!/costantheon|templário/i.test(file('data/jornada.json') + file('data/historia.json')));
});

test('MonCards2: a pessoa escolhe o personagem, e contas antigas também são perguntadas', () => {
  const ctx = { now: 0, today: '2026-12-28', yesterday: '2026-12-27' };
  const old = G.createState(ctx);
  delete old.hero;
  assert.equal(G.upgradeState(old).hero, null);
  let state = old;
  for (const hero of G.HEROES) { state = G.applyAction(state, 'hero.choose', { hero }, ctx).state; assert.equal(G.upgradeState(state).hero, hero); }
  assert.throws(() => G.applyAction(state, 'hero.choose', { hero: '__proto__' }, ctx), /não encontrado/);
  // Toda pessoa posta no mundo existe no pacote de personagens.
  const file = name => fs.readFileSync(path.join(root, name), 'utf8');
  const people = file('mundo/gente3d.js');
  const names = [...(file('mundo/src/8povo.js') + file('mundo/src/7vida.js')).matchAll(/\b(?:pess|morador)\('([^']+)'/g)].map(match => match[1]);
  assert.ok(names.length > 20, String(names.length));
  for (const name of [...names, ...G.HEROES]) assert.match(people, new RegExp(`(^|[^\\p{L}])['"]?${name}['"]?\\s*[:(,]`, 'mu'), name);
  for (const hero of G.HEROES) assert.ok(fs.existsSync(path.join(root, `art/pessoas/${hero}.webp`)), hero);
});

test('MonCards2: todo texto tem tradução em inglês', () => {
  const vm = require('node:vm');
  const { ROOT, fromCode } = require('./helpers/ui-strings.js');
  const file = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
  const load = () => vm.runInNewContext(`${file('MonCards/js/i18n-en.js')}\n${file('MonCards2/js/i18n-en.js')}\n${file('MonCards/js/i18n.js')}\nMonCardsI18n`, {
    localStorage: { getItem: key => (key === 'moncards-lang' ? 'en' : null), setItem() {}, key() {}, length: 0 }, navigator: { languages: ['en'] },
    document: { documentElement: { nodeType: 0 } }, MutationObserver: class { observe() {} }, window: { confirm() {}, prompt() {} }
  });
  const translated = text => ['1', 'Xy'].some(sample => { const i18n = load(); i18n.tr(text.replaceAll('{}', sample)); return [...i18n.missing].every(item => item === 'Xy'); });
  const ignored = new Set(JSON.parse(file('tests/fixtures/i18n-ignored-mc2.json')).texts);
  const code = ['js/app', 'js/amigos', 'js/presenca', 'js/conquistas', 'js/avisos', 'js/arena', 'js/luta', 'js/luta3d', 'js/duelo', 'mundo/src/d2lutador', 'mundo/src/d3motor', 'mundo/src/d4modos', 'mundo/src/d5tela', 'js/atualiza', 'js/map', 'js/jornada', 'js/santuario', 'rules/rooms', 'js/heroi', 'js/treino', 'js/foco3d', 'js/som', 'rules/game', 'rules/sanctuary', 'rules/goals', 'rules/server', 'rules/numbers'].flatMap(name => [...fromCode(`MonCards2/${name}.js`)]);
  const speeches = [];
  const walk = value => { if (Array.isArray(value)) value.forEach(walk); else if (typeof value === 'string') speeches.push(value); else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) if (key !== 'npc' && key !== 'needsFocus') walk(item); };
  walk(read('torneio'));
  walk({ ...read('historia'), until: null });
  walk({ ...read('jornada'), regions: read('jornada').regions.map(region => region.name) });
  const catalog = data.monsters.flatMap(monster => [monster.role, monster.element, monster.ability.name, ...(monster.variants || []).map(item => item.description)]).concat(data.cards.map(card => card.name));
  const texts = [...code, ...speeches.map(text => text.replace('{selvagem}', '{}').replace('{monstro}', '{}').replace('{foco}', '1 h 20 min')), ...catalog].filter(Boolean);
  assert.deepEqual([...new Set(texts)].filter(text => !ignored.has(text) && !translated(text)), [], 'traduza em MonCards2/js/i18n-en.js ou, se não for texto de tela, acrescente a tests/fixtures/i18n-ignored-mc2.json');
});

test('MonCards2: a vida continua entre as lutas do mapa, e desmaiado não luta', () => {
  const p = player().start();
  p.act('stop.training', { stop: 0 });
  p.state.energyPoints = 99 * N.energy.pointsPerEnergy;
  const { battle } = p.act('stop.fight', { stop: 1 });
  const after = battle.teams[0][0];
  assert.equal(after.startHp, after.maxHp, 'a primeira luta começa cheia');
  const life = G.lifeOf(p.state.monsters[0]);
  const expected = (unit, won) => Math.min(1, unit.remainingHp / unit.maxHp + (won ? .5 : 0));
  assert.ok(Math.abs(life - expected(after, battle.winner === 0)) < .0001);
  p.state.monsters[0].life = .5;
  const next = p.act('stop.fight', { stop: 1 }).battle;
  assert.equal(next.teams[0][0].startHp, Math.round(next.teams[0][0].maxHp / 2));
  for (const foe of next.teams[1]) assert.equal(foe.startHp, foe.maxHp, 'o adversário sempre começa cheio');
  p.state.monsters[0].life = 0;
  const energy = G.energyOf(p.state);
  assert.throws(() => p.act('stop.fight', { stop: 1 }), /desmaiada/);
  assert.equal(G.energyOf(p.state), energy);
  // Duelo com amigo: todos cheios, e a vida do mapa não muda.
  const duel = G.duel(p.state, player('Aquilo').start().state, p.ctx());
  assert.equal(duel.battle.teams[0][0].startHp, duel.battle.teams[0][0].maxHp);
  assert.equal(p.state.monsters[0].life, 0);
});

test('MonCards2: descanso divide a cura, e quem fica com a vida cheia começa a treinar', () => {
  const setup = (lives, minutes = 10) => {
    const p = player().start();
    p.state.monsters.push(...['Aquilo', 'Sylvi'].map((id, i) => ({ instanceId: `x${i}`, id, level: 5, xp: 0, variant: null, equipment: [] })));
    p.state.xp = N.player.levels[4];
    p.state.team = p.state.monsters.map(monster => monster.instanceId);
    p.state.monsters.forEach((monster, i) => { monster.level = 30; monster.xp = 0; if (lives[i] !== undefined) monster.life = lives[i]; });
    p.act('focus.start', { minutes, });
    p.now += minutes * 60000;
    p.act('focus.finish');
    return p.state.monsters.map(monster => [Math.round(G.lifeOf(monster) * 100), monster.xp]);
  };
  // Sozinho: 12% por minuto, então 8 min e 20 s até encher; o último minuto inteiro é de treino.
  assert.deepEqual(setup([0]), [[100, 1], [100, 10], [100, 10]]);
  assert.deepEqual(setup([0, 0]), [[60, 0], [60, 0], [100, 10]]);
  assert.deepEqual(setup([0, 0, 0]), [[40, 0], [40, 0], [40, 0]]);
  // Quem enche antes treina, e a cura dele passa para o outro: 5 min até o primeiro encher, mais 50% ÷ 12% = 4 min e 10 s.
  assert.deepEqual(setup([.7, .2], 30), [[100, 25], [100, 20], [100, 30]]);
  // Ninguém escolhe: só a equipe se recupera, e o que uma página antiga mandar em `rest` não muda nada.
  const r = player().start();
  r.state.monsters.push({ instanceId: 'r', id: 'Aquilo', level: 5, xp: 0, variant: null, equipment: [], life: .9 });
  r.act('focus.start', { minutes: 30, rest: ['r'] }); r.now += 1800000; r.act('focus.finish');
  assert.equal(G.lifeOf(r.state.monsters[1]), .9);
  assert.equal(r.state.monsters[1].xp, 0);
  // Foco começado antes da mudança, com alguém da reserva: termina como a pessoa escolheu.
  r.act('focus.start', { minutes: 30 }); r.state.focus.rest = ['r']; r.now += 1800000; r.act('focus.finish');
  assert.equal(G.lifeOf(r.state.monsters[1]), 1);
  const p = player().start();
  const id = p.state.monsters[0].instanceId;
  p.act('focus.start', { minutes: 10 });
  assert.equal(p.state.focus.rest, undefined, 'quem está cheio treina');
  p.state.focus = null;
  p.state.monsters[0].life = .2;
  p.act('focus.start', { minutes: 10, rest: 'x' });
  assert.deepEqual(p.state.focus.rest, [id], 'o machucado da equipe se recupera sozinho');
  p.now += 600000; p.act('focus.finish');
  assert.equal(G.lifeOf(p.state.monsters[0]), 1);
  // Dia novo: todos acordam com a vida cheia, uma vez por dia.
  p.nextDay();
  p.act('focus.start', { minutes: 10 });
  assert.equal(G.lifeOf(p.state.monsters[0]), 1);
  p.state.monsters[0].life = .3;
  p.now += 600000;
  p.act('focus.finish');
  assert.equal(G.lifeOf(p.state.monsters[0]), .3, 'machucado depois de começar: a cura é decidida no começo do foco');
});

test('MonCards2: Curativo, Reviver, kit do começo e ovo da loja', () => {
  const p = player().start();
  assert.deepEqual(p.state.items, { curativo: 3, reviver: 1 });
  const [monster] = p.state.monsters;
  const use = item => p.act('item.use', { item, instanceId: monster.instanceId });
  const life = value => { p.state.monsters[0].life = value; };
  assert.throws(() => use('curativo'), /cheia/);
  life(.2); use('curativo'); assert.equal(G.lifeOf(p.state.monsters[0]), .7);
  use('curativo'); assert.equal(G.lifeOf(p.state.monsters[0]), 1);
  life(0); assert.throws(() => use('curativo'), /desmaiado/);
  use('reviver'); assert.equal(G.lifeOf(p.state.monsters[0]), .5);
  assert.throws(() => use('reviver'), G.GameError);
  assert.equal(p.state.items.curativo, 1);
  assert.throws(() => p.act('stop.fight', { stop: 0, item: { id: 'curativo', instanceId: monster.instanceId } }), G.GameError);
  // Conta de antes desta mudança: recebe o kit uma vez só.
  const old = { ...p.state, items: { vida: 1 } }; delete old.kit;
  const upgraded = G.upgradeState(old);
  assert.deepEqual(upgraded.items, { vida: 1, curativo: 3, reviver: 1 });
  assert.deepEqual(G.upgradeState(upgraded).items, upgraded.items);
  // Ovo: 100 de ouro, no nível 2, sorteado entre todos os Comuns; pode repetir.
  p.state.gold = 100;
  assert.throws(() => p.act('shop.egg'), /nível 2/);
  p.state.xp = N.player.levels[1];
  p.act('shop.egg');
  assert.equal(p.state.gold, 0);
  assert.throws(() => p.act('shop.egg'), /Faltam 100/);
  p.state.gold = 10000;
  p.state.xp = N.player.levels[4];
  for (let i = 0; i < 90; i++) p.act('shop.egg');
  assert.ok(new Set(p.state.monsters.map(item => item.id)).size < p.state.monsters.length, 'vem repetido');
  const team = G.activeMonsters(p.state).map(item => item.id);
  assert.equal(team.length, 3);
  // Dois iguais podem lutar juntos; três, não.
  const copies = p.state.monsters.filter(item => p.state.monsters.filter(other => other.id === item.id).length > 2);
  const [one, two, three] = copies.filter(item => item.id === copies[0].id).map(item => item.instanceId);
  assert.throws(() => p.act('team.set', { ids: [one, two, three] }), /no máximo 2/);
  p.act('team.set', { ids: [one, two] });
  p.state.energyPoints = 9999;
  const fight = p.act('stop.training', { stop: 0 }) && p.act('stop.fight', { stop: 1 }).battle;
  assert.deepEqual(fight.teams[0].map(item => item.instanceId), [one, two]);
  assert.equal(fight.teams[0][0].id, fight.teams[0][1].id);
  // Cada um guarda a própria vida.
  for (const after of fight.teams[0]) assert.ok(Math.abs(G.lifeOf(p.state.monsters.find(item => item.instanceId === after.instanceId)) - Math.min(1, after.remainingHp / after.maxHp + (fight.winner === 0 ? .5 : 0))) < .0001);
});

test('MonCards2: prêmio surpresa entra no lugar das moedas fixas, nas chances aprovadas', () => {
  const count = { gold: 0, curativo: 0, reviver: 0, card: 0 };
  const p = player().start();
  p.act('stop.training', { stop: 0 });
  const before = p.state;
  for (let i = 0; i < 4000; i++) {
    p.state = JSON.parse(JSON.stringify(before));
    p.state.monsters[0].level = 20;
    const { rewards } = p.act('stop.fight', { stop: 1 });
    const kinds = [rewards.gold ? 'gold' : null, rewards.item, rewards.cards && 'card'].filter(Boolean);
    assert.equal(kinds.length, 1, 'um prêmio só');
    if (rewards.gold) assert.ok(rewards.gold >= 5 && rewards.gold <= 15);
    assert.equal(p.state.gold - before.gold, rewards.gold);
    count[kinds[0]]++;
  }
  for (const [kind, percent] of Object.entries(N.prize.weights)) assert.ok(Math.abs(count[kind] / 40 - percent) < 3, `${kind}: ${count[kind] / 40}%`);
});

test('MonCards2: vencer cura metade da vida da equipe, inclusive de quem desmaiou; perder não cura', () => {
  const run = level => {
    const p = player().start();
    p.act('stop.training', { stop: 0 });
    p.state.xp = N.player.levels[2];
    p.state.monsters[0].level = level;
    p.state.monsters.push({ instanceId: 'x', id: 'Aquilo', level: 1, xp: 0, variant: null, equipment: [], life: 0 }, { instanceId: 'r', id: 'Sylvi', level: 1, xp: 0, variant: null, equipment: [], life: .1 });
    p.state.team = [p.state.monsters[0].instanceId, 'x'];
    p.state.monsters[0].life = .4;
    const { won } = p.act('stop.fight', { stop: 1 });
    return [won, ...p.state.monsters.map(monster => G.lifeOf(monster))];
  };
  const [won, , fainted, reserve] = run(40);
  assert.deepEqual([won, fainted, reserve], [true, .5, .1], 'a reserva não muda');
  const lost = [1, 2, 3].map(() => run(1)).find(([win]) => !win);
  assert.deepEqual(lost, [false, 0, 0, .1]);
});

test('MonCards2: ouro do foco soma os minutos do dia e para nos 120', () => {
  assert.equal(G.focusCoins(30, 0), 15);
  assert.equal(G.focusCoins(15, 0) + G.focusCoins(15, 15), 15, 'dois focos de 15 valem um de 30');
  assert.equal(G.focusCoins(120, 0), 60);
  assert.equal(G.focusCoins(60, 100), 10);
  assert.equal(G.focusCoins(60, 120), 0);
  const p = player().start();
  assert.equal(p.focus(30, 25).gold, 10);
  assert.equal(p.state.gold, 10);
});

test('MonCards2: o nível 6 dá um ovo grátis, uma vez só, também a quem já estava lá', () => {
  const p = player().start();
  p.act('stop.training', { stop: 0 });
  p.state.xp = N.player.levels[5] - 1;
  p.state.levelGift = false;
  p.state.monsters[0].level = 40;
  const { levelUp } = p.act('stop.fight', { stop: 1 });
  assert.deepEqual(levelUp.unlocks, ['freeEgg']);
  assert.equal(p.state.freeEggs, 1);
  p.state.gold = 0;
  p.act('shop.egg');
  assert.equal(p.state.monsters.length, 2);
  assert.equal(p.state.freeEggs, 0);
  assert.throws(() => p.act('shop.egg'), /Faltam 100/);
  assert.equal(G.upgradeState(p.state).freeEggs, 0, 'não ganha de novo');
  const old = { ...p.state }; delete old.freeEggs; delete old.levelGift;
  assert.equal(G.upgradeState(G.upgradeState(old)).freeEggs, 1);
  assert.equal(G.upgradeState({ ...old, xp: 0 }).freeEggs, 0);
});

test('MonCards2: repetidos viram ouro ou XP, e o ovo do mapa nunca trava', () => {
  const p = player().start();
  const card = data.cards.find(item => item.compatibility === 'universal').id;
  const [main] = p.state.monsters;
  const add = (instanceId, extra = {}) => p.state.monsters.push({ instanceId, id: 'Ignis', level: 1, xp: 0, variant: null, equipment: [], ...extra });
  add('a', { level: 5, equipment: [card] }); add('b'); add('c', { id: 'Aquilo' });
  const sell = instanceIds => p.act('monster.sellRepeated', { instanceIds });
  for (const ids of [[], 'a', ['a', 'a'], ['nada'], ['c'], [main.instanceId]]) assert.throws(() => sell(ids), G.GameError);
  const gold = p.state.gold;
  assert.deepEqual(sell(['a']), { count: 1, gold: 50 });
  assert.equal(p.state.gold, gold + 50);
  assert.equal(p.state.cards[card], 1, 'a carta de efeito volta');
  assert.throws(() => p.act('monster.feed', { targetId: 'c', sourceId: 'b' }), /mesmo monstro/);
  assert.throws(() => p.act('monster.feed', { targetId: 'b', sourceId: 'b' }), /outra carta/);
  // A carta usada estava na equipe: a outra fica no lugar dela.
  const result = p.act('monster.feed', { targetId: 'b', sourceId: main.instanceId });
  assert.equal(result.xp, 400 + Math.floor(N.demo.xp / 2));
  assert.deepEqual(p.state.team, ['b']);
  assert.ok(result.level > 5);
  assert.throws(() => sell(['b']), G.GameError, 'a última não sai');
  // Com todas as espécies, o ovo do mapa ainda abre.
  p.state.monsters = data.monsters.filter(item => item.cardRarity === 'Comum' && !item.foeOnly).map((item, i) => ({ instanceId: `t${i}`, id: item.id, level: 1, xp: 0, variant: null, equipment: [] }));
  p.state.team = ['t0'];
  p.state.energyPoints = 9999;
  const egg = data.region.stops.find(stop => stop.kind === 'egg');
  for (const id of egg.after) p.state.stops[id] = { wins: 3, seen: [], done: true };
  p.act('stop.egg', { stop: egg.id });
  assert.equal(p.state.stops[egg.id].done, true);
});

// ---------- lutas ao vivo ----------

const Live = require('../MonCards2/rules/live.js');
// Joga como a tela: toca em tudo o que der, em golpes sorteados, e manda os toques.
function playLive(p, action, stop, taps = 7) {
  const { fight } = p.act(action, { stop, live: true });
  const live = Live.create(G.fightTeams(fight, data), data, fight.seed);
  while (live.state.winner === undefined) {
    if (live.state.step % taps === 2) live.command('p');
    if (live.state.step % taps === 5) live.command(live.state.step % 3);
    if (live.state.step === 9) live.command('a');
    if (live.state.step === 13) live.command('m');
    live.step();
  }
  return { fight, live, result: p.act('fight.finish', { seed: fight.seed, commands: live.state.commands }) };
}
function team(p, level = 8) {
  p.state.monsters = ['Ignis', 'Cryon', 'Aquilo'].map((id, index) => ({ instanceId: `t${index}`, id, level, xp: 0, variant: '1', equipment: [] }));
  p.state.team = ['t0', 't1', 't2'];
  p.state.xp = 99999;
  p.state.energyPoints = 99999;
  return p;
}

test('MonCards2, luta ao vivo: o servidor chega ao mesmo resultado que a tela, em todas as lutas do mapa', () => {
  let count = 0;
  let won = 0;
  for (const stop of data.region.stops.filter(item => item.fights)) {
    const p = team(player().start(), stop.level + 1);
    p.state.monsters[1].life = .4;
    p.state.items = { vida: 9 };
    for (const before of data.region.stops) if (before.id !== stop.id) p.state.stops[before.id] = { wins: 0, seen: [], done: true };
    const energy = p.state.energyPoints;
    const { live, result, fight } = playLive(p, 'stop.fight', stop.id);
    assert.ok(energy > p.state.energyPoints, 'a energia é gasta');
    assert.equal(result.winner, live.state.winner);
    assert.deepEqual(result.left, live.state.teams.map(list => list.map(monster => monster.hp)), 'mesma vida no fim');
    for (const monster of live.state.teams.flat()) assert.ok(Number.isInteger(monster.hp) && monster.hp >= 0);
    assert.equal(p.state.fight, null);
    assert.throws(() => p.act('fight.finish', { seed: fight.seed, commands: [] }), /já terminou/);
    const replay = G.replayOf(JSON.parse(JSON.stringify(p.state)), stop.id, 0, data);
    assert.equal(replay.live, true);
    assert.deepEqual(replay.commands, live.state.commands);
    assert.ok(JSON.stringify(p.state.stops[stop.id].replays).length < 1200);
    count++; if (result.won) { won++; assert.equal(p.state.stops[stop.id].wins, 1); }
  }
  assert.ok(won > 3 && won < count, `${won} de ${count}`);
});

test('MonCards2, luta ao vivo: pedir outra luta com uma aberta devolve a mesma, sem gastar nada nem terminar escondido', () => {
  const p = player().start();
  p.state.energyPoints = 5000;
  p.state.stops[0] = { wins: 0, seen: [], done: true };
  const first = p.act('stop.fight', { stop: 1, live: true });
  const { energyPoints } = p.state;
  const again = p.act('stop.fight', { stop: 1, live: true });
  assert.deepEqual(again.fight, first.fight);
  assert.deepEqual(p.state.fight, first.fight);
  assert.equal(p.state.energyPoints, energyPoints);
  assert.ok(!p.state.stops[1]?.replays, 'a luta não pode ter terminado');
});

test('MonCards2: a página nunca encerra uma luta aberta sem mostrá-la, e o jogo sabe a própria versão', () => {
  const file = name => fs.readFileSync(path.join(root, name), 'utf8');
  const app = file('js/app.js');
  // O único fight.finish da tela é o que sai no fim da luta mostrada.
  assert.equal(app.match(/'fight\.finish', \{/g).length, 1);
  assert.match(app, /if \(App\.state\?\.fight && !G\.DURING_FIGHT\.has\(action\)\).*resumeFight\(true\)/);
  // js/atualiza.js lê a versão publicada por esta linha do index.html; tudo da página tem o mesmo número.
  const page = file('index.html'), version = page.match(/js\/app\.js\?v=(\d+)/)[1];
  for (const [, source, number] of page.matchAll(/"([^"]*MonCards2\/[^"?]+)\?v=(\d+)"/g)) assert.equal(number, version, source);
  assert.match(page, new RegExp(`js/atualiza\\.js\\?v=${version}`));
});

test('MonCards2, luta ao vivo: toques inventados não mudam as regras, e quem abandona não escapa', () => {
  const p = team(player().start());
  p.state.stops[0] = { wins: 0, seen: [], done: true };
  const before = JSON.parse(JSON.stringify(p.state));
  const { fight } = p.act('stop.fight', { stop: 1, live: true });
  assert.equal(fight.seed, p.state.fight.seed);
  const open = p.state;
  // Lixo e toques impossíveis (poder ainda carregando, monstro que não existe) são ignorados.
  const clean = p.act('fight.finish', { seed: fight.seed, commands: [] });
  p.state = open;
  const dirty = p.act('fight.finish', { seed: fight.seed, commands: [null, 'x', [0, 9], [-1, 'p'], [1.5, 'p'], [0, '__proto__'], [2, 0]] });
  assert.deepEqual(dirty.left, clean.left);
  p.state = open;
  assert.doesNotThrow(() => p.act('fight.finish', { seed: fight.seed, commands: Array.from({ length: 5000 }, () => [0, 'p']) }));
  // Ver uma conversa não encerra a luta; mexer no jogo encerra, no automático.
  p.state = open;
  p.act('talk.seen', { id: 'boas-vindas' });
  assert.ok(p.state.fight);
  const auto = Live.run(G.fightTeams(fight, data), data, fight.seed, [[0, 'a']]);
  p.act('team.set', { ids: ['t0', 't1'] });
  assert.equal(p.state.fight, null);
  assert.equal(p.state.stops[1].wins, auto.winner === 0 ? 1 : 0);
  assert.ok(p.state.energyPoints < before.energyPoints);
  // Conta antiga, sem o campo novo.
  delete before.fight;
  assert.equal(G.upgradeState(before, data).fight, null);
});

test('MonCards2, luta ao vivo: troca custa o primeiro ataque, abre depois de 3, e o poder respeita a recarga', () => {
  const mine = ['Ignis', 'Cryon'].map((monsterId, index) => ({ monsterId, instanceId: `m${index}`, level: 20 }));
  const live = Live.create([mine, [{ monsterId: 'Bronti', level: 20 }]], data, 5, [false, false]);
  assert.equal(live.command('p').length, 1);
  assert.equal(live.command('p').length, 0, 'carregando');
  assert.equal(live.command(1).length, 1);
  assert.equal(live.command(0).length, 0, 'ainda não pode trocar de volta');
  const mineOnly = [];
  while (mineOnly.length < 7) mineOnly.push(...live.step().filter(item => item.side === 0 && ['attack', 'wait'].includes(item.kind)));
  assert.deepEqual(mineOnly.slice(0, 3).map(item => item.kind), ['wait', 'wait', 'attack']);
  assert.equal(live.canSwap(0, 0), true);
  assert.equal(live.command(0).length, 1);
});

test('MonCards2: o duelo ao vivo é igual para quem refaz, e a página antiga continua atendida', () => {
  const [a, b] = [team(player().start()), team(player().start(), 6)];
  const duel = G.duel(a.state, b.state, a.ctx(), true);
  assert.equal(Live.run(duel.duel.teams, data, duel.duel.seed, [], [true, true]).winner, duel.winner);
  assert.ok(G.duel(a.state, b.state, a.ctx()).battle.log.length);
});

test('MonCards2: o replay refaz a luta igual, e nunca mostra outra no lugar', () => {
  const card = data.cards.find(item => item.compatibility === 'universal').id;
  const plain = battle => JSON.parse(JSON.stringify(battle.log, (key, value) => (/instanceid$/i.test(key) ? undefined : value)));
  let lost = 0;
  let count = 0;
  for (const stop of data.region.stops.filter(item => item.fights)) for (const level of [1, stop.level, 50]) {
    const p = player().start();
    p.state.xp = 99999;
    p.state.monsters = ['Ignis', 'Ignis', 'Aquilo'].map((id, index) => ({ instanceId: `t${index}`, id, level, xp: 0, variant: '1', equipment: index || level < 5 ? [] : [card], ...(index === 1 ? { life: .4321 } : {}) }));
    p.state.team = ['t0', 't1', 't2'];
    p.state.items = { vida: 9 };
    p.state.energyPoints = 99999;
    for (const before of data.region.stops) if (before.id !== stop.id) p.state.stops[before.id] = { wins: 0, seen: [], done: true };
    assert.equal(G.hasReplay(p.state, stop.id, 0), false, 'conta antiga, sem lutas gravadas');
    assert.equal(G.replayOf(p.state, stop.id, 0, data), null);
    const check = (action, payload) => {
      const { battle, index, won } = p.act(action, { stop: stop.id, ...payload });
      const key = action === 'stop.platinum' ? 'platinum' : index;
      const state = JSON.parse(JSON.stringify(p.state));
      const replay = G.replayOf(state, stop.id, key, data);
      assert.ok(replay, `parada ${stop.id}, luta ${key}`);
      assert.equal(replay.winner, battle.winner);
      assert.deepEqual(plain(replay), plain(battle));
      count++; if (!won) lost++;
      // Mapa mudado depois da luta: o final não bate, e a luta não aparece.
      const other = structuredClone(data);
      const there = other.region.stops.find(item => item.id === stop.id);
      for (const foe of (key === 'platinum' ? there.platinum : there.fights[key]).foes) foe.level = foe.level === 50 ? 1 : 50;
      assert.equal(G.replayOf(state, stop.id, key, other), null);
      return won;
    };
    let won = check('stop.fight', { item: { id: 'vida', instanceId: 't0' } });
    while (won && !p.state.stops[stop.id].done) won = check('stop.fight');
    if (won && stop.platinum && p.state.monsters.some(monster => monster.life !== 0)) check('stop.platinum');
    assert.ok(JSON.stringify(p.state.stops[stop.id].replays).length < 2200, 'o progresso não pode pesar');
  }
  assert.ok(lost > 5 && count - lost > 20, `${count} lutas, ${lost} perdidas`);
});

// ---------- Brilhos, capas, Protetor, prêmios da sequência, missões e conquistas ----------

const Goals = require('../MonCards2/rules/goals.js');
const fights = data.region.stops.filter(stop => stop.kind === 'fight');
// Equipe muito forte, para as lutas serem sempre vencidas.
function strong(p) {
  p.state.monsters[0].level = N.maxMonsterLevel;
  p.state.energyPoints = 1e9;
  return p;
}

test('MonCards2: Brilhos do foco contam os minutos do dia, até 120', () => {
  assert.equal(G.focusBrilhos(20, 0), 1);
  assert.equal(G.focusBrilhos(10, 10), 1, 'dois focos curtos valem o mesmo que um longo');
  assert.equal(G.focusBrilhos(240, 0), 6);
  assert.equal(G.focusBrilhos(60, 120), 0);
  const p = player().start();
  p.state.missions = {};
  const { brilhos } = p.focus(40);
  assert.equal(brilhos, 2);
});

test('MonCards2: 1 Brilho a cada 2 vitórias normais, e a capa surpresa já é da pessoa', () => {
  const p = strong(player().start());
  const got = [];
  const [stop] = fights;
  for (const id of stop.after) p.state.stops[id] = { wins: 0, seen: [], done: true, platinum: false, platinumSeen: false };
  for (const _ of stop.fights) {
    p.state.missions = {};
    const { won, rewards } = p.act('stop.fight', { stop: stop.id });
    assert.ok(won);
    got.push(rewards.brilhos || 0);
    if (rewards.cover) assert.ok(p.state.covers.owned.includes(rewards.cover) && !p.state.covers.open.includes(rewards.cover));
  }
  assert.deepEqual(got.slice(0, 3), [0, 1, 0]);
  const [first, second] = [data.region.stops.find(item => item.id === 20), data.region.stops.find(item => item.id === 33)];
  assert.deepEqual([first.reward.brilhos, second.reward.brilhos, N.rewards.platinum.brilhos], [8, 10, 3]);
});

test('MonCards2: a tela "Você ganhou" nunca mostra algo que ainda precisa ser comprado', () => {
  assert.equal(N.covers.winChance, 5);
  const boss = data.region.stops.find(item => item.id === 20);
  for (let round = 0; round < 12; round++) {
    const p = strong(player().start());
    for (const id of boss.after) p.state.stops[id] = { wins: 0, seen: [], done: true, platinum: false, platinumSeen: false };
    // Só falta uma capa, e ela já estava à venda: vem de graça e sai da lista de compras.
    const last = N.covers.list.find(cover => !p.state.covers.owned.includes(cover));
    p.state.covers = { owned: N.covers.list.filter(cover => cover !== last), open: [last] };
    const { won, rewards } = p.act('stop.fight', { stop: boss.id });
    if (!won) continue;
    assert.equal(rewards.cover, last);
    assert.deepEqual(p.state.covers.open, []);
    assert.ok(p.state.covers.owned.includes(last));
    const [monster, variant] = last.split(':');
    p.act('profile.set', { monster, variant });
    const source = fs.readFileSync(path.join(__dirname, '../MonCards2/js/conquistas.js'), 'utf8');
    const sheet = source.slice(source.indexOf('function coverSheet('), source.indexOf('function coversHtml(')).replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(sheet, /price|Brilho|loja|comprar/i);
    return;
  }
  assert.fail('O chefe não foi vencido nenhuma vez.');
});

test('MonCards2: quem "ganhou" uma capa que precisava comprar recebe de graça, uma vez, com uma mensagem', () => {
  const p = player().start();
  assert.deepEqual(p.state.coverGift, []);
  const own = G.coverOf('Ignis', p.state.monsters[0].variant);
  const old = JSON.parse(JSON.stringify(p.state));
  delete old.coverGift;
  old.monsters.push({ ...old.monsters[0], id: 'Bronti', variant: '1', instanceId: 'outro' });
  old.covers = { owned: [own], open: ['Bronti:3', 'Glacius:2', 'Cryon:3'] };
  const next = G.upgradeState(old, data);
  assert.deepEqual(next.covers, { owned: [own, 'Glacius:2', 'Cryon:3'], open: ['Bronti:3'] }, 'a do monstro que ela tem continua à venda');
  assert.deepEqual(next.coverGift, ['Glacius:2', 'Cryon:3']);
  assert.equal(next.brilhos, old.brilhos);
  assert.deepEqual(old.covers.owned, [own], 'o estado lido não é mudado');
  assert.deepEqual(G.upgradeState(next, data).coverGift, next.coverGift, 'a mensagem fica até ser vista');
  p.state = next;
  p.act('covers.seen');
  assert.deepEqual(p.state.coverGift, []);
  p.state.covers.open.push('Zaptor:2');
  const again = G.upgradeState(p.state, data);
  assert.deepEqual([again.coverGift, again.covers.open], [[], ['Bronti:3', 'Zaptor:2']], 'só uma vez');
});

test('MonCards2: a capa do primeiro monstro é grátis; as outras são liberadas e custam Brilhos', () => {
  const p = player().start();
  const own = G.coverOf('Ignis', p.state.monsters[0].variant);
  assert.deepEqual(p.state.covers, { owned: [own], open: [] });
  assert.ok(N.covers.list.length === 19 && !N.covers.list.some(cover => cover.startsWith('GranitoNormal') || cover === 'Costantheon:3'));
  p.state.xp = N.player.levels[5];
  p.state.freeEggs = 1;
  const { monster } = p.act('shop.egg');
  const cover = p.state.covers.open[0] || own;
  assert.equal(cover.split(':')[0], monster.id);
  p.state.covers.open = ['Sylvi:1'];
  p.state.brilhos = 19;
  assert.throws(() => p.act('cover.buy', { cover: 'Sylvi:1' }), /Faltam 1 Brilhos/);
  assert.throws(() => p.act('cover.buy', { cover: 'Magmor:1' }), /não foi liberada/);
  assert.throws(() => p.act('profile.set', { monster: 'Sylvi', variant: '1' }), /ainda não tem esta capa/);
  p.state.brilhos = 20;
  p.act('cover.buy', { cover: 'Sylvi:1' });
  p.act('profile.set', { monster: 'Sylvi', variant: '1' });
  assert.equal(p.state.brilhos, 0);
  assert.throws(() => p.act('cover.buy', { cover: 'Sylvi:1' }), /já tem esta capa/);
});

test('MonCards2: o Protetor salva a sequência, só é gasto quando cobre a falta inteira e vai até 2', () => {
  const p = player().start();
  assert.equal(p.state.freezes, 1);
  p.focus(20);
  p.nextDay(); p.nextDay();
  assert.equal(G.streakNow(p.state, p.ctx()), 1, 'a tela já mostra a sequência salva');
  const { result } = G.applyAction(p.state, 'talk.seen', { id: 'boas-vindas' }, p.ctx());
  assert.ok(result);
  assert.equal(p.focus(20).streak, 2, 'o dia protegido não soma');
  assert.equal(p.state.freezes, 0);
  assert.equal(p.state.inbox.filter(news => news.freeze).length, 1);
  p.nextDay(); p.nextDay();
  assert.equal(p.focus(20).streak, 1, 'sem Protetor, quebra');
  Object.assign(p.state, { freezes: 1, xp: N.player.levels[1], gold: 100 });
  p.act('shop.freeze');
  assert.equal(p.state.gold, 100 - 50);
  p.state.gold = 100;
  assert.throws(() => p.act('shop.freeze'), /máximo/);
  for (let day = 0; day < 4; day++) p.nextDay();
  assert.equal(p.focus(20).streak, 1);
  assert.equal(p.state.freezes, 2, 'três dias parados: nenhum é gasto à toa');
  const mine = { count: 5, lastDate: '2027-01-10', frozen: ['2027-01-08'] };
  assert.equal(G.duoStreak(mine, { count: 6, lastDate: '2027-01-10' }, '2027-01-09', '2026-01-01'), 5, 'o dia protegido não conta para a dupla nem a separa');
});

test('MonCards2, servidor: abrir o jogo grava o uso do Protetor uma vez só', async () => {
  const w = world(['ana']);
  await w.begin('ana');
  await w.focus('ana', 20);
  w.now += 2 * 86400000;
  for (let i = 0; i < 2; i++) {
    const { state } = await w.act('ana', 'load', { timeZone: 'America/Sao_Paulo' });
    assert.deepEqual([state.freezes, state.streak.count, state.inbox.filter(news => news.freeze).length], [0, 1, 1]);
  }
  assert.equal(w.store.db.states.ana.state.freezes, 0);
});

test('MonCards2: prêmios da sequência nos dias combinados, sem repetir moldura', () => {
  assert.deepEqual([3, 7, 14, 21, 30, 60, 100].map(days => Goals.streakPrize(days)), [
    { brilhos: 3, item: 'curativo' }, { brilhos: 20, gold: 50 }, { egg: true }, { brilhos: 10, chest: true },
    { brilhos: 30, egg: true, frame: 'prata' }, { brilhos: 40, egg: true, chest: true }, { brilhos: 100, frame: 'ouro' }]);
  assert.deepEqual([4, 101, 129, 131].map(Goals.streakPrize), [null, null, null, null]);
  assert.deepEqual([130, 160].map(Goals.streakPrize), Array(2).fill({ brilhos: 40, egg: true }));
  const p = player().start();
  for (const _ of [1, 2]) {
    p.state.streak = { count: 29, lastDate: p.yesterday };
    p.state.missions = {};
    const brilhos = p.state.brilhos;
    p.focus(20);
    assert.equal(p.state.brilhos, brilhos + 1 + 30);
    p.nextDay();
  }
  assert.deepEqual(p.state.frames, ['prata']);
  assert.equal(p.state.freeEggs, 2);
});

test('MonCards2: missões iguais no servidor e na tela, justas com o prazo e pagas uma vez', () => {
  const p = player().start();
  p.act('talk.seen', { id: 'boas-vindas' });
  const again = G.newDay({ ...structuredClone(p.state), missions: {} }, p.today, data);
  assert.deepEqual(again.missions, p.state.missions);
  for (const [period, days] of [['week', 7], ['month', 31]]) assert.ok(Goals.MISSIONS[period].every(item => item.days <= days));
  const seen = new Set();
  for (let account = 0; account < 300; account++) for (const today of ['2027-02-01', '2027-02-07', '2027-02-28']) {
    const state = Goals.refreshMissions({ ...structuredClone(p.state), createdAt: account * 977, missions: {} }, today, data, false);
    for (const period of Goals.PERIODS) {
      const { id } = state.missions[period];
      if (!id) { assert.notEqual(period, 'day'); continue; }
      seen.add(id);
      assert.ok(Goals.missionById(period, id).days <= Goals.daysLeft(period, today), `${id} em ${today}`);
      assert.notEqual(id, 'd-torcida', 'sem amigos, nada de torcida');
    }
  }
  assert.ok(seen.size >= 10, 'todas aparecem para alguém');
  const done = structuredClone(p.state);
  for (const stop of data.region.stops) done.stops[stop.id] = { wins: 9, seen: [], done: true, platinum: true, platinumSeen: true };
  for (let account = 0; account < 200; account++) {
    const { missions } = Goals.refreshMissions({ ...structuredClone(done), createdAt: account, missions: {} }, '2027-02-01', data, true);
    for (const period of Goals.PERIODS) assert.notEqual(Goals.missionById(period, missions[period].id).metric, 'wins', 'mapa vencido: nada de missão de luta');
  }
  p.state.missions = { day: { key: p.today, id: 'd-foco30', value: 0, done: false } };
  const { gold, brilhos } = p.state;
  p.focus(30);
  assert.ok(p.state.missions.day.done);
  assert.deepEqual([p.state.gold - gold, p.state.brilhos - brilhos], [15 + 10, 1 + 1]);
  p.focus(30);
  assert.equal(p.state.inbox.filter(news => news.mission === 'd-foco30').length, 1);
  assert.equal(p.state.stats.missions, 1);
});

test('MonCards2: 30 conquistas; quem ganhou não perde, e o aviso some depois de visto', () => {
  assert.equal(Goals.BADGES.length, 30);
  assert.equal(new Set(Goals.BADGES.map(item => item.id)).size, 30);
  const p = player().start();
  p.focus(60);
  assert.equal(p.state.badges.maratona, 1);
  p.state.stats.maxDay = 0;
  const ids = p.state.inbox.map(news => news.id);
  assert.ok(ids.includes('badge:maratona:1'));
  p.act('inbox.clear', { ids });
  assert.deepEqual([p.state.inbox.length, p.state.badges.maratona], [0, 1]);
});

test('MonCards2: contas de antes abrem com tudo, e quem usava uma capa fica com ela', () => {
  const p = player().start();
  const old = structuredClone(p.state);
  for (const key of ['brilhos', 'winRest', 'covers', 'freezes', 'frames', 'stats', 'badges', 'missions', 'inbox']) delete old[key];
  Object.assign(old, { profile: { monster: 'Magmor', variant: '1' }, totalMinutes: 700, streak: { count: 8, lastDate: p.today } });
  old.monsters.push({ instanceId: 'x', id: 'Sylvi', level: 3, xp: 0, variant: '2', equipment: [] });
  const next = G.upgradeState(old, data);
  assert.deepEqual([next.brilhos, next.freezes, next.frames], [0, 1, []]);
  assert.deepEqual(next.covers, { owned: [G.coverOf('Ignis', old.monsters[0].variant), 'Magmor:1'], open: ['Sylvi:2'] });
  assert.deepEqual([next.badges.foco, next.badges.chama], [1, 1]);
  assert.deepEqual(G.upgradeState(next, data), next, 'abrir de novo não muda nada');
  p.state = old;
  p.act('profile.set', { monster: 'Magmor', variant: '1' });
});

test('Santuário: preços ao alcance, e Brilhos só para aparência', () => {
  // Um dia com 30 minutos de foco: 15 de ouro, mais a missão do dia.
  const day = G.focusCoins(30, 0) + require('../MonCards2/rules/numbers.js').missions.day.gold;
  const first = Haven.BUILDINGS.map(item => item.price[0]);
  assert.ok(Math.min(...first) <= 2 * day, 'a primeira construção sai em 2 dias, mesmo sem lutar');
  for (const { id, price } of Haven.BUILDINGS) { assert.ok(price[0] < price[1] && price[1] < price[2], id); assert.ok(price[2] <= 12 * day, `${id}: nenhum passo leva mais de 12 dias`); }
  assert.ok(Haven.DECOR.some(item => item.gold <= 5) && Haven.DECOR.every(item => Boolean(item.gold) !== Boolean(item.brilhos)));
  assert.ok(Haven.DECOR.filter(item => item.gold).every(item => item.gold <= day), 'todo enfeite de ouro cabe num dia');
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'js/santuario.js'), 'utf8') + fs.readFileSync(path.join(root, 'rules/sanctuary.js'), 'utf8'), /em breve/i);
});

test('Santuário: comprar, colocar, aprimorar e trocar de aparência', () => {
  const p = player().start();
  const { sanctuary } = p.state;
  assert.deepEqual([sanctuary.lands, sanctuary.items.map(item => item.kind)], [[], ['carvalho', 'casa']], 'começa com o mato, o lago, uma árvore e a Casa');
  p.state.gold = 49;
  assert.throws(() => p.act('sanctuary.buy', { kind: 'poco' }), /Faltam 1 de ouro/);
  p.state.gold = 130;
  const { id } = p.act('sanctuary.buy', { kind: 'poco' });
  assert.equal(p.state.gold, 80);
  const item = () => p.state.sanctuary.items.find(entry => entry.id === id);
  assert.equal(item().placed, false, 'fica guardado até a pessoa escolher o lugar');
  assert.throws(() => p.act('sanctuary.buy', { kind: 'poco' }), /já tem/);
  assert.throws(() => p.act('sanctuary.buy', { kind: 'constructor' }), /não está à venda/);
  for (const [x, z, why] of [[40, 0, 'mato'], [7.4, -5.6, 'agua'], [-4.6, -9.4, 'portal'], [-9, 2.5, 'arvore']]) {
    assert.equal(Haven.blockedBy(p.state.sanctuary, 'poco', x, z, id), why);
    assert.throws(() => p.act('sanctuary.place', { id, x, z, turn: 0 }), /não cabe/);
  }
  for (const bad of [{ x: NaN, z: 0, turn: 0 }, { x: '3', z: 0, turn: 0 }, { x: 0, z: 0, turn: 8 }]) assert.throws(() => p.act('sanctuary.place', { id, ...bad }), /outro lugar/);
  p.act('sanctuary.place', { id, x: -1, z: 5, turn: 2 });
  assert.deepEqual([item().x, item().z, item().turn, item().placed], [-1, 5, 2, true]);
  assert.throws(() => p.act('sanctuary.look', { id, level: 2, style: '1' }), /ainda não tem/);
  p.act('sanctuary.upgrade', { id });
  assert.deepEqual([p.state.gold, item().level, item().look], [0, 2, { level: 2, style: '1' }]);
  p.state.brilhos = 15;
  p.act('sanctuary.style', { id, style: '3' });
  assert.deepEqual([p.state.brilhos, item().look], [0, { level: 2, style: '3' }]);
  p.act('sanctuary.look', { id, level: 1, style: '1' });
  assert.deepEqual([item().look, item().level, item().styles], [{ level: 1, style: '1' }, 2, ['1', '3']], 'voltar à aparência antiga não perde nada');
  p.state.gold = 1000;
  p.act('sanctuary.upgrade', { id });
  assert.throws(() => p.act('sanctuary.upgrade', { id }), /nível máximo/);
  p.act('sanctuary.store', { id });
  assert.equal(item().placed, false);
  p.state.gold = 1000;
  for (const [index, land] of ['campo', 'bosque', 'cachoeira', 'jardim'].entries()) { const before = p.state.gold; p.act('sanctuary.land', { id: land }); assert.equal(before - p.state.gold, 80 + 40 * index); }
  assert.throws(() => p.act('sanctuary.land', { id: 'campo' }), /já é seu/);
});

test('Santuário: a grade encaixa as cercas e as árvores ficam longe das construções', () => {
  const grove = { lands: [], items: [] };
  const put = (kind, x, z, turn = 0) => {
    const spot = Haven.snap(grove, kind, x, z, turn);
    assert.equal(Haven.blockedBy(grove, kind, spot.x, spot.z, null, turn), null, `${kind} em ${spot.x}, ${spot.z}`);
    grove.items.push({ id: grove.items.length + 1, kind, ...spot, turn, placed: true });
    return grove.items.at(-1);
  };
  const touch = (a, b) => Haven.fenceEnds(a).some(([x, z]) => Haven.fenceEnds(b).some(([X, Z]) => Math.hypot(x - X, z - Z) < .01));
  const first = put('cerca', 0.3, 5.2);
  assert.deepEqual([first.x, first.z], [0, 5]);
  const second = put('cerca', 2.4, 4.7);
  const corner = put('cerca', 3.3, 6.4, 2);
  const slope = put('cerca', -1.7, 5.8, 1);
  assert.ok(touch(first, second) && touch(second, corner) && touch(first, slope), 'reta, canto e diagonal se encontram nas pontas');
  assert.equal(Haven.blockedBy(grove, 'cerca', 1, 5), 'objeto', 'uma cerca não fica em cima da outra');
  // Cercas antigas, fora da grade, também puxam a nova.
  grove.items = [{ id: 1, kind: 'cerca', x: -.4, z: 5.3, turn: 0, placed: true }];
  assert.ok(touch(grove.items[0], put('cerca', 1.9, 5)));
  grove.items = [{ id: 1, kind: 'casa', x: 0, z: 3, turn: 0, placed: true }];
  assert.equal(Haven.blockedBy(grove, 'carvalho', -5, 3), 'arvore');
  assert.equal(Haven.blockedBy(grove, 'carvalho', -6, 3), null);
  grove.items[0].z = 0;
  assert.equal(Haven.blockedBy(grove, 'carvalho', 0, 8), 'arvore', 'na frente, a copa cobriria a construção');
  assert.equal(Haven.blockedBy(grove, 'carvalho', 0, 9), null);
  // Mesmo só com a Clareira, as 7 construções cabem juntas.
  grove.items = [];
  for (const { id } of [...Haven.BUILDINGS].reverse()) { const spot = Haven.freeSpot(grove, id, 0, 1); assert.ok(spot, id); put(id, spot.x, spot.z); }
});

// O chão do Santuário em 3D, sem o desenho: só as regras de por onde se anda.
function groundOf(sanctuary) {
  const vm = require('node:vm');
  const box = vm.createContext({ MC2Sanctuary: Haven, console });
  vm.runInContext(`const S = MC2Sanctuary, san = ${JSON.stringify(sanctuary)}, troncos = [[-6.8, -9.6, 1.15], [-2.4, -9.6, 1.15], [-4.6, -10, 1.15]];
    const dentro = (x, z) => S.depth(san.lands, x, z), aguaE = (w, x, z) => Math.hypot((x - w.x) / w.a, (z - w.z) / w.b) + Math.sin(x * 1.1 + z * .9) * .05;
    ${fs.readFileSync(path.join(root, 'mundo/src/s3caminho.js'), 'utf8')}
    obst = [...troncos]; for (const i of san.items) if (i.placed) obst.push(...pisoDe(i)); refazerMalha();
    globalThis.api = { ilhasDe, soltar, espacoEm, caminhoAte, caminhar, rumoDaRota, empurrar, celulaPerto, malha };`, box);
  return box.api;
}

test('Santuário: ninguém fica preso, e todo caminho chega ao fim', () => {
  let seed = 77;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const kinds = [...Haven.BUILDINGS.map(item => item.id), ...Haven.DECOR.map(item => item.id), 'cerca', 'cerca', 'carvalho'];
  let walks = 0;
  for (let round = 0; round < 7; round++) {
    const lands = ['campo', 'bosque', 'cachoeira', 'jardim'].slice(0, round % 5);
    const sanctuary = { lands, items: [] };
    const area = [{ x: 0, z: 0, r: 15 }, ...Haven.LANDS.filter(land => lands.includes(land.id))];
    for (let i = 0; i < 30 + lands.length * 25; i++) {
      const kind = i < 7 ? kinds[6 - i] : kinds[7 + Math.floor(random() * (kinds.length - 7))];
      const land = area[Math.floor(random() * area.length)];
      const turn = Math.floor(random() * 8);
      const spot = Haven.freeSpot(sanctuary, kind, land.x + (random() * 2 - 1) * land.r, land.z + (random() * 2 - 1) * land.r, null, turn);
      if (spot) sanctuary.items.push({ id: i + 1, kind, ...spot, turn, placed: true, ...(i < 7 ? { look: { level: 1 + (round + i) % 3, style: '1' } } : {}) });
    }
    const ground = groundOf(sanctuary);
    for (const [size, swims] of [[.5, false], [.4, false], [.75, false], [1.1, false], [.8, true], [1.1, true]]) for (let i = 0; i < 5; i++) {
      // Começa em qualquer lugar, até dentro de uma construção.
      const land = area[Math.floor(random() * area.length)];
      const body = { x: land.x + (random() * 2 - 1) * land.r * .8, z: land.z + (random() * 2 - 1) * land.r * .8 };
      ground.soltar(body, size, swims);
      assert.ok(ground.espacoEm(body.x, body.z, swims) >= size - .06, 'depois de solto, cabe onde está');
      const goal = { x: land.x + (random() * 2 - 1) * land.r, z: land.z + (random() * 2 - 1) * land.r };
      const route = ground.caminhoAte(body, goal.x, goal.z, .1, size, swims);
      assert.ok(route, `corpo ${size} preso em ${body.x.toFixed(1)}, ${body.z.toFixed(1)}`);
      const end = route.pontos.at(-1);
      if (!end) continue;
      body.rota = route.pontos;
      let steps = 0;
      for (let way; (way = ground.rumoDaRota(body, size, swims)) && steps < 4000; steps++) {
        ground.caminhar(body, way.dx, way.dz, Math.min(way.perna, .11), size, swims);
        assert.ok(ground.espacoEm(body.x, body.z, swims) >= size - .34, 'nunca entra onde não cabe');
      }
      assert.ok(Math.hypot(end[0] - body.x, end[1] - body.z) < .15, `corpo ${size} parou no meio do caminho, Santuário ${round}: ${[body.x, body.z, ...end].map(v => v.toFixed(2))}`);
      walks++;
    }
  }
  assert.ok(walks > 150);
  // Com os 5 terrenos vazios, o herói chega a todos, ao portal e às margens; e quem é de Água entra no lago.
  const open = groundOf({ lands: ['campo', 'bosque', 'cachoeira', 'jardim'], items: [] });
  for (const { x, z } of [...Haven.LANDS, { x: Haven.PORTAL.x + .4, z: Haven.PORTAL.z + 3.3 }]) assert.ok(open.caminhoAte({ x: 0, z: 4 }, x, z, .1, .5, false).resto < .7);
  const [lake] = Haven.WATERS;
  assert.equal(open.caminhoAte({ x: 0, z: 4 }, lake.x, lake.z, .1, 1.1, true).resto, 0);
  assert.ok(open.caminhoAte({ x: 0, z: 4 }, lake.x, lake.z, .1, 1.1, false).resto > 3, 'os outros param na margem');
});

test('Santuário: todos têm uma Casa vazia, e a compra já sai no lugar escolhido', () => {
  const Rooms = require('../MonCards2/rules/rooms.js');
  const p = player().start();
  const home = p.state.sanctuary.items.find(item => item.kind === 'casa');
  assert.deepEqual([home.placed, home.level, home.styles, Haven.blockedBy(p.state.sanctuary, 'casa', home.x, home.z, home.id)], [true, 1, ['1'], null]);
  assert.deepEqual(Rooms.inRoom(p.state.sanctuary, 'casa'), [], 'começa sem nada dentro');
  // Conta antiga sem Casa recebe uma, só uma vez; quem já tinha fica com a sua.
  const old = JSON.parse(JSON.stringify(p.state));
  old.sanctuary = { lands: [], next: 9, items: [{ id: 3, kind: 'poco', x: 6, z: 3, turn: 0, placed: true, level: 1, styles: ['1'], look: { level: 1, style: '1' } }], walk: null, mood: {} };
  const once = G.upgradeState(old, data);
  assert.equal(once.sanctuary.items.filter(item => item.kind === 'casa' && item.placed).length, 1);
  assert.deepEqual(G.upgradeState(once, data).sanctuary, once.sanctuary);
  // Comprar no lugar: só cobra se couber.
  p.state.gold = 20;
  assert.throws(() => p.act('sanctuary.buy', { kind: 'cerca', x: home.x, z: home.z, turn: 0 }), /não cabe/);
  assert.throws(() => p.act('sanctuary.buy', { kind: 'cerca', x: 0, z: 0, turn: 9 }), /outro lugar/);
  assert.equal(p.state.gold, 20);
  for (const x of [-4, -2]) p.act('sanctuary.buy', { kind: 'cerca', x, z: 0, turn: 0 });
  assert.deepEqual([p.state.gold, p.state.sanctuary.items.filter(item => item.kind === 'cerca' && item.placed).length], [10, 2]);
});

test('Interiores: móveis, porta e estradas', () => {
  const Rooms = require('../MonCards2/rules/rooms.js');
  const p = player().start();
  p.state.gold = 200;
  const put = { room: 'casa', kind: 'm-cadeira', x: 2, z: 0, turn: 0 };
  assert.throws(() => p.act('room.buy', { ...put, room: 'moinho' }), /não está aberto/);
  assert.throws(() => p.act('room.buy', { ...put, x: 0, z: 4.5 }), /não cabe/, 'a entrada fica livre');
  assert.throws(() => p.act('room.buy', { ...put, turn: 1 }), /outro lugar/);
  assert.throws(() => p.act('room.buy', { kind: 'constructor' }), /não está à venda/);
  assert.equal(p.state.gold, 200);
  const { id } = p.act('room.buy', put);
  assert.equal(p.state.gold, 190);
  assert.throws(() => p.act('room.buy', put), /não cabe/);
  p.act('room.place', { ...put, id, x: -2, turn: 2 });
  p.act('room.store', { id });
  assert.equal(p.state.sanctuary.furniture.find(item => item.id === id).room, null);
  // Todo móvel cabe em todo cômodo vazio, tem retrato e um preço só.
  for (const { id: room } of Rooms.ROOMS) for (const { id: kind } of Rooms.FURNITURE) assert.ok(Rooms.freeSpot({ furniture: [] }, room, kind), `${kind} em ${room}`);
  for (const item of Rooms.FURNITURE) { assert.ok(fs.existsSync(path.join(root, 'art/santuario', `${item.id}.webp`)), item.id); assert.notEqual(Boolean(item.gold), Boolean(item.brilhos)); }
  // A porta: fecha, abre e aceita só o que existe.
  p.act('room.door', { room: 'casa', shut: true });
  p.act('room.door', { room: 'casa', shut: true });
  assert.deepEqual(p.state.sanctuary.shut, ['casa']);
  p.act('room.door', { room: 'casa', shut: false });
  assert.deepEqual(p.state.sanctuary.shut, []);
  for (const bad of [{ room: 'moinho', shut: true }, { room: 'casa', shut: 1 }, { room: null, shut: true }]) assert.throws(() => p.act('room.door', bad), /não está aberto/);
  // Estradas: de graça; o que não cabe é ignorado, e o que é inválido é recusado.
  p.act('sanctuary.roads', { cells: [[0, 5, 'terra'], [1, 5, 'pedra'], [7, -6, 'terra'], [50, 50, 'terra']] });
  assert.deepEqual(p.state.sanctuary.roads, { '0,5': 'terra', '1,5': 'pedra' });
  p.act('sanctuary.roads', { cells: [[0, 5, null], [1, 5, 'tabua']] });
  assert.deepEqual(p.state.sanctuary.roads, { '1,5': 'tabua' });
  for (const cells of [[], 'x', [[.5, 1, 'terra']], [[0, 1, 'constructor']], [['__proto__', 1, 'terra']]]) assert.throws(() => p.act('sanctuary.roads', { cells }), /outro lugar/);
  assert.equal(p.state.gold, 190);
});

test('Santuário: humor, quem mora lá e contas antigas', () => {
  const p = player().start();
  const [monster] = p.state.monsters;
  const mood = () => Haven.moodOf(p.state.sanctuary, monster.instanceId, p.ctx().today);
  assert.equal(mood(), 60);
  for (let i = 0; i < 5; i++) p.act('sanctuary.pet', { id: monster.instanceId });
  assert.equal(mood(), 84, 'só os 3 primeiros carinhos do dia contam');
  assert.equal(Haven.moodOf(p.state.sanctuary, monster.instanceId, '2099-01-01'), Haven.MOOD.floor);
  assert.throws(() => p.act('sanctuary.pet', { id: 'de-outra-pessoa' }), /não encontrado/);
  // O tamanho do Santuário decide quantos cabem: 4 no começo, mais 1 por terreno. A equipe entra primeiro; a escolha antiga (`walk`) não vale mais.
  const many = JSON.parse(JSON.stringify(p.state));
  many.monsters = Array.from({ length: 10 }, (_, index) => ({ ...many.monsters[0], instanceId: `m${index}` }));
  for (const lands of [[], ['campo'], ['campo', 'bosque', 'cachoeira', 'jardim']]) assert.equal(Haven.walkers({ ...many, sanctuary: { ...many.sanctuary, lands } }).length, 4 + lands.length);
  many.team = ['m9'];
  assert.equal(Haven.walkers(many)[0].instanceId, 'm9');
  many.sanctuary.walk = [];
  assert.equal('walk' in G.upgradeState(many, data).sanctuary, false);
  const old = JSON.parse(JSON.stringify(p.state));
  delete old.sanctuary;
  assert.deepEqual(G.upgradeState(old, data).sanctuary, Haven.create());
  // Lugar livre: sempre acha um que as próprias regras aceitam.
  for (const { id } of [...Haven.BUILDINGS, ...Haven.DECOR]) { const spot = Haven.freeSpot(Haven.create(), id); assert.equal(Haven.blockedBy(Haven.create(), id, spot.x, spot.z), null); }
  // Todo retrato usado nas telas existe.
  const art = name => assert.ok(fs.existsSync(path.join(root, 'art/santuario', `${name}.webp`)), name);
  for (const { id } of Haven.BUILDINGS) for (const level of [1, 2, 3]) for (const { id: style } of Haven.STYLES) art(`${id}-${level}-${style}`);
  for (const { id } of Haven.DECOR) art(id);
  for (const { id } of Haven.LANDS.slice(1)) art(`terra-${id}`);
});

test('Santuário: o chão dos terrenos é plano, para nunca passar por cima do piso das construções', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const base = read('mundo/src/1base.js'), terra = read('mundo/src/s1terra.js');
  const line = name => base.match(new RegExp(`^const ${name} = .*$`, 'm'))[0];
  const body = (text, name) => text.match(new RegExp(`^function ${name}\\([\\s\\S]*?^\\}`, 'm'))[0];
  const before = base.slice(0, base.indexOf('const fbm')).split('\n').filter(item => /^const (clamp|hash|noise)\b/.test(item) && !/^const (smooth|mix)/.test(item)).join('\n');
  const H = new Function('S', `let PLANO = false; ${before}\n${line('smooth')}\n${line('mix')}\n${/^function noise/m.test(base) ? body(base, 'noise') : ''}\n${line('fbm')}
    ${terra.match(/^const longeDe = .*$/m)[0]}\n${terra.match(/^const NIVEL = .*$/m)[0]}\n${body(terra, 'H')}\nreturn H;`)(Haven);
  const open = { lands: Haven.LANDS.map(land => land.id), items: [] };
  for (const { id, r } of Haven.BUILDINGS) for (let x = -38; x <= 38; x++) for (let z = -39; z <= 39; z++) {
    if (Haven.blockedBy(open, id, x, z)) continue;
    for (let k = 0; k < 12; k++) { const high = H(x + Math.cos(k * .5236) * r, z + Math.sin(k * .5236) * r); assert.ok(high < .01, `${id} em ${x}, ${z}: o chão sobe ${high}`); }
  }
});

test('Luta dinâmica: só o desenho muda, e toda espécie tem um jeito de se mover', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  assert.match(read('mundo/index.html'), /src\/9luta\.js[\s\S]*src\/9dinamica\.js[\s\S]*src\/9tela\.js/);
  const roles = read('mundo/src/9dinamica.js').match(/const DIN_PAPEL = \{([^}]+)\}/)[1];
  for (const { id, role } of JSON.parse(read('data/monsters.json')).monsters) assert.ok(new RegExp(`(^|[ ,'])${id}'?: '${role}'`).test(roles), `${id}: ${role}`);
  // Quem pede movimento reduzido vê a luta parada, sem a pausa a mais.
  assert.match(read('js/luta.js'), /moving = \(\) => Luta3d\.on && !Anim\.reduced\(\)/);
});

test('Luta em 3D: nada invade a arena, e o Santuário só tem a versão em 3D', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const fight = read('mundo/src/9luta.js');
  // A cada quadro, e não só na abertura: o que termina de carregar depois também precisa sumir.
  assert.match(fight, /l\.passo\(dt\); if \(!luta\) return; soQuemLuta\(l\);/);
  assert.match(fight, /this\.fechada = true; this\.plantar\(\);/, 'as árvores voltam no fim');
  const grove = read('js/santuario.js') + read('mundo/src/s4tela.js');
  assert.doesNotMatch(grove, /flatHtml|flat-haven|shadowMap\.enabled = false/);
  // Todas as páginas em 3D usam arquivos que existem e o mesmo número de versão do jogo.
  const version = read('index.html').match(/app\.js\?v=(\d+)/)[1];
  for (const page of ['index', 'santuario', 'escolha', 'treino']) {
    const html = read(`mundo/${page}.html`);
    for (const [, file, v] of html.matchAll(/src="([^"?]+\.js)(?:\?v=(\d+))?"/g)) {
      assert.ok(fs.existsSync(path.join(root, 'mundo', file)), `${page}: ${file}`);
      if (v) assert.equal(v, version, `${page}: ${file}`);
    }
  }
});

test('MonCards2: o presente de agradecimento sai uma vez, só para quem já jogava', () => {
  const p = player().start();
  p.state.createdAt = N.thanks.before - 1;
  p.state.demoDone = true;
  const old = structuredClone(p.state);
  delete old.gifts;
  p.state = G.upgradeState(old, data);
  assert.ok(G.hasThanks(p.state));
  const gold = p.state.gold;
  p.act('gift.thanks');
  assert.equal(p.state.gold, gold + 50);
  assert.throws(() => p.act('gift.thanks'), /já foi recebido/);
  p.act('account.reset', { confirm: 'RECOMECAR' });
  p.state.demoDone = true;
  assert.equal(G.hasThanks(p.state), false, 'recomeçar não dá outro');
  assert.equal(G.hasThanks({ ...p.state, gifts: [], createdAt: N.thanks.before }), false, 'conta nova');
});

test('Ano Novo: o presente sai uma vez por conta, só em janeiro', () => {
  const p = player().start();
  p.state.demoDone = true;
  const { from, until, gold, brilhos } = N.newYear;
  assert.deepEqual([from, gold, brilhos], ['2027-01-01', 100, 10]);
  assert.deepEqual(['2026-12-31', from, until, '2027-02-01'].map(day => G.hasNewYear(p.state, day)), [false, true, true, false]);
  assert.equal(G.hasNewYear({ ...p.state, gifts: [N.newYear.id] }, from), false);
  const act = today => G.applyAction(p.state, 'gift.newyear', {}, { ...p.ctx(), today });
  assert.throws(() => act('2026-12-31'), /não está disponível/);
  const { state } = act(from);
  assert.deepEqual([state.gold - p.state.gold, state.brilhos - p.state.brilhos], [100, 10]);
  p.state = state;
  assert.throws(() => act(from), /já foi recebido/);
});

test('Ovo especial: no 5º dia de sequência, uma vez por conta, sem dizer quem vem nele', () => {
  assert.equal(Goals.streakPrize(4, true), null);
  assert.deepEqual(Goals.streakPrize(5, true), { special: true });
  assert.equal(Goals.streakPrize(5), null, 'quem já ganhou não ganha outro');
  assert.equal(Goals.streakPrize(7, true).brilhos, 20, 'quem já passou do 5º dia recebe no próximo, junto do prêmio do dia');
  assert.deepEqual(Goals.nextPrizes(0, 3, true).map(item => [item.days, Boolean(item.prize.special)]), [[3, false], [5, true], [7, false]]);
  const p = player().start();
  assert.throws(() => p.act('egg.special'), /não tem um ovo especial/);
  p.state.specialEgg = 'fechado';
  assert.equal(p.act('egg.special').monster.id, 'Costantheon');
  assert.throws(() => p.act('egg.special'), /não tem um ovo especial/);
  const old = structuredClone(p.state);
  delete old.specialEgg;
  assert.equal(G.upgradeState(old, data).specialEgg, null);
});

test('Missões com data marcada: iguais para todos, e quem não pode cumprir recebe outra', () => {
  const p = player().start();
  for (const period of Goals.PERIODS) for (const [key, id] of Object.entries(Goals.CALENDAR[period])) {
    assert.ok(Goals.missionById(period, id), id);
    assert.equal(Goals.periodKey(period, key), key, 'a semana começa na segunda-feira');
    const drawn = friends => Goals.refreshMissions({ ...structuredClone(p.state), demoDone: true, stats: { friends }, missions: {} }, key, data, false).missions[period].id;
    assert.equal(drawn(1), id);
    if (id === 'd-torcida') assert.notEqual(drawn(0), id);
  }
});

test('Temas: a escolha fica na conta, e as cores acompanham o visual claro', () => {
  const p = player().start();
  assert.throws(() => p.act('settings.theme', { theme: 'rosa' }), /não encontrado/);
  for (const theme of N.themes) { p.act('settings.theme', { theme }); assert.equal(p.state.settings.theme, theme); }
  const root = path.join(__dirname, '..');
  require('node:child_process').execFileSync(process.execPath, ['scripts/temas.mjs', '--conferir'], { cwd: root });
  for (const file of ['css/temas.css', 'css/temas-extra.css']) for (const [, art] of fs.readFileSync(path.join(root, 'MonCards2', file), 'utf8').matchAll(/url\("\.\.\/(art\/[^"?]+)/g)) assert.ok(fs.existsSync(path.join(root, 'MonCards2', art)), art);
});

test('Cada escultura tem o próprio golpe, a própria marca e o próprio poder, e as páginas em 3D não repetem nomes', () => {
  const world = path.join(__dirname, '../MonCards2/mundo'), read = name => fs.readFileSync(path.join(world, name), 'utf8');
  const blows = read('src/8golpes.js'), table = name => blows.slice(blows.indexOf(`const ${name} = {`), blows.indexOf('\n};', blows.indexOf(`const ${name} = {`)));
  const sculptures = [...read('src/8bichos.js').match(/EM_3D = (\{[^}]+\})/)[1].matchAll(/: '(\w+)'/g)].map(([, name]) => name);
  assert.ok(sculptures.length >= 15);
  for (const name of ['GOLPE3D', 'PODER3D', 'MARCA3D']) for (const sculpture of sculptures) assert.match(table(name), new RegExp(`^  ${sculpture}\\(`, 'm'), `${name}: ${sculpture}`);
  // Um const repetido em dois arquivos da mesma página impede a página de abrir; função repetida só é aceita entre as antigas.
  for (const page of fs.readdirSync(world).filter(name => name.endsWith('.html'))) {
    const names = new Map();
    for (const [, source] of read(page).matchAll(/<script[^>]*src="(src\/[^"?]+)/g)) for (const [, kind, name] of read(source).matchAll(/^(const|let|class|function) ([\w$]+)/gm)) {
      const before = names.get(name);
      const both = before && (kind !== 'function' || before[0] !== 'function' || [source, before[1]].includes('src/8golpes.js'));
      assert.ok(!both, `${page}: ${name} está em ${before?.[1]} e em ${source}`);
      names.set(name, [kind, source]);
    }
  }
});
