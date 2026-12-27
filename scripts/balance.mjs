// Mede e ajusta o equilíbrio das batalhas. O guia é docs/EQUILIBRIO.md.
//   npm run balance                    vitórias de cada espécie, por nível
//   npm run balance -- ajustar <id>    procura a vida base que leva a espécie à meta da raridade
//   npm run balance -- pesos           quanto vale cada ponto de atributo e cada habilidade
//   npm run balance -- trios           melhores e piores equipes de três
// Só lê os arquivos: nada é gravado. Com --json=arquivo.json, usa também espécies em rascunho.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const engine = require('../shared/engine.js');
const read = name => require(`../data/${name}.json`);
const LEVELS = [5, 12, 20, 32, 45];
const TARGET = { Comum: 50, Raro: 60 };

const args = process.argv.slice(2);
const draftFile = args.find(arg => arg.startsWith('--json='))?.slice(7);
const [command = 'medir', id] = args.filter(arg => !arg.startsWith('--'));
const catalogs = structuredClone({
  monsters: read('monsters').monsters, cards: read('cards').cards, abilities: read('abilities').abilities,
  elements: read('elements'), rules: read('combat_rules'), battleEffects: read('battle_effects')
});
if (draftFile) {
  for (const monster of JSON.parse(readFileSync(draftFile, 'utf8'))) {
    catalogs.monsters.push(monster);
    catalogs.abilities.push({ monsterId: monster.id, ...monster.ability });
  }
}
const ids = catalogs.monsters.map(monster => monster.id);
const nameOf = Object.fromEntries(catalogs.monsters.map(monster => [monster.id, monster.name]));

