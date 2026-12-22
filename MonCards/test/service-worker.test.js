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
  const precachedRequests = [];
  const fetchedRequests = [];
  const self = {
    addEventListener: (type, handler) => handlers.set(type, handler),
    registration: { scope: 'https://example.test/MonCards/' },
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
  const cache = {
    put: (request, response) => {
      precachedRequests.push(request);
      return Promise.resolve();
    }
  };
  const caches = {
    open: () => Promise.resolve(cache),
    keys: () => Promise.resolve([
      'moncards-suite-v1.1.9',
      'moncards-battle-v6.0.2',
      'moncards-suite-v1.2.2',
      'moncards-suite-v1.2.3',
      'moncards-suite-v1.2.4'
    ]),
    delete: key => {
      deletedCaches.push(key);
      return Promise.resolve(true);
    }
  };
  class Request {
    constructor(url, options) {
      this.url = String(url);
      this.cache = options.cache;
    }
  }
  const fetch = request => {
    fetchedRequests.push(request);
    return Promise.resolve({ ok: true, status: 200 });
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

  vm.runInNewContext(source, { self, caches, Promise, URL, Request, fetch });
  return { handlers, deletedCaches, calls, precachedRequests, fetchedRequests };
}

test('ativa imediatamente o service worker novo após pré-carregar os arquivos', async () => {
  const { handlers, calls, precachedRequests, fetchedRequests } = loadServiceWorker();
  let installTask;

  handlers.get('install')({ waitUntil: task => { installTask = task; } });
  await installTask;

  assert.ok(fetchedRequests.length > 0);
  assert.equal(precachedRequests.length, fetchedRequests.length);
  assert.ok(fetchedRequests.every(request => request.cache === 'reload'));
  assert.ok(fetchedRequests.some(request => request.url.endsWith('/style.css')));
  assert.ok(fetchedRequests.some(request => request.url.endsWith('/shared/study-rewards.js')));
  assert.ok(calls.includes('skipWaiting'));
});

test('reivindica os clientes e remove apenas caches antigos do MonCards', async () => {
  const { handlers, deletedCaches, calls } = loadServiceWorker();
  let activationTask;

  handlers.get('activate')({ waitUntil: task => { activationTask = task; } });
  await activationTask;

  assert.deepEqual(deletedCaches, [
    'moncards-suite-v1.1.9',
    'moncards-suite-v1.2.2',
    'moncards-suite-v1.2.3',
    'moncards-suite-v1.2.4'
  ]);
  assert.ok(calls.includes('claim'));
});
