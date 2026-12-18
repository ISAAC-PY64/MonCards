'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('new MonCards profiles start with 80 coins', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'MonCards', 'app.js'), 'utf8');
  const start = app.indexOf('function fresh()');
  const end = app.indexOf('\nfunction dbGet()', start);

  assert.notEqual(start, -1, 'fresh profile factory should exist');
  assert.notEqual(end, -1, 'fresh profile factory should have a clear boundary');

  const fresh = vm.runInNewContext(`${app.slice(start, end)}\nfresh`, {
    C: {
      discovery: {
        starterPool: ['Ignis'],
        eggs: { basic: { duplicatePolicy: 'keep' } }
      }
    },
    MonCardsIdentity: {
      randomInt: () => 0,
      createInstanceId: () => `inst-${'a'.repeat(32)}`,
      generateIndividualModifiers: () => ({})
    },
    today: () => '2026-12-18'
  });

  assert.equal(fresh().profile.coins, 80);
});
