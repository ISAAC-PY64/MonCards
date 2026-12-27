// Mapa e ritmo do MonCards2, medidos com as regras de verdade (MonCards2/rules/).
//   npm run mc2:balance               simula o mapa gravado, para vários ritmos de foco
//   npm run mc2:balance -- equilibrar escolhe os adversários de novo e grava data/region-1.json (muda a dificuldade e a
//                                     vida dos chefes: só com o sim do dono)
//   npm run mc2:balance -- pessoas    perfis diferentes jogando o mundo inteiro, luta por luta
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const N = require('../MonCards2/rules/numbers.js');
const engine = require('../MonCards2/rules/engine.js');
const game = require('../MonCards2/rules/game.js');
const file = name => new URL(`../MonCards2/data/${name}.json`, import.meta.url);
const read = name => JSON.parse(readFileSync(file(name), 'utf8'));
export const loadData = () => ({
  monsters: read('monsters').monsters, abilities: read('abilities').abilities, cards: read('cards').cards,
  elements: read('elements'), rules: read('combat_rules'), battleEffects: read('battle_effects'), region: read('region-1'), npcs: read('npcs').npcs
});

function random(seed) {
  let value = seed >>> 0;
  return n => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return Math.floor(value / 4294967296 * n); };
}
const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;
const permutations = list => (list.length < 2 ? [list] : list.flatMap((item, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest])));
const strongest = state => Math.max(...state.monsters.map(monster => monster.level));

const life = game.lifeOf;
const restGain = (minutes, count) => minutes * N.rest.lifePerMinute / count;

