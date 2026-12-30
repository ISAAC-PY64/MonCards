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

// ---------- versões ----------
const { mkdtempSync, mkdirSync, copyFileSync, existsSync, readdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
async function sandbox() {
  const { abrirVersoes, FILES } = await import('../scripts/editor/versoes.mjs'), dir = mkdtempSync(join(tmpdir(), 'moncards-editor-'));
  for (const file of Object.values(FILES)) { mkdirSync(join(dir, file, '..'), { recursive: true }); copyFileSync(join(root, file), join(dir, file)); }
  mkdirSync(join(dir, 'scripts/editor'), { recursive: true });
  const versions = abrirVersoes(dir, { depoisDeUsar: async () => {} }); await versions.comecar();
  return { dir, versions, game: part => readFileSync(join(dir, FILES[part]), 'utf8') };
}

test('salvar cria uma versão e não muda o jogo; só "usar" muda, e a Original sempre volta', async () => {
  const { versions, game } = await sandbox(), before = ['ajustes', 'monstros', 'jornada'].map(game), data = await versions.montar('original');
  data.monstros.monsters[0].name = 'Fogaréu'; data.ajustes.monstros = { Ignis: { tam: 1.2 }, Criado1: { tam: 1.1 } };
  const saved = await versions.salvar({ id: null, nome: 'Teste', dados: data, imagens: {} });
  assert.ok(saved.ok, saved.error);
  assert.deepEqual(['ajustes', 'monstros', 'jornada'].map(game), before);
  assert.ok((await versions.usar({ id: saved.id })).ok);
  assert.match(game('monstros'), /Fogaréu/); assert.match(game('ajustes'), /Ignis/);
  assert.doesNotMatch(game('ajustes'), /Criado1/, 'monstro criado no editor não entra no jogo sozinho');
  assert.ok((await versions.usar({ id: 'original' })).ok);
  assert.equal(game('monstros'), before[1]); assert.equal(game('jornada'), before[2]); assert.doesNotMatch(game('ajustes'), /Ignis/);
});

test('a Original não pode ser apagada, alterada nem renomeada, e a versão do jogo não se apaga', async () => {
  const { versions, dir } = await sandbox(), file = join(dir, 'scripts/editor/versoes/original.json'), before = readFileSync(file, 'utf8'), data = await versions.montar('original');
  for (const r of [await versions.apagar({ id: 'original' }), await versions.salvar({ id: 'original', nome: 'x', dados: data }), await versions.renomear({ id: 'original', nome: 'x' })]) assert.equal(r.ok, false);
  assert.equal(readFileSync(file, 'utf8'), before);
  const { id } = await versions.salvar({ id: null, nome: 'A', dados: data }); await versions.usar({ id }); assert.equal((await versions.apagar({ id })).ok, false);
  await versions.usar({ id: 'original' }); assert.ok((await versions.apagar({ id })).ok);
  assert.ok(readdirSync(join(dir, 'backups/editor')).some(n => n.startsWith(`versao-${id}-`)), 'fica uma cópia');
});

// ---------- construtor de monstros ----------
test('o escultor transforma a receita de exemplo em uma escultura que o jogo abre', async () => {
  const { conferir, esculpir } = await import('../scripts/editor/escultor.mjs'), { receita, erros } = conferir(json('scripts/editor/criar-exemplo.json'));
  assert.deepEqual(erros, []);
  const { escultura: e, textura: t } = esculpir(receita, { malha: 0.6 }), size = (s, bytes) => Buffer.from(s, 'base64').length / bytes;
  for (const m of [e.m, e.c]) {
    assert.ok(m.n > 50 && m.n < 65536); assert.equal(size(m.p, 2), m.n * 3); assert.equal(size(m.u, 2), m.n * 2); assert.equal(size(m.b, 1), m.n * 4);
    const w = Buffer.from(m.w, 'base64'), f = new Uint16Array(new Uint8Array(Buffer.from(m.f, 'base64')).buffer);
    for (let i = 0; i < m.n; i++) assert.equal(w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3], 255);
    assert.ok(f.every(i => i < m.n));
  }
  const names = e.ossos.map(o => o[0]); for (const [name, parent] of e.ossos) assert.ok(parent === null || names.indexOf(parent) < names.indexOf(name), name);
  assert.ok(names.includes('cFD') && names.includes('asaD')); assert.ok(e.medidas.topo > 1.5 && Math.abs(e.medidas.base) < 0.05); assert.equal(t.pontos.length, t.largura * t.altura * 4);
});

