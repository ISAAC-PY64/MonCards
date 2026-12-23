(function (root) {
  'use strict';

  function generateModifiers() {
    if (root.MonCardsIdentity?.generateIndividualModifiers) {
      return root.MonCardsIdentity.generateIndividualModifiers();
    }
    const cryptoApi = root.crypto?.getRandomValues
      ? root.crypto
      : (typeof require === 'function' ? require('node:crypto').webcrypto : null);
    if (!cryptoApi) throw Error('A geração segura de atributos não está disponível.');
    function modifier() {
      const buffer = new Uint32Array(1);
      const ceiling = Math.floor(0x100000000 / 11) * 11;
      do { cryptoApi.getRandomValues(buffer); } while (buffer[0] >= ceiling);
      return (buffer[0] % 11 - 5) / 100;
    }
    return { hp: modifier(), attack: modifier(), defense: modifier(), speed: modifier() };
  }

  function buyEgg(state, type, catalog) {
    const egg = catalog.eggs[type];
    if (!egg) throw Error('Tipo de ovo desconhecido.');
    if (egg.purchasable === false || !Number.isSafeInteger(egg.price) || egg.price < 0) {
      throw Error('Este ovo não está à venda.');
    }
    if (!Number.isSafeInteger(state.profile.coins) || state.profile.coins < egg.price) {
      throw Error('Moedas insuficientes.');
    }
    state.profile.coins -= egg.price;
    state.eggs[type] = (state.eggs[type] || 0) + 1;
    return egg.price;
  }

  function drawSpecies(egg, monsters) {
    const entries = Object.entries(egg.weights);
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    if (!Number.isSafeInteger(total) || total < 1 ||
        entries.some(([speciesId, weight]) =>
          !monsters.some(monster => monster.id === speciesId) ||
          !Number.isSafeInteger(weight) || weight < 1)) {
      throw Error('A tabela de probabilidades do ovo está inválida.');
    }
    let draw = root.MonCardsIdentity.randomInt(total);
    for (const [speciesId, weight] of entries) {
      draw -= weight;
      if (draw < 0) return speciesId;
    }
    throw Error('Não foi possível sortear uma espécie do ovo.');
  }

  // Variações de carta (só estética). Uma espécie sem `variants` no catálogo tem uma única
  // variação implícita, '1'. Monstros antigos sem `variant` são da primeira variação.
  function variantsOf(definition) {
    const list = Array.isArray(definition?.variants)
      ? definition.variants.filter(item => item && typeof item.id === 'string' && item.id)
      : [];
    return list.length ? list : [{ id: '1' }];
  }

  function variantIdOf(definition, monster) {
    const list = variantsOf(definition);
    return list.some(item => item.id === monster?.variant) ? monster.variant : list[0].id;
  }

  // Sorteia uma variação que o jogador ainda não tem dessa espécie; quando já tem todas, qualquer uma.
  // Com uma só opção não consome aleatoriedade.
  function chooseVariant(monsters, definition, randomInt = root.MonCardsIdentity.randomInt) {
    const list = variantsOf(definition);
    const owned = new Set((monsters || [])
      .filter(monster => (monster.monsterId || monster.id) === definition.id)
      .map(monster => variantIdOf(definition, monster)));
    const missing = list.filter(item => !owned.has(item.id));
    const pool = missing.length ? missing : list;
    return pool.length === 1 ? pool[0].id : pool[randomInt(pool.length)].id;
  }

  function openEgg(state, type, catalog, createdAt = new Date().toISOString()) {
    const egg = catalog.eggs[type];
    if (!egg || !state.eggs[type]) throw Error('Você não possui este ovo.');
    if (state.pendingDiscovery) throw Error('Revele a descoberta pendente antes de abrir outro ovo.');

    const speciesId = drawSpecies(egg, catalog.monsters);
    const instanceId = root.MonCardsIdentity.createInstanceId();
    const duplicate = state.monsters.some(monster =>
      (monster.monsterId || monster.id) === speciesId);
    const policy = state.settings.duplicatePolicy || egg.duplicatePolicy;
    if (duplicate && !['keep', 'coins'].includes(policy)) {
      throw Error('A política de duplicatas está inválida.');
    }
    const duplicateConverted = duplicate && policy === 'coins';
    const definition = catalog.monsters.find(monster => monster.id === speciesId);
    const variant = duplicateConverted ? null : chooseVariant(state.monsters, definition);

    state.eggs[type]--;
    if (duplicateConverted) {
      if (!Number.isSafeInteger(egg.duplicateCoins) || egg.duplicateCoins < 0) {
        throw Error('Recompensa de duplicata inválida.');
      }
      state.profile.coins += egg.duplicateCoins;
    } else {
      state.monsters.push({
        id: speciesId,
        monsterId: speciesId,
        instanceId,
        variant,
        individualModifiers: generateModifiers(),
        level: 1,
        xp: 0,
        // Entra na equipe se houver vaga e a espécie ainda não estiver nela (a batalha não aceita
        // dois monstros da mesma espécie na equipe).
        active: state.monsters.filter(monster => monster.active).length < 3 &&
          !state.monsters.some(monster => monster.active && (monster.monsterId || monster.id) === speciesId),
        images: null,
        equipment: []
      });
    }

    state.discoveredSpecies = [...new Set([...(state.discoveredSpecies || []), speciesId])];
    const result = { speciesId, instanceId, createdAt, duplicateConverted, ...(variant ? { variant } : {}) };
    state.discoveryHistory = [result, ...(state.discoveryHistory || [])].slice(0, 500);
    state.pendingDiscovery = result;
    return result;
  }

  const api = { buyEgg, openEgg, variantsOf, variantIdOf, chooseVariant };
  root.MonCardsDiscovery = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