// Um jogador que foca só o necessário, equipa as cartas que ganha e troca a ordem da equipe quando perde.
// `fit`: vida mínima que ele quer em cada monstro da equipe antes de lutar. As moedas são para ovos, como faria uma pessoa:
// a cura vem dos itens que ganha, de trocar o machucado por um da reserva de nível parecido e do descanso no foco.
// `thrifty`: o contrário, gasta primeiro em cura e só compra ovo com dinheiro sobrando.
export class Player {
  constructor(data, starter, minutesPerDay, seed) {
    this.next = random(seed);
    this.data = data;
    this.perDay = minutesPerDay;
    this.day = 1;
    this.id = 0;
    this.losses = 0;
    this.focused = 0;
    this.fit = .8;
    this.thrifty = false;
    this.bought = 0;
    this.extras = 'xp';
    this.extrasUsed = 0;
    this.eggs = 0;
    this.cared = 0;

    this.state = game.createState(this.ctx());
    this.act('starter.choose', { id: starter });
    this.act('demo.start');
    this.clock = N.demo.seconds * 1000;
    this.act('demo.finish');
  }
  date(offset = 0) { return new Date(Date.UTC(2027, 0, this.day + offset)).toISOString().slice(0, 10); }
  ctx() { return { now: Date.UTC(2027, 0, this.day, 8) + (this.clock || 0), today: this.date(), yesterday: this.date(-1), randomInt: this.next, uuid: () => `m${++this.id}`, data: this.data }; }
  act(action, payload) {
    const { state, result } = game.applyAction(this.state, action, payload, this.ctx());
    this.state = state;
    return result;
  }
  // `heal`: foco só para curar, com o tempo que falta para a equipe ficar pronta.
  focus(heal = false) {
    let used = game.minutesToday(this.state, this.date());
    if (used >= this.perDay) { this.day++; this.clock = 0; used = 0; game.newDay(this.state, this.date()); }
    const minutes = Math.max(10, Math.min(heal ? this.healMinutes() : 30, this.perDay - used));
    // Quem descansa: os machucados, do pior para o melhor, só quantos bastam para não desperdiçar cura (os outros ganham XP).
    const rest = this.state.monsters.filter(monster => !this.training && life(monster) < this.fit)
      .sort((a, b) => this.state.team.includes(b.instanceId) - this.state.team.includes(a.instanceId) || life(a) - life(b)).slice(0, N.rest.max).map(monster => monster.instanceId);
    const missing = id => 1 - life(this.state.monsters.find(monster => monster.instanceId === id));
    let count = 0;
    while (count < rest.length && rest.slice(0, count).reduce((sum, id) => sum + Math.min(missing(id), restGain(minutes, count)), 0) < Math.min(.9 * restGain(minutes, 1), rest.reduce((sum, id) => sum + missing(id), 0) - .01)) count++;
    rest.length = count;
    this.act('focus.start', { minutes, rest });
    this.clock = (this.clock || 0) + minutes * 60000;
    this.act('focus.finish');
    this.focused += minutes;
  }
  healMinutes() {
    const missing = game.activeMonsters(this.state).filter(monster => life(monster) < this.fit).reduce((sum, monster) => sum + 1 - life(monster), 0);
    return Math.min(60, Math.ceil(missing / N.rest.lifePerMinute / 5) * 5);
  }
  need(energy) { while (game.energyOf(this.state) < energy) this.focus(); }
  care() {
    for (const monster of game.activeMonsters(this.state)) {
      if (life(monster) >= this.fit) continue;
      const item = life(monster) ? 'curativo' : 'reviver';
      const { price } = game.itemById(item);
      if (this.thrifty && !this.state.items[item] && game.unlocked(this.state, 'shop') && this.state.gold >= price) this.act('shop.buy', { item });
      if (this.state.items[item]) { this.act('item.use', { item, instanceId: monster.instanceId }); this.cared++; return true; }
    }
    return false;
  }
  // Troca os machucados por quem está inteiro na reserva, se o nível for parecido (até 1 abaixo).
  rotate() {
    const { state } = this;
    const team = [...state.team];
    const get = id => state.monsters.find(monster => monster.instanceId === id);
    team.forEach((id, index) => {
      const hurt = get(id);
      if (life(hurt) >= this.fit) return;
      const others = team.filter(other => other !== id).map(get);
      const best = state.monsters.filter(monster => !team.includes(monster.instanceId) && life(monster) >= this.fit && monster.level >= hurt.level - 1 && others.filter(other => other.id === monster.id).length < N.sameSpecies).sort((a, b) => b.level - a.level)[0];
      if (best) team[index] = best.instanceId;
    });
    if (team.some((id, index) => id !== state.team[index])) this.act('team.set', { ids: team });
  }
  // Deixa a equipe pronta para lutar.
  ready() {
    this.useExtras();
    if (!this.thrifty) { this.buyEggs(); this.useExtras(); this.rotate(); }
    while (game.activeMonsters(this.state).some(monster => life(monster) < this.fit)) {
      // Já focou o que queria hoje: para e volta amanhã, com todos de vida cheia.
      if (game.minutesToday(this.state, this.date()) >= this.perDay) { this.day++; this.clock = 0; game.newDay(this.state, this.date()); }
      else if (!this.care()) this.focus(true);
    }
    // Com dinheiro sobrando para a cura, compra um ovo.
    if (this.thrifty) this.buyEggs(75);
  }
  // Repetidos fora da equipe: viram XP para o mais forte da mesma espécie (`xp`) ou são vendidos (`gold`).
  useExtras() {
    for (const { id, instanceId } of [...this.state.monsters].sort((a, b) => a.level - b.level)) {
      if (this.extras === 'none' || this.state.team.includes(instanceId)) continue;
      const target = this.state.monsters.filter(monster => monster.id === id && monster.instanceId !== instanceId).sort((a, b) => b.level - a.level)[0];
      if (!target) continue;
      if (this.extras === 'gold') this.act('monster.sellRepeated', { instanceIds: [instanceId] }); else this.act('monster.feed', { targetId: target.instanceId, sourceId: instanceId });
      this.extrasUsed++;
    }
  }
  buyEggs(keep = 0) {
    while (game.unlocked(this.state, 'shop') && (this.state.freeEggs || this.state.gold >= N.shopEgg.price + keep)) {
      if (!this.state.freeEggs) this.bought++;
      this.act('shop.egg');
      this.eggs++;
    }
  }
  // Depois de perder de novo, foca mais uma vez com a equipe já curada, só para ganhar XP.
  train() { this.ready(); this.training = true; this.focus(); this.training = false; }
  equip() {
    if (!game.unlocked(this.state, 'effectCards')) return;
    for (const monster of game.activeMonsters(this.state)) {
      while (monster.equipment.length < game.cardSlots(monster.level) && Object.keys(this.state.cards).length) {
        this.act('card.equip', { instanceId: monster.instanceId, cardId: Object.keys(this.state.cards)[0] });
        monster.equipment = this.state.monsters.find(item => item.instanceId === monster.instanceId).equipment;
      }
    }
  }
  play(stop) {
    if (stop.kind === 'training') return this.act('stop.training', { stop: stop.id });
    if (stop.kind === 'story') return this.act('stop.story', { stop: stop.id });
    if (stop.kind === 'chest' || stop.kind === 'egg') { this.need(stop.cost); return this.act(`stop.${stop.kind}`, { stop: stop.id }); }
    let tries = 0;
    while (!game.progressOf(this.state, stop.id).done) {
      this.need(stop.cost);
      this.ready();
      this.equip();
      if (!this.act('stop.fight', { stop: stop.id }).won) {
        this.losses++;
        if (tries) this.train();
        const orders = permutations(this.state.team);
        this.act('team.set', { ids: orders[++tries % orders.length] });
        if (tries > 200) throw new Error(`A parada ${stop.id} parece impossível.`);
      }
    }
  }
  foesWin(foes) {
    const mine = game.activeMonsters(this.state).map(monster => ({ monsterId: monster.id, instanceId: monster.instanceId, level: monster.level, cardIds: monster.equipment }));
    return engine.simulateBattle({ mode: 'normal', teams: [mine, foes.map(foe => ({ cardIds: [], ...foe }))] }, this.data, this.next(2 ** 31)).winner === 0 ? 1 : 0;
  }
}

