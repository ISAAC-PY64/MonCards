'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadServiceWorker() {
  const handlers = new Map();
  const deletedCaches = [];
  const calls = [];
  const self = {
    addEventListener: (type, handler) => handlers.set(type, handler),
    skipWaiting: () => {
      calls.push('skipWaiting');
      return Promise.resolve();
    },
    clients: {
      claim: () => {
        calls.push('claim');
        return Promise.resolve();
      }
    }
  };
  const caches = {
    open: () => Promise.resolve({ addAll: () => Promise.resolve() }),
    keys: () => Promise.resolve([
      'moncards-suite-v1.1.9',
      'moncards-battle-v6.0.2',
      'moncards-suite-v1.2.2'
    ]),
    delete: key => {
      deletedCaches.push(key);
      return Promise.resolve(true);
    }
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

  vm.runInNewContext(source, { self, caches, Promise, URL });
  return { handlers, deletedCaches, calls };
}

test('ativa imediatamente o service worker novo após pré-carregar os arquivos', async () => {
  const { handlers, calls } = loadServiceWorker();
  let installTask;

  handlers.get('install')({ waitUntil: task => { installTask = task; } });
  await installTask;

  assert.ok(calls.includes('skipWaiting'));
});

test('reivindica os clientes e remove apenas caches antigos do MonCards', async () => {
  const { handlers, deletedCaches, calls } = loadServiceWorker();
  let activationTask;

  handlers.get('activate')({ waitUntil: task => { activationTask = task; } });
  await activationTask;

  assert.deepEqual(deletedCaches, ['moncards-suite-v1.1.9']);
  assert.ok(calls.includes('claim'));
});
