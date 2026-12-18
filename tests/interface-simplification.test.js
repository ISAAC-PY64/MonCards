'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('configurações não exibem parâmetros de equilíbrio ou imagens locais', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'MonCards', 'app.js'), 'utf8');
  assert.doesNotMatch(app, /Economia configurável|Parâmetros dos baús|Imagens locais|saveImage/);
  assert.match(app, /Preparar aposta/);
  assert.match(app, /Confirmar resultado/);
});