export const routes = {
  tudo: () => true,
  longo: stop => stop.route !== 'atalho',
  curto: stop => stop.route !== 'longo' && stop.route !== 'lateral'
};

export function campaign(data, starter, minutesPerDay, route, seed) {
  const player = new Player(data, starter, minutesPerDay, seed);
  const arrival = {};
  for (const stop of data.region.stops) {
    if (!routes[route](stop)) continue;
    arrival[stop.id] = player.day;
    player.play(stop);
  }
  return { days: player.day, hours: player.focused / 60, losses: player.losses, level: strongest(player.state), arrival, player };
}

// ---------- equilíbrio ----------

// Refaz os adversários do mapa gravado, uma luta de cada vez, com três tipos de jogador que chegam até ali jogando de verdade.
// Só muda quem são os adversários, quantos e de que nível (e, nos chefes, a vida): nenhum ajuste escondido. A platina não muda.
// goal: chance de vencer na primeira tentativa de quem equipa cartas; floor: mínimo para quem não equipa nem troca a ordem.
const goals = {
  1: [.92, .8], 2: [.92, .8], 4: [.88, .7], 6: [.86, .65], 7: [.84, .65], 8: [[.76, .5], [.72, .45], [.67, .42], [.6, .36], [.5, .28]],
  10: [.85, .6], 11: [.6, .35], 12: [.84, .6], 14: [.83, .55], 15: [.82, .55], 17: [.8, .55], 18: [.62, .35], 20: [.65, .28],
  22: [.82, .55], 23: [.8, .5], 24: [.6, .35], 25: [.82, .5], 27: [.8, .5], 29: [.78, .5], 30: [.6, .35], 32: [.76, .45], 33: [.62, .28]
};

