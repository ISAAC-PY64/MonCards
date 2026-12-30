// Editor do mundo, dos monstros e dos personagens: npm run editor (ou abrir-editor.bat).
// Só existe neste computador: atende só em localhost, a pasta scripts/ não vai para o site, e nada é publicado daqui.
// Ao salvar, guarda antes uma cópia dos arquivos em backups/editor/.
import { createServer } from 'node:http';
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { problemas } from './confere.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const PORT = Number(process.env.PORT) || 8020;
const ORIGIN = `http://localhost:${PORT}`;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const FILES = { ajustes: 'MonCards2/mundo/ajustes.js', monstros: 'MonCards2/data/monsters.json', jornada: 'MonCards2/data/jornada.json' };
const write = {
  ajustes: data => `// Mudanças feitas no editor (npm run editor). Arquivo gerado: não edite à mão. Vazio, o jogo fica como o código desenha.\nwindow.AJUSTES = ${pretty(data)};\n`,
  monstros: data => `${JSON.stringify(data, null, 2)}\n`,
  jornada: data => `${pretty(data)}\n`
};
// Uma mudança por linha: fica fácil de ver o que mudou.
const pretty = data => JSON.stringify(data, null, 1).replace(/\{[^{}]*\}/g, block => block.replace(/\s*\n\s*/g, ' ')).replace(/\[[^[\]{}]*\]/g, block => block.replace(/\s*\n\s*/g, ' '));

const body = request => new Promise((resolve, reject) => {
  let text = '';
  request.setEncoding('utf8');
  request.on('data', part => { text += part; if (text.length > 8e6) { reject(new Error('grande demais')); request.destroy(); } });
  request.on('end', () => resolve(text));
  request.on('error', reject);
});
const sync = () => new Promise((resolve, reject) => execFile(process.execPath, [join(root, 'scripts/sync-shared.mjs')], error => (error ? reject(error) : resolve())));

async function save(request) {
  const changes = JSON.parse(await body(request));
  const names = Object.keys(changes).filter(name => FILES[name]);
  const current = JSON.parse(await readFile(join(root, FILES.monstros), 'utf8'));
  for (const name of names) {
    const wrong = problemas(name, changes[name], current);
    if (wrong) return { ok: false, error: wrong };
  }
  if (!names.length) return { ok: true };
  const folder = join(root, 'backups/editor', new Date().toISOString().replace(/[:.]/g, '-'));
  await mkdir(folder, { recursive: true });
  for (const name of names) {
    const file = join(root, FILES[name]);
    await copyFile(file, join(folder, FILES[name].split('/').at(-1)));
    await writeFile(`${file}.novo`, write[name](changes[name]));
    await rename(`${file}.novo`, file);
  }
  if (names.includes('monstros')) await sync();
  return { ok: true };
}

// O mundo do jogo, com a parte do editor dentro.
async function worldPage() {
  const html = await readFile(join(root, 'MonCards2/mundo/index.html'), 'utf8');
  return html.replace(/<head>/, '<head><base href="/MonCards2/mundo/"><script>window.EDITOR = true;</script>').replace('</body>', '<script src="/editor/dentro.js"></script></body>');
}

createServer(async (request, response) => {
  const send = (status, type, content) => response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(content);
  try {
    // Outro site aberto no navegador não pode mandar nada para cá.
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(request.headers.host)) return send(403, 'text/plain', 'Só neste computador');
    const path = decodeURIComponent(new URL(request.url, ORIGIN).pathname);
    if (request.method === 'POST') {
      if (path !== '/editor/salvar' || request.headers.origin !== `http://${request.headers.host}` || request.headers['content-type'] !== 'application/json') return send(403, 'text/plain', 'Recusado');
      return send(200, types['.json'], JSON.stringify(await save(request)));
    }
    if (path === '/' || path === '/editor') return response.writeHead(302, { location: '/editor/' }).end();
    if (path === '/editor/mundo') return send(200, types['.html'], await worldPage());
    const file = path.startsWith('/editor/') ? normalize(join(here, path === '/editor/' ? 'index.html' : path.slice(8))) : normalize(join(root, path));
    if (![here, join(root, 'MonCards'), join(root, 'MonCards2')].some(folder => file.startsWith(folder + sep))) return send(404, 'text/plain; charset=utf-8', 'Não encontrado');
    return send(200, types[extname(file)] || 'application/octet-stream', await readFile(file));
  } catch (error) {
    if (request.method === 'POST') { console.error(error); return send(200, types['.json'], JSON.stringify({ ok: false, error: 'Não foi possível salvar. Nada foi perdido na tela: tente de novo.' })); }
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
