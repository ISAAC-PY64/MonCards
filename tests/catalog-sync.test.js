'use strict';

// A fonte canônica fica em shared/ e data/ na raiz. `npm run sync` copia para o site e
// para a Edge Function; este teste falha se alguma cópia estiver desatualizada.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
// Ignora CRLF/LF: no Windows o git pode reescrever as cópias com CRLF ao trocar de branch.
const readText = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const species = ['Ignis', 'Magmor', 'Aquilo', 'Nébulo', 'Sylvi', 'Bronti', 'Voltik', 'Zaptor', 'Terrak', 'Granito', 'Glacius', 'Cryon'];

test('cópias de shared/ e data/ são idênticas à fonte canônica (rode npm run sync)', async () => {
  const { targets, dataTargets } = await import('../scripts/sync-shared.mjs');
  for (const [dir, modules] of Object.entries(targets)) {
    for (const name of modules) {
      assert.equal(
        readText(path.join(root, dir, `${name}.js`)),
        readText(path.join(root, 'shared', `${name}.js`)),
        `${dir}/${name}.js diverge de shared/${name}.js`
      );
    }
  }
  for (const file of fs.readdirSync(path.join(root, 'data')).filter(name => name.endsWith('.json'))) {
    const canonical = readText(path.join(root, 'data', file));
    for (const dir of dataTargets) {
      assert.equal(readText(path.join(root, dir, file)), canonical, `${dir}/${file} diverge de data/${file}`);
    }
  }
});

test('o catálogo tem as 12 espécies com ilustração no site', () => {
  const ids = JSON.parse(fs.readFileSync(path.join(root, 'data', 'monsters.json'), 'utf8')).monsters.map(monster => monster.id);
  assert.deepEqual(ids, species);
  for (const id of species) assert.ok(fs.existsSync(path.join(root, 'MonCards', 'Assets', 'Monsters', `${id}.webp`)), id);
});