// `only`: mexe só nesta parada; as outras ficam como estão e são só jogadas.
function rebalance(only) {
  const data = loadData();
  const { region } = data;
  const size = 16;
  const groups = ['comum', 'apressado', 'distraido'].map((name, g) => ({ name, route: routes[people[name].route], cells: N.starters.map((starter, i) => Array.from({ length: size }, (_, k) => new Person(data, starter, people[name], 5000 * (g + 1) + 700 * i + k))) }));
  const commons = data.monsters.filter(monster => monster.cardRarity === 'Comum' && !monster.foeOnly);
  const elementOf = id => data.monsters.find(monster => monster.id === id).element;
  const pick = random(2027);
  const draw = n => { for (;;) { const ids = Array.from({ length: n }, () => commons[pick(commons.length)].id); if (new Set(ids.map(elementOf)).size === n) return ids; } };
  const levels = (ids, total) => ids.map((monsterId, i) => ({ monsterId, level: Math.floor(total / ids.length) + (i < total % ids.length ? 1 : 0) }));
  const rates = (group, foes, fights) => group.cells.map(cell => mean(cell.map(player => mean(Array.from({ length: fights }, () => player.foesWin(foes))))));
  const percent = list => list.map(value => Math.round(value * 100)).join('/');
  const uses = {};
  // Busca o maior desafio que ainda dá a chance pedida (a chance cai quando o valor sobe).
  const search = (build, goal, low, high, step) => {
    let best;
    while (low <= high) {
      const value = low + Math.floor((high - low) / step / 2) * step;
      const rate = mean(rates(groups[0], build(value), 1));
      if (!best || Math.abs(rate - goal) < Math.abs(best.rate - goal)) best = { value, rate };
      if (rate > goal) low = value + step; else high = value - step;
    }
    return best.value;
  };
  const judge = (foes, goal, floor, here, fights = 10) => {
    const [main, ...others] = here.map(group => rates(group, foes, fights));
    const spread = Math.max(...main) - Math.min(...main);
    const lack = main.reduce((sum, rate) => sum + Math.max(0, goal - .12 - rate), 0) + others.flat().reduce((sum, rate) => sum + Math.max(0, floor - rate), 0);
    return { foes, main, others, score: Math.abs(mean(main) - goal) * 2 + spread * .5 + lack * 2 };
  };
  for (const stop of region.stops) {
    const here = groups.filter(group => group.route(stop));
    if (stop.fights) {
      const level = Math.round(mean(groups[0].cells.flat().map(player => strongest(player.state))));
      if (!only || stop.id === only) stop.level = level;
      const team = Math.round(mean(groups[0].cells.flat().map(player => player.state.team.length)));
      const leads = new Set();
      const inStop = {};
      stop.fights.forEach((fight, index) => {
        // Cada jogador chega à luta como chegaria de verdade: depois do foco que paga a energia e com as cartas que tem.
        for (const player of here.flatMap(group => group.cells.flat())) { player.need(stop.cost); player.equip(); }
        if (only && stop.id !== only) { for (const player of here.flatMap(group => group.cells.flat())) player.play(stop, index + 1); return; }
        const [goal, floor] = stop.kind === 'tournament' ? goals[stop.id][index] : goals[stop.id];
        const pool = fight.npc && data.npcs.find(npc => npc.id === fight.npc).monsters;
        let options;
        if (stop.id === 1 && !index) options = [judge(fight.foes, goal, floor, here)];
        else if (stop.kind === 'boss') {
          // Os chefes continuam os mesmos, no mesmo nível; só a vida é conferida.
          const build = value => [{ ...fight.foes[0], hpScale: value / 100 }];
          const value = search(build, goal, 100, 400, 4);
          options = [16, 8, 0, -8, -16, -24, -32, -40].map(change => value + change).filter(item => item >= 100).map(item => judge(build(item), goal, floor, here));
        } else {
          // Cada pessoa do torneio luta com os monstros dela.
          const sets = pool ? pool.flatMap(a => pool.filter(b => b !== a).map(b => [a, b]))
            : team === 1 ? commons.map(monster => [monster.id]) : Array.from({ length: 60 }, () => draw(team));
          // O Granito novo aparece só em algumas lutas, no fim da equipe.
          if ([6, 15, 22, 32].includes(stop.id) && index === 1) sets.forEach(ids => { ids[ids.length - 1] = 'GranitoNormal'; });
          const score = (foes, fights) => { const result = judge(foes, goal, floor, here, fights); result.score += (team === 1 ? .08 : .02) * mean(foes.map(foe => uses[foe.monsterId] || 0)); return result; };
          // Primeiro uma peneira rápida; depois, as melhores são medidas com muito mais lutas.
          options = sets.filter(ids => pool || (!leads.has(ids[0]) && ids.every(id => (inStop[id] || 0) < 2))).map(ids => {
            const total = search(value => levels(ids, value), goal, ids.length, ids.length * (level + 3), 1);
            return { ids, total, score: score(levels(ids, total), 1).score };
          }).sort((a, b) => a.score - b.score).slice(0, 5).flatMap(({ ids, total }) => [total, total - 1].filter(value => value >= ids.length).map(value => score(levels(ids, value), 6)));
        }
        const best = options.sort((a, b) => a.score - b.score)[0];
        leads.add(best.foes[0].monsterId);
        for (const foe of best.foes) { uses[foe.monsterId] = (uses[foe.monsterId] || 0) + 1; inStop[foe.monsterId] = (inStop[foe.monsterId] || 0) + 1; }
        console.log(`${stop.id}.${index + 1} jogador nv ${level} (${team}) · ${best.foes.map(foe => `${foe.monsterId} ${foe.level}${foe.hpScale ? ` x${foe.hpScale}` : ''}`).join(', ')} · equipa ${percent(best.main)} · não equipa ${best.others.map(percent).join(' e ')}`);
        stop.fights[index] = { ...fight, foes: best.foes };
        for (const player of here.flatMap(group => group.cells.flat())) player.play(stop, index + 1);
      });
    } else for (const group of here) for (const player of group.cells.flat()) player.play(stop);
  }
  writeFileSync(file('region-1'), `${JSON.stringify(region, null, 1)}\n`);
}

