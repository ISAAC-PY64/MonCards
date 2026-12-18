(function (root) {
  'use strict';

  const legacySpecies = {
    'MON-001': 'Ignis',
    'MON-002': 'Magmor',
    'MON-003': 'Aquilo',
    'MON-004': 'Nébulo',
    'MON-005': 'Sylvi',
    'MON-006': 'Bronti',
    'MON-007': 'Voltik',
    'MON-008': 'Zaptor',
    'MON-009': 'Terrak',
    'MON-010': 'Granito',
    'MON-011': 'Glacius',
    'MON-012': 'Cryon'
  };

  function cryptoApi() {
    if (root.crypto && root.crypto.getRandomValues) return root.crypto;
    if (typeof require === 'function') return require('node:crypto').webcrypto;
    throw Error('A geração segura de identificadores não está disponível.');
  }

  function speciesId(value) {
    return legacySpecies[value] || value;
  }

  function createInstanceId() {
    const bytes = cryptoApi().getRandomValues(new Uint8Array(16));
    return 'inst-' + Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  }

  function randomInt(max) {
    if (!Number.isSafeInteger(max) || max < 1) throw Error('Limite aleatório inválido.');
    const crypto = cryptoApi();
    const ceiling = Math.floor(0x100000000 / max) * max;
    const buffer = new Uint32Array(1);
    do {
      crypto.getRandomValues(buffer);
    } while (buffer[0] >= ceiling);
    return buffer[0] % max;
  }

  function roundTwo(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function validateIndividualModifiers(modifiers) {
    if (!modifiers || typeof modifiers !== 'object') return false;
    for (const key of ['hp', 'attack', 'defense', 'speed']) {
      if (!Number.isFinite(modifiers[key]) || modifiers[key] < -0.05 || modifiers[key] > 0.05) return false;
      if (roundTwo(modifiers[key]) !== modifiers[key]) return false;
    }
    return true;
  }

  function generateIndividualModifiers() {
    function modifier() {
      return roundTwo((randomInt(1001) - 500) / 10000);
    }
    return {
      hp: modifier(),
      attack: modifier(),
      defense: modifier(),
      speed: modifier()
    };
  }

  function migrateMonCardsSave(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw Error('Os dados locais do perfil estão corrompidos.');
    }

    const state = raw;
    if (!Array.isArray(state.monsters)) state.monsters = [];
    if (!state.profile || typeof state.profile !== 'object') state.profile = {};
    if (typeof state.profile.id !== 'string' || !state.profile.id.trim()) {
      state.profile.id = 'profile-' + createInstanceId().slice(5);
    }
    for (const monster of state.monsters) {
      if (!monster || typeof monster !== 'object') continue;
      const id = speciesId(monster.monsterId || monster.id);
      monster.id = id;
      monster.monsterId = id;
      if (typeof monster.instanceId !== 'string' || !/^inst-[a-f0-9]{32}$/i.test(monster.instanceId)) {
        monster.instanceId = createInstanceId();
      }
      if (!validateIndividualModifiers(monster.individualModifiers)) {
        monster.individualModifiers = generateIndividualModifiers();
      }
    }

    const visited = new Set();
    function migrateHistory(value) {
      if (!value || typeof value !== 'object' || visited.has(value)) return;
      visited.add(value);
      if (Array.isArray(value)) {
        value.forEach(migrateHistory);
        return;
      }
      for (const key of Object.keys(value)) {
        if (['id', 'monsterId', 'targetId'].includes(key) && typeof value[key] === 'string') {
          value[key] = speciesId(value[key]);
        } else {
          migrateHistory(value[key]);
        }
      }
    }
    migrateHistory(state.battleHistory || []);
    state.schema = 'moncards-save-3';
    state.discoveredSpecies = Array.isArray(state.discoveredSpecies)
      ? [...new Set(state.discoveredSpecies.map(speciesId))]
      : [...new Set(state.monsters.map(monster => monster.monsterId))];
    state.eggs = state.eggs && typeof state.eggs === 'object' ? state.eggs : {};
    state.discoveryHistory = Array.isArray(state.discoveryHistory) ? state.discoveryHistory : [];
    state.pendingDiscovery = state.pendingDiscovery || null;
    return state;
  }

  const api = {
    legacySpecies,
    speciesId,
    createInstanceId,
    randomInt,
    roundTwo,
    validateIndividualModifiers,
    generateIndividualModifiers,
    migrateMonCardsSave
  };
  root.MonCardsIdentity = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
