(function (root) {
  'use strict';

  const PROTOCOL = 'MONCARDS-TEAM-1';
  const FORMAT_VERSION = 2;
  const CODE_PREFIX = 'MCT1-';
  const MAX_CODE_LENGTH = 16384;
  const INSTANCE_ID = /^inst-[a-f0-9]{32}$/i;

  function cryptoApi() {
    if (root.crypto && root.crypto.subtle) return root.crypto;
    if (typeof require === 'function') return require('node:crypto').webcrypto;
    throw Error('SHA-256 não está disponível neste dispositivo.');
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validateModifiers(modifiers) {
    if (!isObject(modifiers)) throw Error('Modificadores individuais ausentes.');
    for (const key of ['hp', 'attack', 'defense', 'speed']) {
      if (!Number.isFinite(modifiers[key]) || modifiers[key] < -0.05 || modifiers[key] > 0.05) throw Error('Modificador individual inválido: ' + key);
      if (Math.round(modifiers[key] * 100) / 100 !== modifiers[key]) throw Error('Modificador individual com precisão inválida: ' + key);
    }
    return { hp: modifiers.hp, attack: modifiers.attack, defense: modifiers.defense, speed: modifiers.speed };
  }

  async function checksum(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const hash = await cryptoApi().subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function encodeCodePayload(value) {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const encoded = typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
    return encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function decodeCodePayload(value) {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
    let bytes;
    if (typeof atob === 'function') {
      const binary = atob(padded);
      bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    } else {
      bytes = new Uint8Array(Buffer.from(padded, 'base64'));
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  function validateMembers(team, catalogs, allowLegacyModifiers = false) {
    if (!Array.isArray(team) || team.length !== 3) throw Error('A equipe deve conter exatamente três exemplares.');
    const instanceIds = new Set();
    const speciesIds = new Set();
    const prepared = team.map(member => {
      if (!isObject(member)) throw Error('Exemplar de equipe inválido.');
      if (typeof member.instanceId !== 'string' || !INSTANCE_ID.test(member.instanceId)) {
        throw Error('Identificador de exemplar inválido.');
      }
      if (instanceIds.has(member.instanceId)) throw Error('A equipe contém exemplares duplicados.');
      instanceIds.add(member.instanceId);

      const definition = catalogs.monsters.find(monster => monster.id === member.monsterId);
      if (!definition) throw Error('Espécie não encontrada no catálogo: ' + member.monsterId);
      if (speciesIds.has(member.monsterId)) throw Error('A equipe não pode repetir a mesma espécie.');
      speciesIds.add(member.monsterId);

      if (!Number.isSafeInteger(member.level) || member.level < 1 || member.level > 50) {
        throw Error('Nível inválido para ' + definition.name);
      }
      if (!Number.isSafeInteger(member.xp) || member.xp < 0 ||
          (member.level < 50 && member.xp >= catalogs.xpForNext(member.level)) ||
          (member.level === 50 && member.xp !== 0)) {
        throw Error('XP inválido para ' + definition.name);
      }
      if (!Array.isArray(member.cardIds) || member.cardIds.some(id => typeof id !== 'string')) {
        throw Error('Lista de cartas inválida para ' + definition.name);
      }
      if (new Set(member.cardIds).size !== member.cardIds.length) {
        throw Error('A equipe contém cartas repetidas em ' + definition.name);
      }
      const slots = member.level >= 30 ? 3 : member.level >= 15 ? 2 : member.level >= 5 ? 1 : 0;
      if (member.cardIds.length > slots) throw Error(definition.name + ' excede os slots desbloqueados.');
      for (const cardId of member.cardIds) {
        const card = catalogs.cards.find(item => item.id === cardId);
        if (!card) throw Error('Carta não encontrada: ' + cardId);
        if (card.compatibility !== 'universal' && card.compatibility !== definition.element) {
          throw Error('Carta incompatível com ' + definition.name + ': ' + cardId);
        }
      }
      let individualModifiers;
      if (member.individualModifiers === undefined && allowLegacyModifiers) {
        individualModifiers = { hp: 0, attack: 0, defense: 0, speed: 0 };
      } else {
        individualModifiers = validateModifiers(member.individualModifiers);
      }
      return {
        instanceId: member.instanceId,
        monsterId: member.monsterId,
        level: member.level,
        xp: member.xp,
        individualModifiers,
        cardIds: [...member.cardIds]
      };
    });
    return prepared;
  }

  async function createTeamPackage(team, profileId, catalogVersion, catalogs, exportedAt = new Date().toISOString()) {
    if (typeof profileId !== 'string' || !profileId.trim()) throw Error('Identificador de perfil ausente.');
    const payload = {
      protocol: PROTOCOL,
      formatVersion: FORMAT_VERSION,
      catalogVersion,
      profileId,
      exportedAt,
      team: validateMembers(team, catalogs)
    };
    return { ...payload, checksum: await checksum(payload) };
  }

  async function createTeamCode(team, profileId, catalogVersion, catalogs, exportedAt) {
    const teamPackage = await createTeamPackage(team, profileId, catalogVersion, catalogs, exportedAt);
    return CODE_PREFIX + encodeCodePayload(JSON.stringify(teamPackage));
  }

  async function validateTeamPackage(value, catalogs, expectedCatalogVersion) {
    if (!isObject(value)) throw Error('Pacote de equipe inválido.');
    if (value.protocol !== PROTOCOL) throw Error('Protocolo de equipe não reconhecido.');
    if (![1, FORMAT_VERSION].includes(value.formatVersion)) throw Error('Versão do formato de equipe não suportada.');
    if (value.catalogVersion !== expectedCatalogVersion) throw Error('Versão do catálogo incompatível.');
    if (typeof value.profileId !== 'string' || !value.profileId.trim()) throw Error('Perfil de origem ausente.');
    if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) {
      throw Error('Data de exportação inválida.');
    }
    if (typeof value.checksum !== 'string' || !/^[a-f0-9]{64}$/i.test(value.checksum)) {
      throw Error('Checksum do pacote inválido.');
    }
    const prepared = validateMembers(value.team, catalogs, value.formatVersion === 1);
    const teamForChecksum = value.formatVersion === 1
      ? prepared.map(({ individualModifiers, ...member }) => member)
      : prepared;
    const payload = {
      protocol: value.protocol,
      formatVersion: value.formatVersion,
      catalogVersion: value.catalogVersion,
      profileId: value.profileId,
      exportedAt: value.exportedAt,
      team: teamForChecksum
    };
    if (await checksum(payload) !== value.checksum.toLowerCase()) {
      throw Error('Checksum do pacote não confere.');
    }
    return { ...payload, checksum: value.checksum.toLowerCase() };
  }

  async function validateTeamCode(code, catalogs, expectedCatalogVersion) {
    if (typeof code !== 'string' || code.length > MAX_CODE_LENGTH) {
      throw Error('Código de equipe inválido ou muito longo.');
    }
    const trimmed = code.trim();
    if (!trimmed.startsWith(CODE_PREFIX)) throw Error('Esse texto não parece um código de equipe MonCards.');
    const encoded = trimmed.slice(CODE_PREFIX.length);
    if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) throw Error('Código de equipe danificado.');
    let teamPackage;
    try {
      teamPackage = JSON.parse(decodeCodePayload(encoded));
    } catch {
      throw Error('Código de equipe inválido ou corrompido.');
    }
    return validateTeamPackage(teamPackage, catalogs, expectedCatalogVersion);
  }

  const api = {
    PROTOCOL,
    FORMAT_VERSION,
    CODE_PREFIX,
    checksum,
    validateMembers,
    createTeamPackage,
    validateTeamPackage,
    createTeamCode,
    validateTeamCode
  };
  root.MonCardsTeamTransfer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