function report() {
  const data = loadData();
  for (const [route, minutes] of [['curto', 45], ['longo', 45], ['tudo', 30], ['tudo', 45], ['tudo', 90], ['tudo', 240]]) {
    const runs = N.starters.flatMap((starter, i) => Array.from({ length: 12 }, (_, k) => campaign(data, starter, minutes, route, 7000 * (i + 1) + k)));
    const by = N.starters.map((starter, i) => `${starter} ${mean(runs.slice(i * 12, i * 12 + 12).map(run => run.days)).toFixed(0)}`).join(', ');
    console.log(`${route.padEnd(6)} ${String(minutes).padStart(3)} min/dia: ${mean(runs.map(run => run.days)).toFixed(1)} dias (de ${Math.min(...runs.map(run => run.days))} a ${Math.max(...runs.map(run => run.days))}; ${by}) · ${mean(runs.map(run => run.hours)).toFixed(1)} h · ${mean(runs.map(run => run.losses)).toFixed(0)} derrotas · nível ${mean(runs.map(run => run.level)).toFixed(1)} · ${mean(runs.map(run => run.player.eggs)).toFixed(1)} ovos da loja (${mean(runs.map(run => run.player.bought)).toFixed(1)} comprados), ${mean(runs.map(run => run.player.cared)).toFixed(0)} curas`);
  }
}

// ---------- pessoas diferentes jogando o mundo inteiro ----------

// Cada perfil decide coisas diferentes: quanto foca, por onde vai e como reage a uma derrota.
export const people = {
  apressado: { minutes: [45, 45], route: 'curto', reorder: false, equip: false, swap: false, items: false },
  distraido: { minutes: [30, 30], route: 'longo', reorder: false, equip: false, swap: false, items: false },
  comum: { minutes: [45, 45], route: 'tudo', reorder: true, equip: true, swap: false, items: false },
  irregular: { minutes: [10, 120], route: 'longo', reorder: true, equip: true, swap: false, items: true },
  cuidadoso: { minutes: [45, 45], route: 'tudo', reorder: true, equip: true, swap: true, items: true },
  dedicado: { minutes: [120, 240], route: 'tudo', reorder: true, equip: true, swap: true, items: true }
};

