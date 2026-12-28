// Luta ao vivo, golpe a golpe: poderes tocados pelo jogador, troca de monstro e modo automático (aprovada pelo dono em 28/12/2026).
// Os atributos, os elementos e as fórmulas são os de rules/engine.js.
// Mesma semente + mesmos toques nos mesmos golpes = mesma luta: a tela joga, e o servidor refaz tudo com `run` para saber quem venceu.
(function (root) {
  'use strict';
  const E = root.MC2Engine || require('../rules/engine.js');

  // `recharge`: ataques do próprio monstro até o poder voltar (0 = uma vez por luta). Números do dono: não mude sem perguntar.
  const POWERS = {
    firstDamage: { recharge: 3 }, counterBoost: { recharge: 3 }, slow: { recharge: 4 }, quake: { recharge: 4 },
    firstReduce: { recharge: 4 }, reduceNext: { recharge: 4 }, stun: { recharge: 5 },
    healAtHalf: { recharge: 0 }, regen: { recharge: 0 }, shield: { recharge: 0 }, shieldLow: { recharge: 0 }, guard: { recharge: 0 }
  };
  const PASSIVE = new Set(['GranitoNormal']); // Pele de Pedra continua sozinha (lastStand e bleed não estão em POWERS)
  const SWAP = { lostAttacks: 1, waitAttacks: 3 };
  const HITS = 2; // golpes por ataque, cada um com metade do dano
  const MAX_COMMANDS = 400;
  const levelIndex = level => (level >= 50 ? 4 : level >= 35 ? 3 : level >= 20 ? 2 : level >= 10 ? 1 : 0);

  // `teams`: [a minha, a do adversário], cada monstro como em simulateBattle: { monsterId, level, instanceId?, cardIds?, variant?, life?, itemId?, itemBonus?, hpScale?, boss? }.
  // `auto`: quais lados começam no automático. Os adversários são sempre automáticos.
  function create(teams, catalogs, seed, auto = [false, true]) {
    const hits = HITS;
    const rules = catalogs.rules;
    const prepare = entry => {
      const definition = catalogs.monsters.find(monster => monster.id === entry.monsterId);
      const ability = catalogs.abilities.find(item => item.monsterId === definition.id);
      const cards = (entry.cardIds || []).map(id => catalogs.cards.find(card => card.id === id));
      const stats = E.statsWithCards({ ...definition, hpScale: entry.hpScale }, entry.level, cards);
      // Item de uso único (MC2Numbers.items), como no motor.
      const item = entry.itemBonus || {};
      stats.hp *= 1 + (item.hp || 0);
      stats.attack = Math.round(stats.attack * (1 + (item.attack || 0)) * 100) / 100;
      const maxHp = Math.max(1, Math.round(stats.hp));
      const startHp = entry.life === undefined ? maxHp : Math.max(1, Math.min(maxHp, Math.round(maxHp * entry.life)));
      const rule = PASSIVE.has(definition.id) ? null : POWERS[ability.type];
      return {
        id: definition.id, name: definition.name, element: definition.element, level: entry.level, instanceId: entry.instanceId || null, itemId: entry.itemId || null, cardIds: cards.map(card => card.id),
        variant: typeof entry.variant === 'string' && /^[a-z0-9-]{1,32}$/i.test(entry.variant) ? entry.variant : null, boss: Boolean(entry.boss),
        type: ability.type, abilityName: ability.name, value: ability.values[levelIndex(entry.level)], second: ability.secondary?.[levelIndex(entry.level)] || 0,
        power: rule ? { recharge: rule.recharge * hits } : null,
        attack: stats.attack, defense: stats.defense, speed: stats.speed, base: definition.base, stats, maxHp, startHp, hp: startHp, shield: 0,
        elementBonus: cards.reduce((sum, card) => sum + (card.bonus?.elementDamage || 0), 0) / 100, resistance: cards.reduce((sum, card) => sum + (card.bonus?.resistance || 0), 0) / 100 + (item.resistance || 0),
        cool: 0, uses: 0, wasHit: false, passiveUsed: false, carry: 0,
        boost: 0, boostHits: 0, reduce: 0, reduceHits: 0, guard: 0, guardHits: 0, stun: 0, stunned: false,
        slow: 0, slowHits: 0, weak: 0, weakHits: 0, regen: 0, regenHits: 0, bleed: 0, bleedHits: 0
      };
    };
    const state = {
      hits, seed, auto: [...auto], rng: (seed >>> 0) || 1, step: 0, winner: undefined, order: [], active: [0, 0], wait: [0, 0], swapCool: [0, 0],
      teams: teams.map(team => team.map(prepare)), commands: []
    };
    return wrap(state, catalogs);
  }

  function wrap(state, catalogs) {
    const { rules, elements } = catalogs;
    const { hits } = state;
    const roll = () => { state.rng = (1664525 * state.rng + 1013904223) >>> 0; return state.rng / 4294967296; };
    const activeOf = side => state.teams[side][state.active[side]];
    const speedOf = monster => (monster.slowHits ? Math.max(Math.ceil(monster.base.speed * .5), monster.speed * (1 - monster.slow)) : monster.speed);
    const defenseOf = monster => (monster.weakHits ? Math.max(Math.ceil(monster.base.defense * .5), monster.defense * (1 - monster.weak)) : monster.defense);
    const event = (kind, side, extra = {}) => ({ kind, side, index: state.active[side], ...extra });

    // Por que o poder não pode sair agora (null = pode).
    function blocked(side) {
      const me = activeOf(side);
      if (!me.power || state.winner !== undefined) return 'sem poder';
      if (me.power.recharge ? me.cool > 0 : me.uses > 0) return 'carregando';
      if (me.type === 'counterBoost' && !me.wasHit) return 'precisa levar um golpe';
      if ((me.type === 'healAtHalf' || me.type === 'regen') && me.hp >= me.maxHp) return 'vida cheia';
      return null;
    }
    function usePower(side) {
      if (blocked(side)) return [];
      const me = activeOf(side);
      const foe = activeOf(1 - side);
      const extra = { power: true, type: me.type, name: me.abilityName };
      me.uses++;
      me.cool = me.power.recharge;
      me.wasHit = false;
      switch (me.type) {
        case 'firstDamage': case 'counterBoost': me.boost = me.value; me.boostHits = hits; break;
        case 'quake': me.boost = me.value; me.boostHits = hits; foe.weak = me.second; foe.weakHits = 2 * hits; break;
        case 'slow': foe.slow = me.value; foe.slowHits = 2 * hits; break;
        case 'stun': extra.stunned = roll() < me.value && !foe.stunned; if (extra.stunned) { foe.stun = hits; foe.stunned = true; } break;
        case 'firstReduce': case 'reduceNext': me.reduce = me.value; me.reduceHits = hits; break;
        case 'guard': me.guard = me.value; me.guardHits = 2 * hits; break;
        case 'healAtHalf': extra.healing = Math.min(me.maxHp - me.hp, Math.max(1, Math.round(me.maxHp * me.value))); me.hp += extra.healing; extra.hp = me.hp; break;
        case 'regen': me.regen = me.value; me.regenHits = (me.level >= 50 ? 5 : me.level >= 35 ? 4 : 3) * hits; break;
        case 'shield': case 'shieldLow': extra.gained = Math.max(0, Math.round(me.maxHp * me.value) - me.shield); me.shield += extra.gained; extra.shield = me.shield; break;
      }
      return [event('power', side, extra)];
    }
    // O momento comum: o mesmo em que a habilidade sai sozinha hoje.
    function autoWants(side) {
      if (blocked(side)) return false;
      const me = activeOf(side);
      if (state.wait[side] || me.stun) return false;
      const share = me.hp / me.maxHp;
      switch (me.type) {
        case 'healAtHalf': return share <= .5;
        case 'shieldLow': return share <= .3;
        case 'guard': return share <= .4;
        case 'reduceNext': return me.wasHit;
        default: return true;
      }
    }
    const canSwap = (side, index) => state.winner === undefined && !state.swapCool[side] && index !== state.active[side] && state.teams[side][index]?.hp > 0 && activeOf(side).hp > 0;
    function swap(side, index) {
      if (!canSwap(side, index)) return [];
      state.active[side] = index;
      state.wait[side] = SWAP.lostAttacks * hits;
      state.swapCool[side] = SWAP.waitAttacks * hits;
      return [event('swap', side)];
    }
    // Toque do jogador: 'p' (poder), 0 a 2 (troca), 'a' (liga o automático) ou 'm' (volta ao manual). Só os que valeram ficam em `commands`, com o golpe em que aconteceram.
    function command(what) {
      if (state.winner !== undefined || state.commands.length >= MAX_COMMANDS) return [];
      if (what === 'a' || what === 'm') {
        if (state.auto[0] === (what === 'a')) return [];
        state.auto[0] = what === 'a';
        state.commands.push([state.step, what]);
        return [];
      }
      const events = what === 'p' ? usePower(0) : Number.isInteger(what) ? swap(0, what) : [];
      if (events.length) state.commands.push([state.step, what]);
      return events;
    }

    // Quem caiu sai; o próximo entra sem custo.
    function fall(side, events) {
      const down = activeOf(side);
      if (down.hp > 0) return;
      events.push(event('defeat', side));
      const next = state.teams[side].findIndex(monster => monster.hp > 0);
      if (next < 0) { state.winner = 1 - side; return; }
      state.active[side] = next;
      state.wait[side] = 0;
      events.push(event('enter', side));
    }
    function endOfHit(side, events) {
      const me = activeOf(side);
      if (me.cool) me.cool--;
      if (state.swapCool[side]) state.swapCool[side]--;
      if (me.slowHits) me.slowHits--;
      if (me.weakHits) me.weakHits--;
      if (me.hp > 0 && me.regenHits && --me.regenHits % hits === 0) {
        const healing = Math.min(me.maxHp - me.hp, Math.max(1, Math.round(me.maxHp * me.regen)));
        me.hp += healing;
        if (healing) events.push(event('heal', side, { healing, hp: me.hp }));
      }
      if (me.hp > 0 && me.bleedHits && --me.bleedHits % hits === 0) {
        const damage = Math.min(me.hp, Math.max(1, Math.round(me.maxHp * me.bleed)));
        me.hp -= damage;
        events.push(event('bleed', side, { damage, hp: me.hp }));
        fall(side, events);
      }
    }

    // Um golpe de um dos lados.
    function step() {
      if (state.winner !== undefined) return [];
      const events = [];
      if (!state.order.length) {
        // Uma vez por ataque (não por golpe), os dois decidem quem bate primeiro, como hoje.
        const [a, b] = [0, 1].map(side => speedOf(activeOf(side)));
        const speed = rules.speedInitiative;
        const chance = speed.baseChance + Math.min(speed.maxBonus, Math.abs(a - b) * speed.perSpeedPoint);
        const faster = a >= b ? 0 : 1;
        const first = roll() < chance ? faster : 1 - faster;
        for (let i = 0; i < hits; i++) state.order.push(first, 1 - first);
      }
      const side = state.order.shift();
      state.step++;
      for (const who of [side, 1 - side]) if (state.auto[who] && autoWants(who)) events.push(...usePower(who));
      const me = activeOf(side);
      const foe = activeOf(1 - side);
      if (state.wait[side]) { state.wait[side]--; if (state.swapCool[side]) state.swapCool[side]--; events.push(event('wait', side)); return finish(events); }
      if (me.stun) { me.stun--; events.push(event('stunned', side)); endOfHit(side, events); return finish(events); }
      if (me.stunned) me.stunned = false;

      const multiplier = E.elementMultiplier(me.element, foe.element, elements);
      const speed = rules.speedInitiative;
      const critical = roll() < rules.criticalChance + Math.min(speed.criticalMaxBonus, Math.max(0, speedOf(me) - speedOf(foe)) * speed.criticalPerSpeedPoint);
      const variance = rules.damageVariance[0] + roll() * (rules.damageVariance[1] - rules.damageVariance[0]);
      const surge = roll() < rules.randomEventChance ? rules.randomEventDamageMultiplier : 1;
      let bonus = 0;
      if (me.boostHits) { bonus = me.boost; me.boostHits--; }
      let amount = Math.max(1, me.attack * 1.35 - defenseOf(foe) * .45) * multiplier * (1 + me.elementBonus) * (1 - foe.resistance) * variance * (1 + bonus) * surge * (critical ? rules.criticalMultiplier : 1) / hits;
      if (foe.guardHits) { amount *= 1 - foe.guard; foe.guardHits--; }
      let reduced = false;
      if (foe.reduceHits) { amount *= 1 - foe.reduce; foe.reduceHits--; reduced = true; }
      // A vida é sempre inteira. O que sobra do arredondamento passa para o próximo golpe, para o total não mudar.
      const exact = amount + me.carry;
      const damage = Math.max(1, Math.round(exact));
      me.carry = exact - damage;
      const absorbed = Math.min(foe.shield, damage);
      foe.shield -= absorbed;
      foe.hp = Math.max(0, foe.hp - (damage - absorbed));
      foe.wasHit = true;
      if (me.type === 'bleed' && foe.hp > 0) { foe.bleed = me.value; if (!foe.bleedHits) foe.bleedHits = 2 * hits; else foe.bleedHits += Math.floor((2 * hits - foe.bleedHits) / hits) * hits; }
      events.push(event('attack', side, { target: state.active[1 - side], damage, absorbed, critical, multiplier, boosted: bonus > 0, reduced, hp: foe.hp, shield: foe.shield }));
      if (foe.hp <= 0 && foe.type === 'lastStand' && !foe.passiveUsed) {
        foe.passiveUsed = true;
        foe.hp = Math.max(1, Math.round(foe.maxHp * foe.value));
        events.push(event('power', 1 - side, { type: foe.type, name: foe.abilityName, revived: foe.hp, hp: foe.hp }));
      }
      if (foe.type === 'shieldLow' && !foe.power && !foe.passiveUsed && foe.hp > 0 && foe.hp <= foe.maxHp * .3) {
        foe.passiveUsed = true;
        const before = foe.shield;
        foe.shield = Math.max(foe.shield, Math.round(foe.maxHp * foe.value));
        events.push(event('power', 1 - side, { type: foe.type, name: foe.abilityName, shield: foe.shield, gained: foe.shield - before }));
      }
      fall(1 - side, events);
      if (state.winner === undefined) endOfHit(side, events);
      return finish(events);
    }
    function finish(events) {
      if (state.winner === undefined && state.step >= 400 * hits) state.winner = null;
      return events;
    }
    return { state, step, command, blocked, canSwap, activeOf, autoWants };
  }

  // Os toques vêm do navegador: só passa o que tem a forma certa, em ordem.
  function cleanCommands(list) {
    if (!Array.isArray(list)) return [];
    let last = 0;
    return list.slice(0, MAX_COMMANDS).filter(item => {
      if (!Array.isArray(item) || !Number.isInteger(item[0]) || item[0] < last || !['p', 'a', 'm', 0, 1, 2].includes(item[1])) return false;
      last = item[0];
      return true;
    }).map(([step, what]) => [step, what]);
  }
  const summary = state => ({
    live: true, seed: state.seed, winner: state.winner ?? null, commands: state.commands,
    teams: state.teams.map(team => team.map(({ id, instanceId, name, element, level, variant, boss, itemId, cardIds, stats, maxHp, startHp, hp }) => ({
      id, instanceId, name, element, level, ...(variant ? { variant } : {}), ...(boss ? { boss: true } : {}), ...(itemId ? { itemId } : {}), cardIds, stats: { ...stats }, maxHp, startHp, remainingHp: hp
    })))
  });
  // A luta inteira de uma vez.
  function play(live, commands) {
    let next = 0;
    while (live.state.winner === undefined) {
      while (next < commands.length && commands[next][0] <= live.state.step) live.command(commands[next++][1]);
      live.step();
    }
    return live;
  }
  function run(teams, catalogs, seed, commands = [], auto) {
    return summary(play(create(teams, catalogs, seed, auto), cleanCommands(commands)).state);
  }

  const api = { create, run, summary, cleanCommands, POWERS, SWAP, HITS };
  root.MC2Live = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
