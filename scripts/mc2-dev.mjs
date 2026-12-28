// Servidor local do MonCards2 em desenvolvimento: npm run mc2
// Atende só neste computador e recarrega a página quando um arquivo de MonCards2/ muda.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { statSync, watch } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8010;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const pages = new Set();
let timer;
// Só vale o que foi salvo de verdade: ao sincronizar, o OneDrive mexe nos arquivos sem mudar o conteúdo, e a página recarregava à toa.
let latest = Date.now();
watch(join(root, 'MonCards2'), { recursive: true }, (event, name) => {
  let saved = 0;
  try { const info = statSync(join(root, 'MonCards2', String(name))); if (info.isFile()) saved = info.mtimeMs; } catch { /* apagado ou trocado: o arquivo novo avisa */ }
  if (saved <= latest) return;
  latest = saved;
  clearTimeout(timer);
  timer = setTimeout(() => { for (const page of pages) page.write('data: mudou\n\n'); }, 700);
});

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  if (path === '/') return response.writeHead(302, { location: '/MonCards2/index.html' }).end();
  if (path === '/mc2-recarregar') {
    response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    response.write('\n');
    pages.add(response);
    return request.on('close', () => pages.delete(response));
  }
  const file = normalize(join(root, path));
  const allowed = ['MonCards', 'MonCards2'].some(folder => file.startsWith(join(root, folder) + sep));
  try {
    if (!allowed) throw new Error('fora das pastas do site');
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch {
    response.writeHead(404).end('Não encontrado');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`MonCards2 em http://localhost:${PORT}/`));