test('a receita errada é recusada com o motivo, e as mudanças valem peça por peça', async () => {
  const { conferir, remendar } = await import('../scripts/editor/escultor.mjs'), base = json('scripts/editor/criar-exemplo.json');
  for (const edit of [q => { delete q.ossos.cabeca; }, q => { q.volumes[0].cor = 'nada'; }, q => { q.volumes[0].f = 'eval'; }, q => { q.volumes[0].osso = 'x'; }, q => { q.cores.pele.cor = 'red'; }, q => { q.volumes[0].c = [1, 2]; }, q => { q.volumes = []; }]) { const q = copy(base); edit(q); assert.ok(conferir(q).erros.length); }
  assert.ok(conferir(null).erros.length); assert.ok(conferir([]).erros.length);
  const id = base.volumes[0].id, { receita, sumiu } = remendar(base, { mudar: { volumes: { [id]: { k: 0.2 }, naoTem: { k: 1 } } }, tirar: [base.olhos[0].id], somar: { volumes: [{ id: 'novo', depois: id, f: 'bola', c: [0, 1, 0], r: 0.1, osso: 'corpo', cor: 'pele' }] } });
  assert.equal(receita.volumes[0].k, 0.2); assert.deepEqual(receita.volumes[0].c, base.volumes[0].c); assert.equal(receita.volumes[1].id, 'novo'); assert.equal(receita.olhos.length, 0); assert.deepEqual(sumiu, ['naoTem']);
});

test('uma criação passa por estudo, perguntas, escultura e pedido, com o Claude trocado por um de mentira', async () => {
  const { abrirCriacoes } = await import('../scripts/editor/criacoes.mjs'), dir = mkdtempSync(join(tmpdir(), 'moncards-criar-')), said = [], example = read('scripts/editor/criar-exemplo.json');
  const answers = ['{"resumo":"r","descricao":["a","b"],"perguntas":[{"pergunta":"Tem cauda?","opcoes":["Sim","Não"],"palpite":"Sim"}]}', 'isto não é json', example, `{"notas":"maior","mudar":{"volumes":{"${JSON.parse(example).volumes[0].id}":{"k":0.1}}}}`];
  const made = abrirCriacoes(dir, { conversa: () => ({ viva: () => true, fechar() {}, dizer: async (text, images) => { said.push([text, images.length]); return answers.shift(); } }) }), { acoes: a } = made;
  const wait = async data => { const { trabalho } = await a['criar-pensar'](data); for (;;) { const s = made.andamento(trabalho); if (s.fim) return s; await new Promise(r => setTimeout(r, 5)); } }, image = 'data:image/png;base64,AAAA';
  await assert.rejects(a['criar-nova']({ nome: 'x', imagens: ['http://fora/x.png'] }));
  const { id } = await a['criar-nova']({ nome: 'Bicho', imagens: [image] }); let s = await wait({ id, tipo: 'estudar' });
  assert.equal(s.resultado.info.perguntas.length, 1); await a['criar-responder']({ id, respostas: [{ pergunta: 'Tem cauda?', resposta: 'Não' }] });
  s = await wait({ id, tipo: 'criar' }); assert.equal(s.erro, undefined); assert.equal(s.resultado.n, 1); assert.ok(said.some(([t]) => /Tem cauda\? → Não/.test(t)));
  s = await wait({ id, tipo: 'pedido', pedido: 'maior', fotos: [image] }); assert.equal(s.resultado.info.atual, 2);
  assert.equal((await a['criar-etapa']({ id, n: 1 })).info.atual, 1);
  await assert.rejects(a['criar-apagar']({ id: '../x' })); await a['criar-apagar']({ id }); assert.equal((await made.listar()).length, 0); assert.ok(readdirSync(join(dir, 'backups/editor')).length === 1);
});