class Person extends Player {
  constructor(data, starter, profile, seed) {
    super(data, starter, profile.minutes[0], seed);
    this.profile = profile;
    this.record = {};
    this.used = 0;
  }
  focus(heal) {
    const [low, high] = this.profile.minutes;
    if (high > low && game.minutesToday(this.state, this.date()) >= this.perDay) this.perDay = low + 5 * this.next((high - low) / 5 + 1);
    super.focus(heal);
  }
  equip() { if (this.profile.equip) super.equip(); }
  // Quem troca a equipe olha só o que a tela mostra: elemento e nível dos dois lados.
  pickTeam(foes) {
    const element = id => this.data.monsters.find(monster => monster.id === id).element;
    const value = monster => monster.level + 2.5 * mean(foes.map(foe => (engine.elementMultiplier(element(monster.id), element(foe.monsterId), this.data.elements) - 1) * 4));
    const ids = [...this.state.monsters].sort((a, b) => value(b) - value(a)).slice(0, this.state.team.length).map(monster => monster.instanceId);
    this.act('team.set', { ids });
  }
  play(stop, until = Infinity) {
    if (!stop.fights) return super.play(stop);
    let tries = 0;
    while (!game.progressOf(this.state, stop.id).done && game.progressOf(this.state, stop.id).wins < until) {
      const index = game.progressOf(this.state, stop.id).wins;
      const seen = game.progressOf(this.state, stop.id).seen.includes(index);
      this.need(stop.cost);
      if (this.profile.swap && seen && tries === 1) this.pickTeam(stop.fights[index].foes);
      this.ready();
      this.equip();
      let item;
      if (this.profile.items && tries >= 3 && game.unlocked(this.state, 'shop')) {
        const owned = Object.keys(this.state.items).find(key => game.itemById(key).bonus);
        if (!owned && this.state.gold >= 150) this.act('shop.buy', { item: 'escudo' });
        const id = owned || Object.keys(this.state.items).find(key => game.itemById(key).bonus);
        if (id) { item = { id, instanceId: this.state.team[0] }; this.used++; }
      }
      const { won } = this.act('stop.fight', { stop: stop.id, item });
      const key = `${stop.id}.${index + 1}`;
      const row = this.record[key] ||= { tries: 0, first: won ? 1 : 0, level: mean(game.activeMonsters(this.state).map(monster => monster.level)) };
      row.tries++;
      tries = won ? 0 : tries + 1;
      if (won) continue;
      this.losses++;
      if (tries > 1) this.train();
      if (this.profile.reorder && tries > 1) { const orders = permutations(this.state.team); this.act('team.set', { ids: orders[tries % orders.length] }); }
      if (row.tries > 300) throw new Error(`A luta ${key} parece impossível.`);
    }
  }
}

function peopleReport(names, runs = 60) {
  const data = loadData();
  for (const name of names) {
    const profile = people[name];
    const list = N.starters.flatMap((starter, i) => Array.from({ length: runs }, (_, k) => {
      const person = new Person(data, starter, profile, 91000 * (i + 1) + k * 17);
      for (const stop of data.region.stops) if (routes[profile.route](stop)) person.play(stop);
      return { starter, person };
    }));
    const of = starter => list.filter(run => !starter || run.starter === starter).map(run => run.person);
    const line = group => { const days = group.map(p => p.day).sort((a, b) => a - b); return `${mean(days).toFixed(1)} dias (${days[Math.floor(days.length * .1)]} a ${days[Math.floor(days.length * .9)]}), ${mean(group.map(p => p.focused / 60)).toFixed(1)} h, ${mean(group.map(p => p.losses)).toFixed(0)} derrotas, ${mean(group.map(p => p.used)).toFixed(1)} itens, ${mean(group.map(p => p.cared)).toFixed(0)} curas, ${mean(group.map(p => p.eggs)).toFixed(1)} ovos da loja, sobram ${mean(group.map(p => p.state.gold)).toFixed(0)} moedas`; };
    console.log(`\n=== ${name}: ${line(of())}`);
    for (const starter of N.starters) console.log(`  ${starter}: ${line(of(starter))}`);
    for (const key of Object.keys(list[0].person.record)) {
      const rows = starter => of(starter).map(p => p.record[key]);
      const first = N.starters.map(starter => mean(rows(starter).map(row => row.first)));
      const all = rows();
      const tries = all.map(row => row.tries).sort((a, b) => a - b);
      console.log(`${key.padEnd(5)} de primeira ${String(Math.round(mean(first) * 100)).padStart(3)}% (${first.map(value => Math.round(value * 100)).join('/')}) · tentativas ${mean(tries).toFixed(1)}, 1 em 10 precisa de ${tries[Math.floor(tries.length * .9)]}, pior ${tries.at(-1)} · nível ${mean(all.map(row => row.level)).toFixed(1)}`);
    }
  }
}

if (process.argv[1] && import.meta.url.endsWith('/mc2-balance.mjs') && process.argv[1].endsWith('mc2-balance.mjs')) {
  if (process.argv[2] === 'pessoas') peopleReport(process.argv[3] ? process.argv[3].split(',') : Object.keys(people));
  else { if (process.argv[2] === 'equilibrar') rebalance(Number(process.argv[3])); else report(); }
}
