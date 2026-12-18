(function (root) {
  'use strict';

  function distributeXP(monsters, amount, xpForNext) {
    let remaining = Math.max(0, Math.floor(amount));
    let cursor = 0;
    let awarded = 0;
    const levelUps = [];

    while (remaining > 0) {
      const eligible = monsters.filter(monster => monster.active && monster.level < 50);
      if (!eligible.length) break;
      const monster = eligible[cursor % eligible.length];
      monster.xp++;
      remaining--;
      awarded++;
      while (monster.level < 50 && monster.xp >= xpForNext(monster.level)) {
        monster.xp -= xpForNext(monster.level);
        monster.level++;
        levelUps.push({ instanceId: monster.instanceId, monsterId: monster.monsterId || monster.id, level: monster.level });
      }
      if (monster.level >= 50) monster.xp = 0;
      cursor++;
    }

    return { awarded, levelUps };
  }

  const api = { distributeXP };
  root.MonCardsProgression = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
