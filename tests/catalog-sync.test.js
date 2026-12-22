'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const sharedData = ['monsters', 'cards', 'abilities', 'elements', 'combat_rules', 'battle_effects', 'protocol', 'version'];
const species = ['Ignis', 'Magmor', 'Aquilo', 'Nébulo', 'Sylvi', 'Bronti', 'Voltik', 'Zaptor', 'Terrak', 'Granito', 'Glacius', 'Cryon'];

test('aplicativos usam cópias idênticas dos catálogos de combate e protocolo', () => {
  for (const name of sharedData) {
    const canonical = JSON.parse(fs.readFileSync(path.join(root, 'data', `${name}.json`), 'utf8'));
    for (const app of ['MonCards', 'MonCards-Battle']) {
      const copy = JSON.parse(fs.readFileSync(path.join(root, app, 'data', `${name}.json`), 'utf8'));
      assert.deepEqual(copy, canonical, `${app}/data/${name}.json diverge da fonte canônica`);
    }
  }
  const ids = JSON.parse(fs.readFileSync(path.join(root, 'data', 'monsters.json'), 'utf8')).monsters.map(monster => monster.id);
  assert.deepEqual(ids, species);
  for (const app of ['MonCards', 'MonCards-Battle']) {
    assert.ok(fs.existsSync(path.join(root, app, 'Assets', 'Monsters', 'Ignis.webp')));
    assert.ok(fs.existsSync(path.join(root, app, 'Assets', 'Monsters', 'Nébulo.webp')));
  }
});

test('motor e protocolo de equipe são sincronizados entre os aplicativos', () => {
  const canonicalEngine = fs.readFileSync(path.join(root, 'shared', 'engine.js'), 'utf8');
  const transfer = fs.readFileSync(path.join(root, 'shared', 'team-transfer.js'), 'utf8');
  for (const app of ['MonCards', 'MonCards-Battle']) {
    assert.equal(fs.readFileSync(path.join(root, app, 'shared', 'engine.js'), 'utf8'), canonicalEngine);
    assert.equal(fs.readFileSync(path.join(root, app, 'shared', 'team-transfer.js'), 'utf8'), transfer);
  }
});

test('todo módulo compartilhado de um aplicativo é idêntico à fonte canônica em shared/', () => {
  for (const app of ['MonCards', 'MonCards-Battle']) {
    const dir = path.join(root, app, 'shared');
    for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.js'))) {
      const canonicalPath = path.join(root, 'shared', file);
      if (!fs.existsSync(canonicalPath)) continue;
      assert.equal(
        fs.readFileSync(path.join(dir, file), 'utf8'),
        fs.readFileSync(canonicalPath, 'utf8'),
        `${app}/shared/${file} diverge de shared/${file}`
      );
    }
  }
});
