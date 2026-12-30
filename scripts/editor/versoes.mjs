// As versões do editor. Salvar guarda uma versão e não mexe no jogo; "usar no jogo" é outro passo.
// Cada versão guarda só o que é diferente da Original (original.json), que não pode ser apagada nem alterada.
import { copyFile, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { problemas } from './confere.mjs';

export const FILES = { ajustes: 'MonCards2/mundo/ajustes.js', monstros: 'MonCards2/data/monsters.json', jornada: 'MonCards2/data/jornada.json' };
// Uma mudança por linha: fica fácil de ver o que mudou.
const pretty = data => JSON.stringify(data, null, 1).replace(/\{[^{}]*\}/g, block => block.replace(/\s*\n\s*/g, ' ')).replace(/\[[^[\]{}]*\]/g, block => block.replace(/\s*\n\s*/g, ' '));
export const texto = {
  ajustes: data => `// Mudanças feitas no editor (npm run editor). Arquivo gerado: não edite à mão. Vazio, o jogo fica como o código desenha.\nwindow.AJUSTES = ${pretty(data)};\n`,
  monstros: data => `${JSON.stringify(data, null, 2)}\n`,
  jornada: data => `${pretty(data)}\n`
};
export const lerAjustes = code => JSON.parse(code.slice(code.indexOf('= ') + 2).trim().replace(/;$/, ''));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = value => JSON.parse(JSON.stringify(value));
const VAZIO = { jornada: {}, pessoas: {}, monstros: {} };
export const IMAGEM = /^[A-Z][A-Za-z]{2,19}-[a-z0-9]{4,16}\.(png|webp)$/;

// ---------- o que muda de uma versão para outra ----------
const daCarta = monster => ({ name: monster.name, base: monster.base, facing: monster.facing, battleScale: monster.battleScale ?? null, textos: (monster.variants || []).map(v => v.description) });
export function editavel(monstros, jornada) { return { monstros: Object.fromEntries(monstros.monsters.map(m => [m.id, daCarta(m)])), jornada: copy(jornada) }; }
function diferenca(original, agora) {
  const monstros = {}, jornada = {};
  for (const [id, m] of Object.entries(agora.monstros)) for (const k of Object.keys(m)) if (!same(m[k], original.monstros[id]?.[k])) (monstros[id] ||= {})[k] = m[k];
  for (const [part, list] of Object.entries(agora.jornada)) for (const [k, v] of Object.entries(list)) if (!same(v, original.jornada[part]?.[k])) (jornada[part] ||= {})[k] = v;
  return { monstros, jornada };
}
// Os arquivos do jogo com os textos e números da Original e, por cima, os da versão. O que não se edita (ids, artes, elementos) vem sempre do jogo.
export function juntar(game, original, version) {
  const monstros = copy(game.monstros), jornada = copy(game.jornada);
  for (const m of monstros.monsters) for (const from of [original.monstros[m.id], version?.monstros?.[m.id]]) {
    if (!from) continue;
    for (const k of ['name', 'base', 'facing']) if (from[k] !== undefined) m[k] = copy(from[k]);
    if (from.battleScale === null) delete m.battleScale; else if (from.battleScale !== undefined) m.battleScale = from.battleScale;
    from.textos?.forEach((t, i) => { if (m.variants?.[i]) m.variants[i].description = t; });
  }
  for (const from of [original.jornada, version?.jornada]) for (const [part, list] of Object.entries(from || {})) if (jornada[part]) Object.assign(jornada[part], copy(list));
  return { ajustes: copy(version?.ajustes || VAZIO), monstros, jornada };
}
export const imagensDe = ajustes => Object.entries(ajustes.monstros || {}).flatMap(([name, a]) => [a.pintura && `${name}-${a.pintura}.png`, a.pele && `${name}-${a.pele}.webp`].filter(Boolean));

// ---------- uma versão em itens: cada coisa do mundo, cada monstro, cada pessoa e cada fala pode ir para o jogo sozinha ----------
const ordenado = v => (Array.isArray(v) ? v.map(ordenado) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenado(v[k])])) : v);
const igual = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));
export function emItens(v) {
  const itens = new Map(), por = (partes, valor) => { let k = JSON.stringify(partes), n = 2; while (itens.has(k)) k = JSON.stringify([...partes, n++]); itens.set(k, valor); };
  for (const [r, region] of Object.entries(v?.ajustes?.jornada || {})) for (const [part, data] of Object.entries(region)) {
    if (part === 'mexidos') for (const [id, a] of Object.entries(data)) por(['mexido', r, id], a);
    else if (part === 'novos') for (const { id, ...item } of data) por(['novo', r, item.tipo, item.s ?? id], { id, ...item }); // o número pode se repetir entre versões; o sorteio, não
    else por(['regiao', r, part], data);
  }
  for (const [n, a] of Object.entries(v?.ajustes?.pessoas || {})) por(['pessoa', n], a);
  for (const [n, a] of Object.entries(v?.ajustes?.monstros || {})) if (!/^Criado\d+$/.test(n)) por(['visual', n], a); // os criados no editor ainda não são do jogo
  for (const [id, m] of Object.entries(v?.monstros || {})) por(['dados', id], m);
  for (const [part, list] of Object.entries(v?.jornada || {})) for (const [k, lines] of Object.entries(list)) por(['fala', part, k], lines);
  return itens;
}
function deItens(itens) {
  const v = { ajustes: copy(VAZIO), monstros: {}, jornada: {} }, usados = {};
  for (const [k, valor] of itens) {
    const [tipo, a, b] = JSON.parse(k), region = () => (v.ajustes.jornada[a] ||= { mexidos: {}, novos: [] });
    if (tipo === 'mexido') region().mexidos[b] = copy(valor);
    if (tipo === 'novo') { const vistos = usados[a] ||= new Set(), item = copy(valor); let n = 1; while (vistos.has(item.id)) item.id = `novo:${n++}`; vistos.add(item.id); region().novos.push(item); }
    if (tipo === 'regiao') region()[b] = copy(valor);
    if (tipo === 'pessoa') v.ajustes.pessoas[a] = copy(valor);
    if (tipo === 'visual') v.ajustes.monstros[a] = copy(valor);
    if (tipo === 'dados') v.monstros[a] = copy(valor);
    if (tipo === 'fala') (v.jornada[a] ||= {})[b] = copy(valor);
  }
  return v;
}
const semNumero = (k, v) => { if (!k.startsWith('["novo"')) return v; const { id, ...item } = v; return item; };
const diferentes = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter(k => !a.has(k) || !b.has(k) || !igual(semNumero(k, a.get(k)), semNumero(k, b.get(k))));

