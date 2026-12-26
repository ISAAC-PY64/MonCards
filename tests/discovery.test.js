'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
require('../shared/identity.js');
const discovery = require('../shared/discovery.js');
const catalogs = require('../data/monsters.json').monsters;

function state(settings = {}) {
  return {
    profile: { coins: 250 },
    monsters: [{ monsterId: 'Ignis', id: 'Ignis', instanceId: 'inst-' + 'a'.repeat(32), level: 1, xp: 0, active: true }],
    discoveredSpecies: ['Ignis'],
    eggs: { basic: 0 },
    discoveryHistory: [],
    pendingDiscovery: null,
    settings
  };
}

function oneSpeciesEgg(price = 100) {
  return {
    eggs: {
      basic: { price, weights: { Ignis: 1 } }
    },
    monsters: catalogs
  };
}

test('compra ovo, registra resultado antes da revelação e preserva o sorteio', () => {
  const data = state();
  const catalog = oneSpeciesEgg();
  assert.equal(discovery.buyEgg(data, 'basic', catalog), 100);
  assert.equal(data.eggs.basic, 1);
  assert.equal(data.profile.coins, 150);

  const opened = discovery.openEgg(data, 'basic', catalog, '2026-12-16T00:00:00.000Z');
  const persisted = JSON.parse(JSON.stringify(data));
  assert.equal(persisted.eggs.basic, 0);
  assert.equal(persisted.pendingDiscovery.speciesId, opened.speciesId);
  assert.equal(persisted.pendingDiscovery.instanceId, opened.instanceId);
  assert.equal(persisted.discoveryHistory.length, 1);
  assert.equal(persisted.monsters.length, 2);
  assert.match(opened.instanceId, /^inst-[a-f0-9]{32}$/);
});

test('o ovo sempre dá a carta repetida, mesmo em contas com a preferência antiga de moedas', () => {
  for (const settings of [{}, { duplicatePolicy: 'keep' }, { duplicatePolicy: 'coins' }]) {
    const data = state(settings);
    data.eggs.basic = 1;
    const opened = discovery.openEgg(data, 'basic', oneSpeciesEgg());
    assert.equal(data.monsters.length, 2);
    assert.equal(data.monsters[1].instanceId, opened.instanceId);
    assert.equal(data.monsters[1].active, false);
    assert.equal(data.profile.coins, 250);
  }
});

test('não permite comprar sem saldo nem abrir novamente antes de revelar', () => {
  const data = state();
  data.profile.coins = 0;
  assert.throws(() => discovery.buyEgg(data, 'basic', oneSpeciesEgg()), /Moedas insuficientes/);
  data.eggs.basic = 2;
  discovery.openEgg(data, 'basic', oneSpeciesEgg());
  assert.throws(() => discovery.openEgg(data, 'basic', oneSpeciesEgg()), /descoberta pendente/);
  assert.equal(data.eggs.basic, 1);
});
