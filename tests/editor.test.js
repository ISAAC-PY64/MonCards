// O editor do mundo (npm run editor): o arquivo de ajustes que vai para o site e a conferência antes de gravar.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const read = path => readFileSync(join(root, path), 'utf8');
const json = path => JSON.parse(read(path));
const copy = value => JSON.parse(JSON.stringify(value));
const adjustments = () => { const window = {}; new Function('window', read('MonCards2/mundo/ajustes.js'))(window); return window.AJUSTES; };
const checker = () => import('../scripts/editor/confere.mjs');

test('os ajustes, os monstros e as falas que estão no projeto passam na conferência do editor', async () => {
  const { problemas } = await checker(), monsters = json('MonCards2/data/monsters.json');
  assert.equal(problemas('ajustes', adjustments(), monsters), null);
  assert.equal(problemas('monstros', monsters, monsters), null);
  assert.equal(problemas('jornada', json('MonCards2/data/jornada.json'), monsters), null);
});

test('o editor recusa o que estragaria o jogo', async () => {
  const { problemas } = await checker(), monsters = json('MonCards2/data/monsters.json'), change = edit => { const c = copy(monsters); edit(c.monsters); return problemas('monstros', c, monsters); };
  assert.ok(change(list => list.pop()));
  assert.ok(change(list => { list[0].id = 'Outro'; }));
  assert.ok(change(list => { list[0].name = ' '; }));
  assert.ok(change(list => { list[0].base.attack = 1000; }));
  assert.ok(change(list => { list[0].element = 'Água'; list[0].cardRarity = 'Lendário'; }));
  assert.equal(change(list => { list[0].name = 'Fogaréu'; list[0].base.attack += 1; }), null);
  assert.ok(problemas('ajustes', { pessoas: { Lina: { cores: [{ de: '#fff', para: 'red' }] } } }, monsters));
  assert.ok(problemas('ajustes', { jornada: { 0: { novos: [{ id: 'novo:1', tipo: 'casa', x: 1e9, z: 0 }] } } }, monsters));
  assert.ok(problemas('jornada', { places: {}, regions: {}, people: { lina: [''] } }, monsters));
});

test('as páginas em 3D leem os ajustes antes de desenhar, e o editor não faz parte do site', () => {
  for (const page of ['index', 'santuario', 'treino', 'escolha']) {
    const html = read(`MonCards2/mundo/${page}.html`), at = file => html.indexOf(`"${file}?v=`);
    assert.ok(at('ajustes.js') > 0 && at('ajustes.js') < at('ajustar.js') && at('ajustar.js') < at('gente3d.js'), page);
    assert.doesNotMatch(html, /EDITOR|editor\/dentro/);
  }
  assert.match(read('MonCards2/mundo/index.html'), /src\/8ajustes\.js\?v=\d+"[\s\S]*src\/9jogo\.js/);
});
