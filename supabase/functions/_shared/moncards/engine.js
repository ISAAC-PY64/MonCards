(function (root) {
  'use strict';

  const roles = {
    Atacante: [1, .74, .45, .65],
    Defensivo: [1.19, .5, 1.25, .25],
    Ágil: [.84, .72, .45, 1.2],
    Equilibrado: [.84, .69, .8, .65],
    Suporte: [1.04, .62, .85, .55]
  };

  // Estágios de evolução: DESLIGADOS por decisão do dono. Cada monstro tem uma aparência só, em todos
  // os níveis, e o ganho que vinha deles (8% no nível 15 e 15% no 30) está no crescimento por nível.
  // Para religar, volte a lista { inicial: 1, jovem: 15, adulto: 30 }: com mais de um estágio, o site
  // mostra de novo o nome do estágio e a animação. O equilíbrio precisa ser refeito.
  const evolutionStages = Object.freeze([
    Object.freeze({ id: 'jovem', name: 'Jovem', minLevel: 1, statMultiplier: 1 })
  ]);

  function stageForLevel(level) {
    const value = Number(level) || 1;
    let stage = evolutionStages[0];
    for (const candidate of evolutionStages) if (value >= candidate.minLevel) stage = candidate;
    return stage;
  }

  function nextStage(level) {
    return evolutionStages.find(stage => stage.minLevel > (Number(level) || 1)) || null;
  }

  // XP para passar do nível `level` ao seguinte. Até o 15 a curva é quadrática;
  // depois cresce bem mais devagar, para o nível máximo não ficar distante demais.
  function xpForNext(level) {
    if (level < 15) return Math.round(35 + level * level * 1.35);
    const extra = level - 15;
    return Math.round(310 + extra * 18 + extra * extra * 0.6);
  }

  function levelStats(monster, level) {
    const n = Math.max(0, Math.min(50, level) - 1);
    const curve = roles[monster.role] || roles.Equilibrado;
    const base = monster.base;
    const modifiers = monster.individualModifiers || {};
    const individual = {
      hp: Number(base.hp) * (1 + (Number(modifiers.hp) || 0)),
      attack: Number(base.attack) * (1 + (Number(modifiers.attack) || 0)),
      defense: Number(base.defense) * (1 + (Number(modifiers.defense) || 0)),
      speed: Number(base.speed) * (1 + (Number(modifiers.speed) || 0))
    };
    const evolution = stageForLevel(level).statMultiplier;
    return {
      hp: Math.round((individual.hp + n * curve[0] * 2.2) * evolution * 100) / 100,
      attack: Math.round((individual.attack + n * curve[1] * 1.17) * evolution * 100) / 100,
      defense: Math.round((individual.defense + n * curve[2] * 1.04) * evolution * 100) / 100,
      speed: Math.round((individual.speed + n * curve[3] * .72) * evolution * 100) / 100
    };
  }

  function statsWithCards(monster, level, cards = []) {
    const stats = levelStats(monster, level);
    for (const card of cards) {
      for (const [key, value] of Object.entries(card.bonus || {})) {
        if (key in stats) stats[key] += Number(value) || 0;
      }
    }
    return {
      hp: Math.round(stats.hp * 100) / 100,
      attack: Math.round(stats.attack * 100) / 100,
      defense: Math.round(stats.defense * 100) / 100,
      speed: Math.round(stats.speed * 100) / 100
    };
  }

  // Em elements.advantages, cada elemento aponta para um elemento ou para uma lista deles.
  function beats(advantages, attacker, defender) {
    const targets = advantages[attacker];
    return Array.isArray(targets) ? targets.includes(defender) : targets === defender;
  }

  function elementMultiplier(attacker, defender, elements) {
    const advantages = elements.advantages || {};
    if (beats(advantages, attacker, defender)) return elements.multipliers.advantage;
    if (beats(advantages, defender, attacker)) return elements.multipliers.disadvantage;
    return elements.multipliers.neutral;
  }

  function makeRng(seed) {
    let value = (seed >>> 0) || 1;
    return () => {
      value = (1664525 * value + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function abilityIndex(level) {
    if (level >= 50) return 4;
    if (level >= 35) return 3;
    if (level >= 20) return 2;
    if (level >= 10) return 1;
    return 0;
  }

  function abilityValue(monster, level) {
    return monster.ability.values[abilityIndex(level)];
  }

  function simulateBattle(input, catalogs, requestedSeed) {
    const rules = catalogs.rules;
    const elements = catalogs.elements;
    if (!input || !Array.isArray(input.teams) || input.teams.length !== 2 ||
        input.teams.some(team => !Array.isArray(team) || team.length < 2 || team.length > 3) ||
        input.teams[0].length !== input.teams[1].length) {
      throw Error('As duas equipes devem ter o mesmo tamanho, com dois ou três monstros.');
    }
    const size = input.teams[0].length;
    if (!['normal', 'balanced'].includes(input.mode)) throw Error('Modo de Arena inválido.');

    const seed = Number.isSafeInteger(requestedSeed) ? requestedSeed : Date.now();
    const random = makeRng(seed);
    const randomDraws = [];
    const log = [];
    const roll = () => {
      const value = random();
      randomDraws.push(Number(value.toFixed(8)));
      return value;
    };
    const addLog = (turn, side, monster, action, extra = {}) => {
      log.push({
        turn,
        side,
        actor: monster.name,
        monsterId: monster.id,
        instanceId: monster.instanceId,
        action,
        ...extra
      });
    };

    function prepare(entry) {
      const definition = catalogs.monsters.find(monster => monster.id === entry.monsterId);
      if (!definition) throw Error('Código de monstro inválido: ' + entry.monsterId);
      const originalLevel = Number(entry.level);
      if (!Number.isInteger(originalLevel) || originalLevel < 1 || originalLevel > 50) {
        throw Error('Nível inválido para ' + definition.name);
      }
      if (entry.cardIds !== undefined && !Array.isArray(entry.cardIds)) {
        throw Error('Lista de cartas inválida.');
      }
      const level = input.mode === 'balanced' ? rules.arenaBalancedLevel : originalLevel;
      const ability = (catalogs.abilities || []).find(item => item.monsterId === definition.id) || definition.ability;
      const effectConfig = catalogs.battleEffects?.abilities?.[definition.id] || {};
      const cards = (entry.cardIds || []).map(id => catalogs.cards.find(card => card.id === id));
      if (cards.some(card => !card)) throw Error('Código de carta inválido para ' + definition.name);
      const slots = originalLevel >= 30 ? 3 : originalLevel >= 15 ? 2 : originalLevel >= 5 ? 1 : 0;
      if (cards.length > slots) throw Error(definition.name + ' possui mais cartas que slots desbloqueados.');
      if (cards.some(card => card.compatibility !== 'universal' && card.compatibility !== definition.element)) {
        throw Error('Carta incompatível com ' + definition.name);
      }

      const statsMonster = entry.individualModifiers
        ? { ...definition, individualModifiers: entry.individualModifiers }
        : definition;
      const stats = statsWithCards(statsMonster, level, cards);
      // Na luta, vida, escudo, cura e dano são SEMPRE números inteiros: o que aparece na tela é a vida
      // real, e ninguém continua lutando com 0 (antes sobravam frações, como 0,3, que apareciam como 0).
      const maxHp = Math.max(1, Math.round(stats.hp));
      const monster = {
        id: definition.id,
        instanceId: entry.instanceId || null,
        // Variação de carta: só aparência, não entra em nenhum cálculo.
        variant: typeof entry.variant === 'string' && /^[a-z0-9-]{1,32}$/i.test(entry.variant) ? entry.variant : null,
        name: definition.name,
        element: definition.element,
        ability,
        effectConfig,
        level,
        stage: stageForLevel(originalLevel).id,
        stats,
        hp: maxHp,
        maxHp,
        shield: 0,
        used: false,
        started: false,
        stun: false,
        stunnedLast: false,
        boost: 0,
        reduce: 0,
        guard: 0,
        guardTurns: 0,
        slowRestore: 0,
        slowTurns: 0,
        defenseRestore: 0,
        defenseTurns: 0,
        regen: 0,
        regenTurns: 0,
        bleed: 0,
        bleedTurns: 0,
        actedThisRound: false,
        elementBonus: cards.reduce((sum, card) => sum + (card.bonus?.elementDamage || 0), 0) / 100,
        resistance: cards.reduce((sum, card) => sum + (card.bonus?.resistance || 0), 0) / 100,
        cardIds: cards.map(card => card.id),
        definition
      };

      // Cryon's shield is present before the first action of each individual duel.
      if (ability.type === 'shield') {
        monster.shield = Math.round(monster.maxHp * abilityValue(monster, level));
        monster.used = true;
      }
      return monster;
    }

    const teams = input.teams.map(team => team.map(prepare));
    if (teams.some(team => new Set(team.map(monster => monster.id)).size !== size)) {
      throw Error('Uma equipe não pode repetir a mesma espécie.');
    }
    if (teams.some(team => team.some(monster => monster.instanceId) &&
        new Set(team.map(monster => monster.instanceId)).size !== size)) {
      throw Error('Uma equipe não pode repetir o mesmo exemplar.');
    }

    const active = [0, 0];
    let turn = 0;

    function startDuel(monster, side) {
      if (monster.started) return;
      monster.started = true;
      if (monster.ability.type === 'shield') {
        addLog(turn + 1, side, monster, monster.ability.name, { effect: 'escudo inicial', shield: Math.round(monster.shield) });
      }
    }

    function finishTurn(monster, side) {
      if (monster.hp > 0 && monster.regenTurns > 0) {
        const healing = Math.min(monster.maxHp - monster.hp, Math.max(1, Math.round(monster.maxHp * monster.regen)));
        monster.hp += healing;
        monster.regenTurns--;
        if (monster.regenTurns === 0) monster.regen = 0;
        addLog(turn, side, monster, 'Raízes Vivas — cura', { healing: Math.round(healing), hp: Math.round(monster.hp), turnsLeft: monster.regenTurns });
      }
      // Sangramento (Lâminas Ardentes): perde parte do HP máximo no fim do próprio turno.
      if (monster.hp > 0 && monster.bleedTurns > 0) {
        const damage = Math.min(monster.hp, Math.max(1, Math.round(monster.maxHp * monster.bleed)));
        monster.hp -= damage;
        monster.bleedTurns--;
        if (monster.bleedTurns === 0) monster.bleed = 0;
        addLog(turn, side, monster, 'sangramento', { effect: 'sangramento', damage, hp: Math.round(monster.hp), turnsLeft: monster.bleedTurns });
        if (monster.hp <= 0) {
          addLog(turn, side, monster, 'derrotado');
          active[side]++;
          if (active[side] < size) addLog(turn, side, teams[side][active[side]], 'entrada');
        }
      }
      if (monster.guardTurns > 0 && --monster.guardTurns === 0) monster.guard = 0;
      if (monster.slowTurns > 0 && --monster.slowTurns === 0 && monster.slowRestore) {
        monster.stats.speed = monster.slowRestore;
        monster.slowRestore = 0;
      }
      if (monster.defenseTurns > 0 && --monster.defenseTurns === 0 && monster.defenseRestore) {
        monster.stats.defense = monster.defenseRestore;
        monster.defenseRestore = 0;
      }
      monster.actedThisRound = true;
    }

    while (active[0] < size && active[1] < size && turn < rules.turnLimit) {
      const firstMonster = teams[0][active[0]];
      const secondMonster = teams[1][active[1]];
      firstMonster.actedThisRound = false;
      secondMonster.actedThisRound = false;

      const speedRules = rules.speedInitiative || { baseChance: .5, maxBonus: .25, perSpeedPoint: .02 };
      const fasterSide = firstMonster.stats.speed >= secondMonster.stats.speed ? 0 : 1;
      const speedChance = speedRules.baseChance + Math.min(
        speedRules.maxBonus,
        Math.abs(firstMonster.stats.speed - secondMonster.stats.speed) * speedRules.perSpeedPoint
      );
      const firstSide = roll() < speedChance ? fasterSide : 1 - fasterSide;

      for (let order = 0; order < 2; order++) {
        if (turn >= rules.turnLimit) break;
        if (active[0] >= size || active[1] >= size) break;
        const side = order === 0 ? firstSide : 1 - firstSide;
        const enemySide = 1 - side;
        const actor = teams[side][active[side]];
        const target = teams[enemySide][active[enemySide]];
        if (actor.hp <= 0 || target.hp <= 0) continue;
        startDuel(actor, side);
        startDuel(target, enemySide);
        turn++;

        if (actor.stun) {
          actor.stun = false;
          actor.stunnedLast = true;
          addLog(turn, side, actor, 'atordoado', { damage: 0 });
          finishTurn(actor, side);
          continue;
        }
        actor.stunnedLast = false;

        // Threshold and continuous abilities that activate on the monster's own turn.
        if (!actor.used && actor.ability.type === 'healAtHalf' && actor.hp <= actor.maxHp * .5) {
          const healing = Math.min(actor.maxHp - actor.hp, Math.max(1, Math.round(actor.maxHp * abilityValue(actor, actor.level))));
          actor.hp += healing;
          actor.used = true;
          addLog(turn, side, actor, actor.ability.name, { healing: Math.round(healing), hp: Math.round(actor.hp) });
        }
        if (!actor.used && actor.ability.type === 'regen' && actor.hp < actor.maxHp) {
          actor.regen = abilityValue(actor, actor.level);
          actor.regenTurns = actor.level >= 50 ? 5 : actor.level >= 35 ? 4 : 3;
          actor.used = true;
          addLog(turn, side, actor, actor.ability.name, { duration: actor.regenTurns });
        }

        const multiplier = elementMultiplier(actor.element, target.element, elements);
        // Quem é mais rápido que o alvo acerta mais golpes críticos.
        const criticalBonus = Math.min(speedRules.criticalMaxBonus || 0,
          Math.max(0, actor.stats.speed - target.stats.speed) * (speedRules.criticalPerSpeedPoint || 0));
        const critical = roll() < rules.criticalChance + criticalBonus;
        const variance = rules.damageVariance[0] + roll() * (rules.damageVariance[1] - rules.damageVariance[0]);
        const baseDamage = Math.max(1, actor.stats.attack * 1.35 - target.stats.defense * .45);
        let abilityBonus = 0;
        if (!actor.used && actor.ability.type === 'firstDamage') abilityBonus = abilityValue(actor, actor.level);
        if (!actor.used && actor.ability.type === 'quake') abilityBonus = abilityValue(actor, actor.level);
        if (actor.boost) {
          abilityBonus += actor.boost;
          actor.boost = 0;
        }
        let eventMultiplier = 1;
        if (roll() < (rules.randomEventChance ?? .025)) {
          eventMultiplier = rules.randomEventDamageMultiplier ?? 1.1;
          addLog(turn, side, actor, 'evento: surto de energia +10%', { damageMultiplier: eventMultiplier });
        }

        let damage = Math.max(1, Math.round(
          baseDamage * multiplier * (1 + actor.elementBonus) * (1 - target.resistance) * variance *
          (1 + abilityBonus) * eventMultiplier * (critical ? rules.criticalMultiplier : 1)
        ));

        // Magmor reduces the first incoming hit. Nébulo prepares a reduction for the next hit.
        if (target.ability.type === 'firstReduce' && !target.used) {
          damage = Math.round(damage * (1 - abilityValue(target, target.level)));
          target.used = true;
          addLog(turn, enemySide, target, target.ability.name, { effect: 'primeiro dano reduzido' });
        }
        if (target.guardTurns > 0) damage = Math.round(damage * (1 - target.guard));
        if (target.reduce > 0) {
          damage = Math.round(damage * (1 - target.reduce));
          target.reduce = 0;
          addLog(turn, enemySide, target, 'Véu de Névoa — redução aplicada', { damageReduction: true });
        }

        const impactDamage = damage;
        if (target.shield > 0) {
          const absorbed = Math.min(target.shield, damage);
          target.shield -= absorbed;
          damage -= absorbed;
        }
        target.hp = Math.max(0, target.hp - damage);
        // Fé Inabalável: uma vez por duelo, resiste a um golpe fatal e fica com parte do HP.
        // Não sorteia nada, então não altera as batalhas sem esta habilidade.
        if (target.hp <= 0 && target.ability.type === 'lastStand' && !target.used) {
          target.hp = Math.max(1, Math.round(target.maxHp * abilityValue(target, target.level)));
          target.used = true;
          addLog(turn, enemySide, target, target.ability.name, { effect: 'resistiu ao golpe fatal', hp: Math.round(target.hp) });
        }

        // First incoming attack triggers Nébulo's protection for the following hit.
        if (target.ability.type === 'reduceNext' && !target.used) {
          target.reduce = abilityValue(target, target.level);
          target.used = true;
          addLog(turn, enemySide, target, target.ability.name, { effect: 'próximo dano recebido será reduzido' });
        }
        // Bronti and Granito activate only after crossing their specified HP thresholds.
        if (target.ability.type === 'shieldLow' && !target.used && target.hp <= target.maxHp * (target.effectConfig.thresholdHp ?? .30)) {
          target.shield = Math.max(target.shield, Math.round(target.maxHp * abilityValue(target, target.level)));
          target.used = true;
          addLog(turn, enemySide, target, target.ability.name, { shield: Math.round(target.shield), trigger: '30% HP ou menos' });
        }
        if (target.ability.type === 'guard' && !target.used && target.hp <= target.maxHp * (target.effectConfig.thresholdHp ?? .40)) {
          target.guard = abilityValue(target, target.level);
          const duration = target.effectConfig.damageReductionDuration ?? 2;
          target.guardTurns = target.actedThisRound ? duration : duration + 1;
          target.used = true;
          addLog(turn, enemySide, target, target.ability.name, { damageReduction: target.guard, duration: 2 });
        }
        if (target.ability.type === 'counterBoost' && !target.used && impactDamage > 0) {
          target.boost = abilityValue(target, target.level);
          target.used = true;
          addLog(turn, enemySide, target, target.ability.name, { nextAttackBonus: target.boost });
        }

        // Lâminas Ardentes: todo golpe deixa o alvo sangrando por 2 turnos (renova, não acumula).
        // Não sorteia nada, então não altera as batalhas sem esta habilidade.
        let bleedApplied = 0;
        if (actor.ability.type === 'bleed' && target.hp > 0) {
          bleedApplied = abilityValue(actor, actor.level);
          target.bleed = bleedApplied;
          target.bleedTurns = actor.effectConfig.bleedDuration ?? 2;
        }

        // Attacker abilities are triggered automatically on their first attack.
        if (!actor.used && actor.ability.type === 'firstDamage') {
          actor.used = true;
          addLog(turn, side, actor, actor.ability.name, { damageBonus: abilityBonus });
        }
        if (!actor.used && actor.ability.type === 'quake') {
          const reduction = actor.ability.secondary[abilityIndex(actor.level)];
          target.defenseRestore = target.stats.defense;
          const duration = actor.effectConfig.defenseReductionDuration ?? 2;
          target.defenseTurns = target.actedThisRound ? duration : duration + 1;
          target.stats.defense = Math.max(
            Math.ceil(target.definition.base.defense * (actor.effectConfig.minimumStatRatio ?? .5)),
            Math.round(target.stats.defense * (1 - reduction))
          );
          actor.used = true;
          addLog(turn, side, actor, actor.ability.name, { damageBonus: abilityBonus, defenseReduction: reduction, duration: 2 });
        }
        if (!actor.used && actor.ability.type === 'slow') {
          const reduction = abilityValue(actor, actor.level);
          target.slowRestore = target.stats.speed;
          const duration = actor.effectConfig.speedReductionDuration ?? 2;
          target.slowTurns = target.actedThisRound ? duration : duration + 1;
          target.stats.speed = Math.max(
            Math.ceil(target.definition.base.speed * (actor.effectConfig.minimumStatRatio ?? .5)),
            Math.round(target.stats.speed * (1 - reduction))
          );
          actor.used = true;
          addLog(turn, side, actor, actor.ability.name, { speedReduction: reduction, duration: 2 });
        }
        if (!actor.used && actor.ability.type === 'stun') {
          const success = roll() < abilityValue(actor, actor.level) && !target.stunnedLast;
          actor.used = true;
          if (success) target.stun = true;
          addLog(turn, side, actor, actor.ability.name + (success ? ' — atordoamento aplicado' : ' — sem efeito'), { stunned: success });
        }

        addLog(turn, side, actor, 'ataque', {
          target: target.name,
          targetId: target.id,
          targetInstanceId: target.instanceId,
          damage: impactDamage,
          hpDamage: damage,
          critical,
          elementMultiplier: multiplier,
          targetHp: Math.round(target.hp),
          targetShield: Math.round(target.shield),
          ...(bleedApplied ? { bleed: bleedApplied } : {})
        });

        if (target.hp <= 0) {
          addLog(turn, enemySide, target, 'derrotado');
          active[enemySide]++;
          if (active[enemySide] < size) {
            const nextMonster = teams[enemySide][active[enemySide]];
            addLog(turn, enemySide, nextMonster, 'entrada');
          }
        }
        // A luta acaba no golpe que derruba o último adversário: quem o deu não cai depois por sangramento.
        if (active[enemySide] >= size) break;
        finishTurn(actor, side);
      }
    }

    const winner = active[0] >= size ? 1 : active[1] >= size ? 0 : null;
    return {
      id: 'MATCH-' + seed.toString(36) + '-' + Math.floor(roll() * 1e8).toString(36),
      seed,
      mode: input.mode,
      teams: teams.map(team => team.map(monster => ({
        id: monster.id,
        instanceId: monster.instanceId,
        ...(monster.variant ? { variant: monster.variant } : {}),
        name: monster.name,
        element: monster.element,
        level: monster.level,
        stage: monster.stage,
        cardIds: monster.cardIds,
        stats: { ...monster.stats },
        maxHp: monster.maxHp,
        remainingHp: Math.max(0, Math.round(monster.hp))
      }))),
      winner,
      turns: turn,
      log,
      randomDraws,
      rulesVersion: rules.rulesVersion,
      remaining: teams.map(team => team.map(monster => Math.max(0, Math.round(monster.hp))))
    };
  }

  // Batalhas gravadas antes de a vida ser inteira podem ter monstros vivos com "0" (era uma fração).
  // Devolve uma cópia para o replay: quem não foi derrotado mostra pelo menos 1. O resultado não muda.
  function visibleBattle(result) {
    const log = result.log || [];
    const is = (entry, side, id, instanceId) => entry.action === 'derrotado' && entry.side === side &&
      (instanceId && entry.instanceId ? entry.instanceId === instanceId : entry.monsterId === id);
    const fallsNow = (turn, ...who) => log.some(entry => entry.turn === turn && is(entry, ...who));
    const falls = (...who) => log.some(entry => is(entry, ...who));
    const left = (side, index, value) => {
      const monster = result.teams[side][index];
      return falls(side, monster.id, monster.instanceId) ? 0 : Math.max(1, value || 0);
    };
    return {
      ...result,
      log: log.map(entry => {
        if (entry.targetHp === 0 && !fallsNow(entry.turn, 1 - entry.side, entry.targetId, entry.targetInstanceId)) return { ...entry, targetHp: 1 };
        if (entry.hp === 0 && !fallsNow(entry.turn, entry.side, entry.monsterId, entry.instanceId)) return { ...entry, hp: 1 };
        return entry;
      }),
      teams: result.teams.map((team, side) => team.map((monster, index) => ({
        ...monster, remainingHp: left(side, index, monster.remainingHp ?? result.remaining?.[side]?.[index])
      }))),
      ...(result.remaining ? { remaining: result.remaining.map((team, side) => team.map((value, index) => left(side, index, value))) } : {})
    };
  }

  const api = { visibleBattle, evolutionStages, stageForLevel, nextStage, xpForNext, levelStats, statsWithCards, elementMultiplier, simulateBattle };
  root.MonCardsEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
