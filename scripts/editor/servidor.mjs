// Editor do mundo, dos monstros e dos personagens: npm run editor (ou abrir-editor.bat).
// Só existe neste computador: atende só em localhost, a pasta scripts/ não vai para o site, e nada é publicado daqui.
// Salvar cria uma versão (versoes.mjs) e não mexe no jogo. Só "Usar no jogo" muda os arquivos dele, com cópia antes em backups/editor/.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirVersoes, texto } from './versoes.mjs';
import { abrirCriacoes } from './criacoes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const PORT = Number(process.env.PORT) || 8020;
const ORIGIN = `http://localhost:${PORT}`;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const body = request => new Promise((resolve, reject) => {
  let text = '';
  request.setEncoding('utf8');
  request.on('data', part => { text += part; if (text.length > 9e7) { reject(new Error('grande demais')); request.destroy(); } });
  request.on('end', () => resolve(text));
  request.on('error', reject);
});
const sync = () => new Promise((resolve, reject) => execFile(process.execPath, [join(root, 'scripts/sync-shared.mjs')], error => (error ? reject(error) : resolve())));

const versions = abrirVersoes(root, { depoisDeUsar: sync });
await versions.comecar();
const creations = abrirCriacoes(root);
let turn = Promise.resolve(); // um pedido de cada vez: dois salvamentos juntos não se misturam
const actions = { salvar: versions.salvar, renomear: versions.renomear, apagar: versions.apagar, itens: versions.itens, usar: versions.usar, ...creations.acoes };

// /ver/<versão>/...: o jogo com aquela versão, só para olhar. Os arquivos do jogo continuam como estão.
async function preview(id, path) {
  const part = { '/MonCards2/mundo/ajustes.js': 'ajustes', '/MonCards2/data/monsters.json': 'monstros', '/MonCards2/data/jornada.json': 'jornada' }[path];
  return part ? texto[part]((await versions.montar(id))[part]) : null;
}

// O mundo do jogo, com a parte do editor dentro.
async function worldPage() {
  const html = await readFile(join(root, 'MonCards2/mundo/index.html'), 'utf8');
  return html.replace(/<head>/, '<head><base href="/MonCards2/mundo/"><script>window.EDITOR = true;</script>').replace('</body>', '<script src="/editor/estudio.js"></script><script src="/editor/dentro.js"></script></body>');
}

createServer(async (request, response) => {
  const send = (status, type, content) => response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(content);
  try {
    // Outro site aberto no navegador não pode mandar nada para cá.
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(request.headers.host)) return send(403, 'text/plain', 'Só neste computador');
    let path = decodeURIComponent(new URL(request.url, ORIGIN).pathname);
    if (request.method === 'POST') {
      const action = actions[path.replace(/^\/editor\//, '')];
      if (!action || request.headers.origin !== `http://${request.headers.host}` || request.headers['content-type'] !== 'application/json') return send(403, 'text/plain', 'Recusado');
      const data = JSON.parse(await body(request)), done = turn.then(() => action(data)); turn = done.catch(() => {});
      return send(200, types['.json'], JSON.stringify({ ok: true, ...await done }));
    }
    if (path === '/editor/criacoes') return send(200, types['.json'], JSON.stringify(await creations.listar()));
    if (path.startsWith('/editor/andamento/')) return send(200, types['.json'], JSON.stringify(creations.andamento(path.slice(18))));
    const made = /^\/editor\/criacao\/(Criado\d+)\/([\w.-]+)$/.exec(path); if (made) { const f = await creations.arquivo(made[1], made[2]); return f ? send(200, types[extname(made[2])] || 'image/jpeg', f) : send(404, 'text/plain; charset=utf-8', 'Não encontrado'); }
    if (path === '/editor/versoes') return send(200, types['.json'], JSON.stringify(await versions.listar()));
    if (path.startsWith('/editor/versao/')) return send(200, types['.json'], JSON.stringify(await versions.montar(path.slice(15))));
    if (path.startsWith('/editor/pintura/')) return send(200, types['.png'], await readFile(versions.imagem(path.slice(16))));
    const seen = /^\/ver\/(original|v\d+)(\/.*)$/.exec(path);
    if (seen) { path = seen[2]; const content = await preview(seen[1], path); if (content !== null) return send(200, types[extname(path)], content); }
    const skin = /^\/MonCards2\/mundo\/peles\/([^/]+)$/.exec(path); if (skin && versions.imagem(skin[1])) return send(200, types['.webp'], await readFile(versions.imagem(skin[1])));
    if (path === '/' || path === '/editor') return response.writeHead(302, { location: '/editor/' }).end();
    if (path === '/editor/mundo') return send(200, types['.html'], await worldPage());
    const file = path.startsWith('/editor/') ? normalize(join(here, path === '/editor/' ? 'index.html' : path.slice(8))) : normalize(join(root, path));
    if (![here, join(root, 'MonCards'), join(root, 'MonCards2')].some(folder => file.startsWith(folder + sep))) return send(404, 'text/plain; charset=utf-8', 'Não encontrado');
    return send(200, types[extname(file)] || 'application/octet-stream', await readFile(file));
  } catch (error) {
    if (request.method === 'POST') { if (!error.amigavel) console.error(error); return send(200, types['.json'], JSON.stringify({ ok: false, error: error.amigavel ? error.message : 'Não deu certo. Nada foi perdido na tela: tente de novo.' })); }
    return send(404, 'text/plain; charset=utf-8', 'Não encontrado');
  }
}).on('error', error => {
  if (error.code !== 'EADDRINUSE') throw error;
  // Já está aberto em outra janela: só mostra no navegador.
  console.log(`O editor já está aberto: ${ORIGIN}`);
  if (process.argv.includes('--abrir')) execFile('cmd', ['/c', 'start', '', ORIGIN], () => process.exit(0));
  else process.exit(0);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Editor em ${ORIGIN}\nDeixe esta janela aberta enquanto edita. Para fechar o editor, feche a janela.`);
  if (process.argv.includes('--abrir')) execFile('cmd', ['/c', 'start', '', ORIGIN]);
});