function random(seed) {
  let value = seed;
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function pick(next, size) {
  const pool = [...ids];
  return Array.from({ length: size }, () => pool.splice(Math.floor(next() * pool.length), 1)[0]);
}
const team = (members, level) => members.map(monsterId => ({ monsterId, level, cardIds: [] }));
const fight = (next, a, b, level) =>
  engine.simulateBattle({ mode: 'normal', teams: [team(a, level), team(b, level)] }, catalogs, Math.floor(next() * 4e9)).winner;
const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;

// Porcentagem de vitórias das equipes sorteadas que têm cada espécie.
function winRates(level, battles, { size = 3, seed = 1, always = null } = {}) {
  const next = random(seed * 1000 + level);
  const wins = {};
  const total = {};
  for (let i = 0; i < battles; i++) {
    const teams = [pick(next, size), pick(next, size)];
    // Em `ajustar`, a espécie está sempre em um dos lados: mais medições com menos batalhas.
    // Conta só esse lado, senão as lutas dele contra ele mesmo puxariam o resultado para 50%.
    const forced = i % 2;
    if (always) {
      if (!teams[0].includes(always)) teams[0][Math.floor(next() * size)] = always;
      if (forced) teams.reverse();
    }
    const winner = fight(next, teams[0], teams[1], level);
    teams.forEach((members, side) => members.forEach(member => {
      if (always && side !== forced) return;
      total[member] = (total[member] || 0) + 1;
      if (winner === side) wins[member] = (wins[member] || 0) + 1;
    }));
  }
  return Object.fromEntries(ids.map(member => [member, 100 * (wins[member] || 0) / (total[member] || 1)]));
}
const average = (member, battles, seed) => mean(LEVELS.map(level => winRates(level, battles, { always: member, seed })[member]));

if (command === 'medir') {
  const rates = LEVELS.map(level => winRates(level, 6000));
  const pairs = winRates(20, 6000, { size: 2 });
  console.log(`${'Espécie'.padEnd(14)}${'Raridade'.padEnd(10)}${'Papel'.padEnd(13)}${LEVELS.map(level => `nv ${level}`.padStart(6)).join('')}  média   2×2`);
  const rows = catalogs.monsters.map(monster => ({ monster, values: rates.map(rate => rate[monster.id]) }));
  for (const { monster, values } of rows.sort((a, b) => mean(b.values) - mean(a.values))) {
    const off = Math.abs(mean(values) - TARGET[monster.cardRarity]) > 4 ? '  ← fora da meta' : '';
    console.log(`${monster.name.padEnd(14)}${monster.cardRarity.padEnd(10)}${monster.role.padEnd(13)}${values.map(value => value.toFixed(0).padStart(6)).join('')}${mean(values).toFixed(1).padStart(7)}${pairs[monster.id].toFixed(0).padStart(6)}${off}`);
  }
} else if (command === 'ajustar') {
  const monster = catalogs.monsters.find(item => item.id === id);
  if (!monster) throw new Error(`Espécie não encontrada: ${id}. Conhecidas: ${ids.join(', ')}`);
  const target = TARGET[monster.cardRarity];
  if (!target) throw new Error(`Não há meta para a raridade ${monster.cardRarity}: defina em docs/EQUILIBRIO.md e aqui.`);
  const original = monster.base.hp;
  let low = 40;
  let high = 220;
  while (high - low > 1) {
    monster.base.hp = Math.round((low + high) / 2);
    if (average(monster.id, 1500, 7) < target) low = monster.base.hp; else high = monster.base.hp;
  }
  monster.base.hp = high;
  console.log(`${monster.name} (${monster.cardRarity}, meta ${target}%): vida base ${original} → ${high}`);
  console.log('Vitórias por nível:', LEVELS.map(level => `nv ${level} ${winRates(level, 4000, { always: monster.id, seed: 11 })[monster.id].toFixed(0)}%`).join(' · '));
} else if (command === 'pesos') {
  const change = (monster, apply) => {
    const before = structuredClone(monster.base);
    const ability = catalogs.abilities.find(item => item.monsterId === monster.id);
    const type = ability.type;
    apply(monster, ability);
    const rate = average(monster.id, 1200, 5);
    monster.base = before;
    ability.type = type;
    return rate;
  };
  const gains = { 'vida +10': [], 'ataque +1': [], 'defesa +2': [], 'velocidade +3': [] };
  console.log('Quanto a habilidade soma às vitórias da equipe:');
  for (const monster of catalogs.monsters) {
    const base = average(monster.id, 1200, 5);
    const without = change(monster, (_, ability) => { ability.type = 'nenhuma'; });
    gains['vida +10'].push(change(monster, item => { item.base.hp += 10; }) - base);
    gains['ataque +1'].push(change(monster, item => { item.base.attack += 1; }) - base);
    gains['defesa +2'].push(change(monster, item => { item.base.defense += 2; }) - base);
    gains['velocidade +3'].push(change(monster, item => { item.base.speed += 3; }) - base);
    console.log(`  ${monster.name.padEnd(14)}${catalogs.abilities.find(item => item.monsterId === monster.id).type.padEnd(14)}${(base - without).toFixed(1).padStart(6)}`);
  }
  console.log('Quanto cada mudança em um monstro soma às vitórias da equipe (média):');
  for (const [label, values] of Object.entries(gains)) console.log(`  ${label.padEnd(16)}${mean(values).toFixed(1).padStart(6)}`);
} else if (command === 'trios') {
  const next = random(5);
  const trios = [];
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) for (let c = b + 1; c < ids.length; c++) trios.push([ids[a], ids[b], ids[c]]);
  const shuffled = trio => { const pool = [...trio]; return trio.map(() => pool.splice(Math.floor(next() * pool.length), 1)[0]); };
  const rows = trios.map(trio => {
    let wins = 0;
    for (let i = 0; i < 160; i++) {
      const teams = [shuffled(trio), shuffled(trios[Math.floor(next() * trios.length)])];
      if (i % 2) teams.reverse();
      if (fight(next, teams[0], teams[1], 25) === i % 2) wins++;
    }
    return { name: trio.map(member => nameOf[member]).join(' + '), rate: 100 * wins / 160 };
  }).sort((a, b) => b.rate - a.rate);
  console.log(`Trios entre 40% e 60%: ${rows.filter(row => row.rate >= 40 && row.rate <= 60).length} de ${rows.length}`);
  for (const row of [...rows.slice(0, 8), null, ...rows.slice(-5)]) console.log(row ? `  ${row.rate.toFixed(0)}%  ${row.name}` : '  ...');
} else throw new Error(`Comando desconhecido: ${command}`);
