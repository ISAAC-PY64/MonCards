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
// Espécies em espera, ainda sem arte (o Templário só pode ser obtido após 7 dias de sequência).
// Tire daqui assim que a arte chegar.
const AWAITING_ART = ['Templário'];
const species = ['Ignis', 'Magmor', 'Aquilo', 'Nébulo', 'Sylvi', 'Bronti', 'Voltik', 'Zaptor', 'Terrak', 'Granito', 'Glacius', 'Cryon', 'Polektor', 'Templário'];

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

test('o catálogo tem as espécies esperadas, todas com ilustração no site', () => {
  const ids = JSON.parse(fs.readFileSync(path.join(root, 'data', 'monsters.json'), 'utf8')).monsters.map(monster => monster.id);
  assert.deepEqual(ids, species);
  for (const id of species.filter(id => !AWAITING_ART.includes(id))) assert.ok(fs.existsSync(path.join(root, 'MonCards', 'Assets', 'Monsters', `${id}.webp`)), id);
});

test('todas as imagens do catálogo (estágios e variações de carta) existem e entram no cache do site', () => {
  const sw = fs.readFileSync(path.join(root, 'MonCards', 'sw.js'), 'utf8');
  const monsters = JSON.parse(fs.readFileSync(path.join(root, 'data', 'monsters.json'), 'utf8')).monsters;
  const checkImages = (images, label) => {
    if (images === undefined) return;
    assert.equal(typeof images, 'object', `${label}: imagens por estágio`);
    for (const [stage, file] of Object.entries(images)) {
      assert.ok(['inicial', 'jovem', 'adulto'].includes(stage), `${label}: estágio ${stage}`);
      assert.ok(fs.existsSync(path.join(root, 'MonCards', 'Assets', file)), `${label}: ${file} não existe`);
      assert.ok(sw.includes(`'./Assets/${file}'`), `${label}: ${file} fora do FILES do sw.js`);
    }
  };
  for (const monster of monsters) {
    checkImages(monster.images, monster.id);
    if (monster.variants === undefined) continue;
    assert.ok(Array.isArray(monster.variants) && monster.variants.length > 0, `${monster.id}: variants`);
    const ids = monster.variants.map(variant => variant.id);
    assert.equal(new Set(ids).size, ids.length, `${monster.id}: variações repetidas`);
    for (const variant of monster.variants) {
      const label = `${monster.id} variação ${variant.id}`;
      assert.match(variant.id, /^[a-z0-9-]{1,32}$/i, label);
      if (variant.name !== undefined) assert.equal(typeof variant.name, 'string', label);
      assert.equal(typeof variant.description, 'string', `${label}: descrição`);
      assert.ok(variant.fit === undefined || ['cover', 'contain'].includes(variant.fit), `${label}: fit`);
      checkImages(variant.card, `${label} (carta)`);
      checkImages(variant.battle, `${label} (batalha)`);
    }
  }
});
