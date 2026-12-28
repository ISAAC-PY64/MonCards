// Prepara as artes das conquistas, dos itens e dos símbolos do MonCards2: corta a sobra transparente, centraliza num
// quadrado e grava em WebP. Uso: node scripts/icones-jogo.mjs (precisa do Chrome). As artes do dono, em `minhas`, valem
// no lugar das outras. Fontes locais: novos-monstros/originais/icones/.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..');
const from = path.join(root, process.argv[2] || 'novos-monstros/originais/icones');
const mine = path.join(from, 'minhas/assets-fantasia');
const OWNER = { 'chama-viva': 'chama', 'mestre-do-foco': 'foco', 'semana-cheia': 'semana', 'sem-pausa': 'alvo', 'volta-por-cima': 'volta', platinado: 'platina', 'por-um-fio': 'fio', campeao: 'trofeu', 'pocao-de-vida': 'vida', 'tonico-de-forca': 'forca', 'proximo-mundo': 'proximo-mundo' };
const ELEMENTS = { fogo: 'fire', agua: 'water', natureza: 'nature', eletrico: 'electric', terra: 'earth', gelo: 'ice', normal: 'normal' };
const jobs = new Map();
const add = (dir, out, size, name = id => id, trim = true) => { if (fs.existsSync(dir)) for (const file of fs.readdirSync(dir).filter(item => item.endsWith('.png'))) { const id = name(file.slice(0, -4)); jobs.set(`${out}/${id}.webp`, { file: path.join(dir, file), size, trim }); } };
const badge = id => { const at = id.lastIndexOf('-'); return `${OWNER[id.slice(0, at)] || id.slice(0, at)}${id.slice(at)}`; };
add(`${from}/conquistas`, 'conquistas', 320); add(`${mine}/conquistas`, 'conquistas', 320, badge);
for (const dir of ['itens', 'simbolos']) add(`${from}/${dir}`, 'icones', 320, id => (id === 'portal-proximo-mundo' ? 'proximo-mundo' : id));
add(`${mine}/itens`, 'icones', 320, id => OWNER[id] || id);
add(`${from}/elementos`, 'icones', 96, id => ELEMENTS[id]);
add(`${from}/faltando`, 'icones', 400, id => id, false);

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'icones-'));
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--user-data-dir=${temp}`, '--remote-debugging-port=9397', 'about:blank'], { stdio: 'ignore' });
try {
  let page;
  for (let i = 0; i < 80 && !page; i++) { await new Promise(done => setTimeout(done, 250)); try { page = (await (await fetch('http://127.0.0.1:9397/json')).json()).find(item => item.type === 'page'); } catch { /* abrindo */ } }
  const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise(done => { socket.onopen = done; });
  let id = 0; const wait = new Map(); socket.onmessage = event => { const data = JSON.parse(event.data); wait.get(data.id)?.(data.result); };
  const run = expression => new Promise(done => { wait.set(++id, done); socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
  const work = async (url, size, trim) => {
    const image = new Image(); image.src = url; await image.decode();
    const draw = (w, h) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; return [canvas, canvas.getContext('2d')]; };
    const [, all] = draw(image.width, image.height); all.drawImage(image, 0, 0);
    const { data } = all.getImageData(0, 0, image.width, image.height);
    let [x0, y0, x1, y1] = trim ? [image.width, image.height, 0, 0] : [0, 0, image.width - 1, image.height - 1];
    if (trim) for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) if (data[(y * image.width + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1], scale = size * (trim ? .97 : 1) / Math.max(w, h);
    const [canvas, context] = draw(size, size); context.imageSmoothingQuality = 'high';
    context.drawImage(image, x0, y0, w, h, (size - w * scale) / 2, (size - h * scale) / 2, w * scale, h * scale);
    return canvas.toDataURL('image/webp', .88);
  };
  let total = 0;
  for (const [out, { file, size, trim }] of jobs) {
    const answer = await run(`(${work})('data:image/png;base64,${fs.readFileSync(file).toString('base64')}', ${size}, ${trim})`);
    if (!answer?.result?.value) throw new Error(`Falhou: ${file}`);
    const bytes = Buffer.from(answer.result.value.split(',')[1], 'base64'); total += bytes.length;
    fs.mkdirSync(path.join(root, 'MonCards2/art', path.dirname(out)), { recursive: true });
    fs.writeFileSync(path.join(root, 'MonCards2/art', out), bytes);
  }
  console.log(`${jobs.size} imagens, ${Math.round(total / 1024)} KB`);
  socket.close();
} finally { chrome.kill(); }