// ---------- guardar e usar ----------
export function abrirVersoes(root, { depoisDeUsar = async () => {} } = {}) {
  const home = join(root, 'scripts/editor'), folder = join(home, 'versoes'), pictures = join(home, 'imagens'), trash = join(root, 'backups/editor'), skins = join(root, 'MonCards2/mundo/peles');
  const read = async file => JSON.parse(await readFile(file, 'utf8'));
  const write = async (file, content) => { await writeFile(`${file}.novo`, content); await rename(`${file}.novo`, file); };
  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
  const has = file => readFile(file).then(() => true, () => false);
  const file = id => { if (!/^(original|v\d{1,6})$/.test(id)) throw new Error('versão inválida'); return join(folder, `${id}.json`); };
  const game = async () => ({ ajustes: lerAjustes(await readFile(join(root, FILES.ajustes), 'utf8')), monstros: await read(join(root, FILES.monstros)), jornada: await read(join(root, FILES.jornada)) });
  const inUse = async () => (await read(join(folder, 'uso.json')).catch(() => ({ noJogo: 'original' }))).noJogo;
  const names = async () => (await readdir(folder).catch(() => [])).filter(n => /^v\d+\.json$/.test(n)).map(n => n.slice(0, -5)).sort((a, b) => a.slice(1) - b.slice(1));

  async function comecar() { // na primeira vez: a Original e, se o jogo já tinha mudanças do dono, a primeira versão com elas
    await mkdir(folder, { recursive: true }); await mkdir(pictures, { recursive: true });
    if (await has(file('original'))) return;
    const now = await game(); await write(file('original'), `${pretty({ id: 'original', nome: 'Original', ...editavel(now.monstros, now.jornada) })}\n`);
    if (!same({ ...VAZIO, ...now.ajustes }, VAZIO)) { await write(file('v1'), `${pretty({ id: 'v1', nome: 'Minhas primeiras mudanças', quando: new Date().toISOString(), ajustes: now.ajustes, monstros: {}, jornada: {} })}\n`); await write(join(folder, 'uso.json'), '{ "noJogo": "v1" }\n'); }
  }
  async function listar() {
    const noJogo = await inUse(), list = [{ id: 'original', nome: 'Original', fixa: true }];
    for (const id of await names()) { const v = await read(file(id)).catch(() => null); if (v) list.push({ id, nome: v.nome, quando: v.quando, resumo: resumo(v) }); }
    return { ok: true, noJogo, versoes: list };
  }
  function resumo(v) {
    const world = Object.values(v.ajustes.jornada || {}).reduce((n, r) => n + Object.keys(r.mexidos || {}).length + (r.novos || []).length, 0), look = Object.keys(v.ajustes.monstros || {}).length, cards = Object.keys(v.monstros || {}).length, people = new Set([...Object.keys(v.ajustes.pessoas || {}), ...Object.keys(v.jornada?.people || {})]).size;
    return [world && `${world} no mundo`, look && `visual de ${look} ${look > 1 ? 'monstros' : 'monstro'}`, cards && `dados de ${cards} ${cards > 1 ? 'monstros' : 'monstro'}`, people && `${people} ${people > 1 ? 'pessoas' : 'pessoa'}`].filter(Boolean).join(', ') || 'igual à Original';
  }
  const montar = async id => { const original = await read(file('original')); return juntar(await game(), original, id === 'original' ? null : await read(file(id))); };

  async function salvar({ id, nome, dados, imagens = {} }) {
    if (id === 'original') return { ok: false, error: 'A Original não pode ser alterada. Salve como uma versão nova.' };
    const current = await read(join(root, FILES.monstros));
    for (const part of Object.keys(FILES)) { const wrong = problemas(part, dados?.[part], current); if (wrong) return { ok: false, error: wrong }; }
    const title = String(nome || '').trim().slice(0, 40); if (!title) return { ok: false, error: 'Dê um nome para a versão.' };
    for (const [name, url] of Object.entries(imagens)) {
      const match = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(url); if (!IMAGEM.test(name) || !match || !name.endsWith(match[1])) return { ok: false, error: 'Uma pintura veio com problema. Tente salvar de novo.' };
      await write(join(pictures, name), Buffer.from(match[2], 'base64'));
    }
    for (const name of imagensDe(dados.ajustes)) if (!IMAGEM.test(name) || !await has(join(pictures, name))) return { ok: false, error: `Falta a pintura de ${name.split('-')[0]}. Tente salvar de novo.` };
    const original = await read(file('original')), all = await names(), target = id || `v${Math.max(0, ...all.map(n => +n.slice(1)), ...(await readdir(trash).catch(() => [])).map(n => +(/^versao-v(\d+)-/.exec(n)?.[1] || 0))) + 1}`;
    if (id) { if (!all.includes(id)) return { ok: false, error: 'Esta versão não existe mais. Salve como uma versão nova.' }; await guardar(id); }
    await write(file(target), `${pretty({ id: target, nome: title, quando: new Date().toISOString(), ajustes: dados.ajustes, ...diferenca(original, editavel(dados.monstros, dados.jornada)) })}\n`);
    return { ...await listar(), id: target };
  }
  // Nada é perdido de vez: a versão trocada ou apagada fica em backups/editor/.
  async function guardar(id) { await mkdir(trash, { recursive: true }); await copyFile(file(id), join(trash, `versao-${id}-${stamp()}.json`)); }
  async function renomear({ id, nome }) { const title = String(nome || '').trim().slice(0, 40); if (id === 'original' || !title) return { ok: false, error: 'Este nome não vale.' }; await write(file(id), `${pretty({ ...await read(file(id)), nome: title })}\n`); return listar(); }
  async function apagar({ id }) {
    if (id === 'original') return { ok: false, error: 'A Original não pode ser apagada.' };
    if (id === await inUse()) return { ok: false, error: 'Esta versão está no jogo. Coloque outra no jogo antes de apagar.' };
    await mkdir(trash, { recursive: true }); await rename(file(id), join(trash, `versao-${id}-${stamp()}.json`)); return listar();
  }
  const daVersao = async id => emItens(id === 'original' ? null : await read(file(id)));
  const doJogo = async (now, original) => emItens({ ajustes: now.ajustes, ...diferenca(original, editavel(now.monstros, now.jornada)) });
  // O que mudaria no jogo com esta versão. "volta": o jogo tem e a versão não, então colocar é voltar ao original.
  async function itens({ id }) {
    const v = await daVersao(id), g = await doJogo(await game(), await read(file('original')));
    return { ok: true, itens: diferentes(g, v).map(k => ({ k, partes: JSON.parse(k), volta: !v.has(k), fora: !!(v.get(k) || g.get(k))?.fora })) };
  }
  // Com "itens", só eles vão para o jogo, e o resto do jogo fica como está. Sem, vai a versão inteira.
  async function usar({ id, itens: escolhidos }) {
    const now = await game(), original = await read(file('original')), v = await daVersao(id); let final = v;
    if (escolhidos !== undefined) {
      final = await doJogo(now, original); const podem = new Set(diferentes(final, v)); if (!Array.isArray(escolhidos) || !escolhidos.length || !escolhidos.every(k => podem.has(k))) return { ok: false, error: 'A lista mudou. Abra de novo e escolha outra vez.' };
      for (const k of escolhidos) if (v.has(k)) final.set(k, v.get(k)); else final.delete(k);
    }
    const next = juntar(now, original, deItens(final)), current = now.monstros;
    for (const part of Object.keys(FILES)) { const wrong = problemas(part, next[part], current); if (wrong) return { ok: false, error: wrong }; }
    const wanted = imagensDe(next.ajustes).filter(n => n.endsWith('.webp')); for (const name of wanted) if (!await has(join(pictures, name))) return { ok: false, error: `Falta a pintura de ${name.split('-')[0]}. Abra a versão, salve e tente de novo.` };
    const before = join(trash, stamp()); await mkdir(before, { recursive: true });
    if (wanted.length) await mkdir(skins, { recursive: true }); for (const name of wanted) await copyFile(join(pictures, name), join(skins, name));
    for (const [part, path] of Object.entries(FILES)) { const at = join(root, path), content = texto[part](next[part]); await copyFile(at, join(before, path.split('/').at(-1))); if (part === 'ajustes' ? content !== await readFile(at, 'utf8') : !same(next[part], await read(at))) await write(at, content); /* só o que mudou de verdade: o jeito de escrever o arquivo fica como estava */ }
    for (const name of await readdir(skins).catch(() => [])) if (!wanted.includes(name)) await rename(join(skins, name), join(before, name)); // a pintura antiga sai do site e continua guardada
    let noJogo = ''; for (const n of [id, 'original', ...await names()]) if (!noJogo && !diferentes(final, await daVersao(n)).length) noJogo = n; /* vazio: o jogo tem uma mistura, escolhida item por item */
    await write(join(folder, 'uso.json'), `{ "noJogo": "${noJogo}" }\n`); await depoisDeUsar(); return listar();
  }
  return { comecar, listar, montar, salvar, renomear, apagar, itens, usar, imagem: name => (IMAGEM.test(name) ? join(pictures, name) : null) };
}