test('uma receita com erro fica guardada como rascunho, e a próxima tentativa continua dela', async () => {
  const { abrirCriacoes } = await import('../scripts/editor/criacoes.mjs'), dir = mkdtempSync(join(tmpdir(), 'moncards-rascunho-')), said = [], bad = json('scripts/editor/criar-exemplo.json'), [name] = Object.keys(bad.cores), color = bad.cores[name]; delete bad.cores[name]; let limit = true;
  const conversa = () => { let n = 0; return { viva: () => true, fechar() {}, async dizer(t) { said.push(t); if (!limit) return JSON.stringify({ mudar: { cores: { [name]: color } } }); if (n++) throw Object.assign(new Error('O limite acabou.'), { amigavel: true }); return JSON.stringify(bad); } }; };
  const made = abrirCriacoes(dir, { conversa }), wait = async data => { const { trabalho } = await made.acoes['criar-pensar'](data); for (;;) { const s = made.andamento(trabalho); if (s.fim) return s; await new Promise(r => setTimeout(r, 5)); } };
  const { id } = await made.acoes['criar-nova']({ nome: 'Bicho', imagens: ['data:image/png;base64,AAAA'] }); assert.equal((await wait({ id, tipo: 'criar' })).erro, 'O limite acabou.');
  limit = false; const s = await wait({ id, tipo: 'criar' }); assert.equal(s.erro, undefined); assert.equal(s.resultado.n, 1); assert.match(said.at(-1), /rascunho/);
});

test('dá para levar ao jogo só o que se escolhe de uma versão, e devolver só uma coisa ao original', async () => {
  const { dir, versions } = await sandbox();
  const data = await versions.montar('original'), mine = await versions.montar('original'); data.ajustes.monstros = { Glacius: { tam: 1.1 }, Bronti: { tam: 1.2 }, Criado1: { tam: 1.1 } }; data.ajustes.jornada = { 0: { mexidos: {}, novos: [{ id: 'novo:1', tipo: 'poste', x: 1, z: -20, giro: 0, esc: 1, s: 7 }] } }; data.monstros.monsters[0].base.hp += 1;
  mine.ajustes.jornada = { 0: { mexidos: {}, novos: [{ id: 'novo:1', tipo: 'banco', x: 2, z: -30, giro: 0, esc: 1, s: 8 }] } };
  const a = (await versions.salvar({ id: null, nome: 'A', dados: data })).id, b = (await versions.salvar({ id: null, nome: 'B', dados: mine })).id;
  const list = async id => (await versions.itens({ id })).itens, pick = (l, ...p) => l.find(i => p.every((x, n) => String(i.partes[n]) === x)).k;
  const items = await list(a); assert.deepEqual(items.map(i => i.partes[0]).sort(), ['dados', 'novo', 'visual', 'visual']);
  let r = await versions.usar({ id: a, itens: [pick(items, 'visual', 'Bronti'), pick(items, 'novo')] }); assert.ok(r.ok); assert.equal(r.noJogo, '');
  let now = await versions.montar('original'); const adjustments = async () => (await import('../scripts/editor/versoes.mjs')).lerAjustes(readFileSync(join(dir, 'MonCards2/mundo/ajustes.js'), 'utf8'));
  assert.deepEqual(Object.keys((await adjustments()).monstros), ['Bronti']); assert.equal(now.monstros.monsters[0].base.hp, data.monstros.monsters[0].base.hp - 1);
  // Itens de versões diferentes convivem, mesmo com o mesmo número.
  await versions.usar({ id: b, itens: [pick(await list(b), 'novo', '0', 'banco')] }); const news = (await adjustments()).jornada[0].novos; assert.deepEqual(news.map(n => n.tipo).sort(), ['banco', 'poste']); assert.equal(new Set(news.map(n => n.id)).size, 2);
  // A Original devolve só o que se escolhe.
  const back = await list('original'); assert.ok(back.every(i => i.volta)); await versions.usar({ id: 'original', itens: [pick(back, 'visual', 'Bronti')] }); assert.deepEqual((await adjustments()).monstros, {}); assert.equal((await adjustments()).jornada[0].novos.length, 2);
  assert.equal((await versions.usar({ id: a, itens: ['["visual","Outro"]'] })).ok, false); assert.equal((await versions.usar({ id: a, itens: [] })).ok, false);
  r = await versions.usar({ id: 'original', itens: (await list('original')).map(i => i.k) }); assert.equal(r.noJogo, 'original'); assert.deepEqual(await list('original'), []);
});

// Os arquivos de uma página em 3D dividem os mesmos nomes: um repetido derruba o arquivo inteiro, só naquela página.
test('nenhuma página em 3D declara o mesmo nome em dois arquivos', () => {
  const { Script } = require('node:vm');
  for (const page of ['index', 'santuario', 'treino', 'escolha']) {
    const files = [...read(`MonCards2/mundo/${page}.html`).matchAll(/src="([^"?]+)\?v=/g)].map(m => m[1]);
    assert.ok(files.length > 2, page);
    const code = files.map(file => read(join('MonCards2/mundo', file))).join('\n;\n');
    assert.doesNotThrow(() => new Script(code), page);
  }
});
