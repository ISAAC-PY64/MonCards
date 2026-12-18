'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadServiceWorker() {
  const handlers = new Map();
  const deletedCaches = [];
  const precachedRequests = [];
  const fetchedRequests = [];
  const self = {
    addEventListener: (type, handler) => handlers.set(type, handler),
    registration: { scope: 'https://example.test/MonCards-Battle/' }
  };
  const cache = {
    put: request => {
      precachedRequests.push(request);
      return Promise.resolve();
    }
  };
  const caches = {
    open: () => Promise.resolve(cache),
    keys: () => Promise.resolve([
      'moncards-suite-v1.2.3',
      'moncards-battle-v6.0.2',
      'moncards-battle-v6.0.3'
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
  return { handlers, deletedCaches, precachedRequests, fetchedRequests };
}

test('pré-carrega os arquivos ignorando o cache HTTP desatualizado', async () => {
  const { handlers, precachedRequests, fetchedRequests } = loadServiceWorker();
  let installTask;

  handlers.get('install')({ waitUntil: task => { installTask = task; } });
  await installTask;

  assert.ok(fetchedRequests.length > 0);
  assert.equal(precachedRequests.length, fetchedRequests.length);
  assert.ok(fetchedRequests.every(request => request.cache === 'reload'));
  assert.ok(fetchedRequests.some(request => request.url.endsWith('/battle-effects.css')));
});

test('remove apenas caches antigos do Battle e preserva caches do MonCards', async () => {
  const { handlers, deletedCaches } = loadServiceWorker();
  let activationTask;

  handlers.get('activate')({ waitUntil: task => { activationTask = task; } });
  await activationTask;

  assert.deepEqual(deletedCaches, ['moncards-battle-v6.0.2']);
});
