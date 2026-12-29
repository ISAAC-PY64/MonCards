// Pintura simples dos monstros em 3D (pedido do dono, 29/12/2026): junta tons parecidos em poucas cores chapadas e apaga a sombra
// miúda que vinha pintada na textura. A forma, os olhos, os ossos e o brilho (canal alfa) não mudam.
// Uso: node scripts/pintura-simples.mjs <pasta com as esculturas detalhadas> <pasta de saída> [Nome Nome…]   (precisa do Chrome)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [, , from, to, ...only] = process.argv;
const names = only.length ? only : fs.readdirSync(from).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5));
// Roda na página: suaviza sem passar das bordas (bilateral), agrupa as cores (k-means, com o claro/escuro valendo menos) e pinta de novo.
async function simplify(src, join, colors = 30) {
  const image = new Image(); image.src = src; await image.decode();
  const w = image.naturalWidth, h = image.naturalHeight, n = w * h, canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0); const data = g.getImageData(0, 0, w, h), px = data.data;
  let cur = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) cur[i * 3 + c] = px[i * 4 + c];
  const R = 4, fall = new Float32Array(3 * 256 * 256 / 64 + 2); for (let i = 0; i < fall.length; i++) fall[i] = Math.exp(-i * 64 / (2 * 34 * 34));
  for (let pass = 0; pass < 3; pass++) { const out = new Float32Array(n * 3), step = pass ? 1 : 2; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 3, r = cur[o], gg = cur[o + 1], b = cur[o + 2]; let s = 0, sr = 0, sg = 0, sb = 0; for (let j = -R; j <= R; j += 2) { const yy = y + j * step; if (yy < 0 || yy >= h) continue; for (let i = -R; i <= R; i += 2) { const xx = x + i * step; if (xx < 0 || xx >= w) continue; const q = (yy * w + xx) * 3, dr = cur[q] - r, dg = cur[q + 1] - gg, db = cur[q + 2] - b, k = fall[(dr * dr + dg * dg + db * db) >> 6]; s += k; sr += cur[q] * k; sg += cur[q + 1] * k; sb += cur[q + 2] * k; } } out[o] = sr / s; out[o + 1] = sg / s; out[o + 2] = sb / s; } cur = out; }
  // espaço de comparação: a cor vale mais que o claro/escuro, para sombra e luz caírem no mesmo grupo e os detalhes de outra cor (flores,
  // focinho) ficarem; os traços bem escuros (olhos, boca, contorno) contam em dobro, para não sumirem
  const lab = i => { const r = cur[i * 3], gg = cur[i * 3 + 1], b = cur[i * 3 + 2], y = .3 * r + .59 * gg + .11 * b; return [y * .4 - Math.max(0, 62 - y) * 1.1, (r - y) * 1.35, (b - y) * 1.05]; };
  const sample = []; for (let i = 0; i < n; i += 23) sample.push(lab(i));
  const mean = [sample[0]]; while (mean.length < colors) { let far = 0, best = 0; sample.forEach((p, i) => { let d = 1e9; for (const m of mean) d = Math.min(d, (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2 + (p[2] - m[2]) ** 2); if (d > far) { far = d; best = i; } }); mean.push(sample[best]); }
  const near = p => { let a = 0, d1 = 1e9, d2 = 1e9, b = 0; for (let k = 0; k < mean.length; k++) { const m = mean[k], d = (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2 + (p[2] - m[2]) ** 2; if (d < d1) { d2 = d1; b = a; d1 = d; a = k; } else if (d < d2) { d2 = d; b = k; } } return [a, b, d1, d2]; };
  for (let t = 0; t < 14; t++) { const sum = mean.map(() => [0, 0, 0, 0]); for (const p of sample) { const s = sum[near(p)[0]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; } sum.forEach((s, k) => { if (s[3]) mean[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; }); }
  // começa com muitos grupos e junta os vizinhos: os tons parecidos viram um só, e uma cor rara (flor, focinho) continua separada
  const size = mean.map(() => 0); for (const p of sample) size[near(p)[0]]++;
  for (;;) { let best = join, a = -1, b = -1; for (let i = 0; i < mean.length; i++) for (let j = i + 1; j < mean.length; j++) { const d = Math.hypot(mean[i][0] - mean[j][0], mean[i][1] - mean[j][1], mean[i][2] - mean[j][2]); if (d < best) { best = d; a = i; b = j; } } if (a < 0) break; const t = size[a] + size[b] || 1; mean[a] = mean[a].map((v, c) => (v * size[a] + mean[b][c] * size[b]) / t); size[a] = t; mean.splice(b, 1); size.splice(b, 1); }
  // a cor de cada grupo é a média dele, um pouco mais viva; perto da divisa, as duas se misturam, para a borda não serrilhar
  const total = mean.map(() => [0, 0, 0, 0]), who = new Array(n); for (let i = 0; i < n; i++) { const r = near(lab(i)); who[i] = r; const s = total[r[0]]; for (let c = 0; c < 3; c++) s[c] += cur[i * 3 + c]; s[3]++; }
  const paint = total.map(s => { const c = [0, 1, 2].map(k => s[k] / (s[3] || 1)), y = .3 * c[0] + .59 * c[1] + .11 * c[2]; return c.map(v => Math.max(0, Math.min(255, y * 1.03 + (v - y) * 1.14))); });
  for (let i = 0; i < n; i++) { const [a, b, d1, d2] = who[i], x = Math.sqrt(d1), z = Math.sqrt(d2), k = Math.max(0, .5 - (z - x) / 10); for (let c = 0; c < 3; c++) px[i * 4 + c] = paint[a][c] * (1 - k) + paint[b][c] * k; }
  g.putImageData(data, 0, 0); return canvas.toDataURL('image/webp', .9);
}
// distância em que dois tons viram um só: menor = mais cores
const JOIN = { Ignis: 16, Draquilo: 16, Sylvi: 16, Voltik: 18, Terrak: 13 };
const port = 9300 + process.pid % 90, home = fs.mkdtempSync(path.join(os.tmpdir(), 'pintura-'));
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--user-data-dir=${home}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
try {
  let tab; for (let i = 0; i < 60 && !tab; i++) { await new Promise(done => setTimeout(done, 250)); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === 'page'); } catch { /* ainda abrindo */ } }
  const socket = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(done => { socket.onopen = done; });
  let id = 0; const waiting = new Map(); socket.onmessage = event => { const message = JSON.parse(event.data); waiting.get(message.id)?.(message.result); };
  for (const name of names) {
    const model = JSON.parse(fs.readFileSync(path.join(from, `${name}.json`), 'utf8'));
    const answer = await new Promise(done => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(${simplify})(${JSON.stringify(model.tx)},${JOIN[name] || 21})`, awaitPromise: true, returnByValue: true } })); });
    if (!answer?.result?.value) throw new Error(`${name}: ${answer?.exceptionDetails?.exception?.description}`);
    const before = model.tx.length; model.tx = answer.result.value; fs.writeFileSync(path.join(to, `${name}.json`), JSON.stringify(model)); console.log(name, before, '→', model.tx.length);
  }
  socket.close();
} finally { chrome.kill(); }
