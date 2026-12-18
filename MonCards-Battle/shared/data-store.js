(function (root) {
  'use strict';

  const SCHEMA_VERSION = 3;
  const STORAGE_KEY = 'moncards-battle';
  const HISTORY_LIMIT = 100;
  const LEGACY_SPECIES = {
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

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validateHistoryRecord(record) {
    if (!isObject(record)) return false;
    if (typeof record.id !== 'string' || record.id.length < 3) return false;
    if (!Number.isSafeInteger(record.seed)) return false;
    if (!Number.isSafeInteger(record.turns) || record.turns < 0) return false;
    if (!['normal', 'balanced'].includes(record.mode)) return false;
    if (![0, 1, null].includes(record.winner)) return false;
    if (!Array.isArray(record.teams) || record.teams.length !== 2) return false;
    if (!Array.isArray(record.log)) return false;
    if (!Array.isArray(record.randomDraws)) return false;
    if (!Array.isArray(record.remaining) || record.remaining.length !== 2) return false;
    if (!isObject(record.input) || !Array.isArray(record.input.teams) || record.input.teams.length !== 2) return false;
    if (!Array.isArray(record.playerInfo) || record.playerInfo.length !== 2) return false;
    if (typeof record.rulesVersion !== 'string') return false;
    return record.teams.every(team => Array.isArray(team) && team.every(monster =>
      isObject(monster) &&
      typeof monster.id === 'string' &&
      typeof monster.name === 'string' &&
      typeof monster.element === 'string' &&
      Number.isSafeInteger(monster.level) &&
      Array.isArray(monster.cardIds) &&
      Number.isSafeInteger(monster.maxHp)
    )) && record.log.every(event => isObject(event) &&
      Number.isSafeInteger(event.turn) &&
      [0, 1].includes(event.side) &&
      typeof event.action === 'string');
  }

  function migrateHistory(history) {
    if (!Array.isArray(history)) return [];
    const merged = [];
    const ids = new Set();
    for (const record of history) {
      if (validateHistoryRecord(record) && !ids.has(record.id)) {
        ids.add(record.id);
        merged.push(record);
      }
    }
    return merged.slice(0, HISTORY_LIMIT);
  }

  function migrateState(raw) {
    if (!isObject(raw)) {
      return { state: null, migrated: false, discardedCorruptData: true };
    }

    const isLegacy = !Number.isSafeInteger(raw.schemaVersion) || raw.schemaVersion < SCHEMA_VERSION;
    migrateSpeciesIds(raw);
    const state = {
      ...raw,
      schemaVersion: SCHEMA_VERSION,
      players: Array.isArray(raw.players) && raw.players.length === 2 ? raw.players : null,
      history: migrateHistory(raw.history),
      assets: isObject(raw.assets) ? raw.assets : {},
      betRegistry: isObject(raw.betRegistry) ? raw.betRegistry : { reserved: {}, usedProofIds: {}, usedAuthNonces: {} },
      handoff: isObject(raw.handoff) ? raw.handoff : null
    };

    if (!state.players) {
      state.players = [
        { name: 'Jogador 1', playerId: 'J1', ids: [], team: [], auth: null, confirmed: false },
        { name: 'Jogador 2', playerId: 'J2', ids: [], team: [], auth: null, confirmed: false }
      ];
    }
    if (typeof state.step !== 'string') state.step = 'home';
    if (!['normal', 'balanced'].includes(state.mode)) state.mode = 'normal';
    if (!isObject(state.last)) state.last = null;

    return { state, migrated: isLegacy, discardedCorruptData: state.history.length !== (Array.isArray(raw.history) ? raw.history.length : 0) };
  }

  function migrateSpeciesIds(value, visited = new Set()) {
    if (!value || typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index++) {
        const entry = value[index];
        if (typeof entry === 'string' && LEGACY_SPECIES[entry]) value[index] = LEGACY_SPECIES[entry];
        else migrateSpeciesIds(entry, visited);
      }
      return;
    }
    for (const key of Object.keys(value)) {
      const entry = value[key];
      if (typeof entry === 'string' && LEGACY_SPECIES[entry]) value[key] = LEGACY_SPECIES[entry];
      else migrateSpeciesIds(entry, visited);
    }
  }

  function mergeHistory(current, imported) {
    const validImported = migrateHistory(imported);
    const merged = [];
    const ids = new Set();
    for (const record of [...validImported, ...migrateHistory(current)]) {
      if (!ids.has(record.id)) {
        ids.add(record.id);
        merged.push(record);
      }
    }
    return merged.slice(0, HISTORY_LIMIT);
  }

  function createBackup(state) {
    const migrated = migrateState(state);
    return {
      format: 'moncards-battle-backup',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      state: migrated.state,
      history: migrated.state.history
    };
  }

  function validateBackup(backup) {
    if (!isObject(backup)) throw Error('O arquivo selecionado não é um backup.');
    if (backup.format !== 'moncards-battle-backup') throw Error('Formato de backup não reconhecido.');
    if (!Number.isSafeInteger(backup.schemaVersion)) throw Error('Versão do backup ausente ou inválida.');
    if (backup.schemaVersion > SCHEMA_VERSION) throw Error('Este backup foi criado por uma versão mais recente.');
    if (!isObject(backup.state)) throw Error('Os dados da partida estão corrompidos.');

    const migrated = migrateState(backup.state);
    if (!migrated.state) throw Error('Os dados restauráveis estão corrompidos.');
    return migrated.state;
  }

  function readState(storage, key = STORAGE_KEY) {
    try {
      const raw = storage.getItem(key);
      if (!raw) return { state: null, migrated: false, discardedCorruptData: false };
      const parsed = JSON.parse(raw);
      return migrateState(parsed);
    } catch (error) {
      return { state: null, migrated: false, discardedCorruptData: true, error };
    }
  }

  function writeState(storage, state, key = STORAGE_KEY) {
    const migrated = migrateState(state);
    storage.setItem(key, JSON.stringify(migrated.state));
    return migrated.state;
  }

  const api = {
    SCHEMA_VERSION,
    STORAGE_KEY,
    HISTORY_LIMIT,
    validateHistoryRecord,
    migrateHistory,
    migrateState,
    mergeHistory,
    createBackup,
    validateBackup,
    readState,
    writeState
  };

  root.MonCardsDataStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
