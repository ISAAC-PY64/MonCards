(function (root) {
  'use strict';

  // Dá XP a um monstro só, subindo os níveis que couberem.
  function addXP(monster, amount, xpForNext, levelUps = []) {
    if (monster.level >= 50) return levelUps;
    monster.xp += Math.max(0, Math.floor(amount));
    while (monster.level < 50 && monster.xp >= xpForNext(monster.level)) {
      monster.xp -= xpForNext(monster.level);
      monster.level++;
      levelUps.push({ instanceId: monster.instanceId, monsterId: monster.monsterId || monster.id, level: monster.level });
    }
    if (monster.level >= 50) monster.xp = 0;
    return levelUps;
  }

  // XP total que um monstro já acumulou (todos os níveis + o XP do nível atual).
  function totalXP(monster, xpForNext) {
    let total = Math.max(0, Math.floor(Number(monster.xp) || 0));
    for (let level = 1; level < Math.min(50, monster.level); level++) total += xpForNext(level);
    return total;
  }

  // Cada monstro ativo abaixo do nível máximo recebe o XP INTEIRO (o XP não é dividido).
  // `awarded` é o XP ganho pelo jogador (0 se nenhum monstro ativo pode receber).
  function distributeXP(monsters, amount, xpForNext) {
    const total = Math.max(0, Math.floor(amount));
    const eligible = monsters.filter(monster => monster.active && monster.level < 50);
    const levelUps = [];
    if (!total || !eligible.length) return { awarded: 0, levelUps };

    for (const monster of eligible) addXP(monster, total, xpForNext, levelUps);
    return { awarded: total, levelUps };
  }

  const api = { distributeXP, addXP, totalXP };
  root.MonCardsProgression = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
