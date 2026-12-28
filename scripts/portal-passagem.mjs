// Pinta o interior do portal (redemoinho de luz e estrelas) da passagem entre o Santuário e a Jornada, nas cores do portal
// do dono, e grava a versão grande desse portal. Uso: node scripts/portal-passagem.mjs <portal.png> (precisa do Chrome).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'portal-'));
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--user-data-dir=${temp}`, '--remote-debugging-port=9398', 'about:blank'], { stdio: 'ignore' });
const paint = () => {
  const size = 1600, half = size / 2, reach = half * 1.45;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bell = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  const glow = (x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([at, color]) => g.addColorStop(at, color)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  c.fillStyle = '#041046'; c.fillRect(0, 0, size, size);
  glow(half, half, reach, [[0, '#2fd0ff'], [.16, '#1590f0'], [.42, '#0b49b8'], [.72, '#07257c'], [1, '#040f42']]);
  const ARMS = 7, twist = 1.55;
  const at = (theta, r) => { const a = theta + twist * Math.log(r / half + .06); return [half + r * Math.cos(a), half + r * Math.sin(a)]; };
  // Uma pincelada ao longo da espiral, fina nas pontas.
  const stroke = (theta, from, to, width, color, alpha, wave = 0, phase = 0) => {
    const steps = 46, left = [], right = [];
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, r = from + (to - from) * k, t = theta + Math.sin(k * 5 + phase) * wave;
      const w = width * Math.sin(Math.PI * Math.min(1, k * 1.02)) ** .8 * (.35 + r / half);
      const [x, y] = at(t, r), [x2, y2] = at(t, r + 2), l = Math.hypot(x2 - x, y2 - y) || 1, nx = -(y2 - y) / l, ny = (x2 - x) / l;
      left.push([x + nx * w, y + ny * w]); right.unshift([x - nx * w, y - ny * w]);
    }
    c.globalAlpha = alpha; c.fillStyle = color; c.beginPath(); [...left, ...right].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
  };
  const pick = list => list[Math.floor(rnd() * list.length)];
  // Sombras entre os braços.
  c.globalCompositeOperation = 'multiply'; c.filter = 'blur(16px)';
  for (let arm = 0; arm < ARMS; arm++) for (let i = 0; i < 9; i++) stroke((arm + .5) * 2 * Math.PI / ARMS + bell() * .22, 90 + rnd() * 160, reach * (.8 + rnd() * .3), 40 + rnd() * 34, '#1238a8', .2, .05, rnd() * 6);
  // Corpo macio dos braços, depois os fios de luz.
  c.globalCompositeOperation = 'screen'; c.filter = 'blur(20px)';
  for (let arm = 0; arm < ARMS; arm++) for (let i = 0; i < 8; i++) stroke(arm * 2 * Math.PI / ARMS + bell() * .2, 10 + rnd() * 60, reach * (.7 + rnd() * .4), 26 + rnd() * 26, pick(['#0a86d8', '#10b9c4', '#0fc9a8', '#0fb7a8', '#1a62e0']), .1, .05, rnd() * 6);
  c.filter = 'blur(3px)';
  for (let arm = 0; arm < ARMS; arm++) for (let i = 0; i < 24; i++) { const from = 8 + rnd() * 330; stroke(arm * 2 * Math.PI / ARMS + bell() * .3, from, from + 180 + rnd() * 760, 2 + rnd() * 8, pick(['#35d6ff', '#4ff0e0', '#2a9cff', '#9af4ff', '#3a6bff']), .03 + rnd() * .07, .04 + rnd() * .07, rnd() * 6); }
  c.filter = 'blur(.6px)';
  for (let arm = 0; arm < ARMS; arm++) for (let i = 0; i < 46; i++) { const from = 6 + rnd() * 560; stroke(arm * 2 * Math.PI / ARMS + bell() * .36, from, from + 90 + rnd() * 620, .5 + rnd() * 2, pick(['#e4feff', '#a8f6ff', '#6fe6ff', '#8dfbe9']), .08 + rnd() * .26, .03 + rnd() * .09, rnd() * 6); }
  // Fios dourados, como o metal do portal.
  for (let i = 0; i < 26; i++) { const from = 120 + rnd() * 520; stroke(rnd() * 7, from, from + 120 + rnd() * 320, .6 + rnd() * 1.6, '#ffd98a', .16 + rnd() * .2, .05, rnd() * 6); }
  c.filter = 'none'; c.globalAlpha = 1;
  glow(half, half, 330, [[0, 'rgba(255,255,255,1)'], [.14, 'rgba(225,253,255,.9)'], [.38, 'rgba(90,222,255,.42)'], [1, 'rgba(20,120,255,0)']]);
  // Estrelas: poeira, brilhos e algumas com raios.
  for (let i = 0; i < 620; i++) { c.globalAlpha = .25 + rnd() * .7; c.fillStyle = pick(['#fff', '#bdf3ff', '#ffe9b8']); c.beginPath(); c.arc(rnd() * size, rnd() * size, .5 + rnd() ** 3 * 2.4, 0, 7); c.fill(); }
  for (let i = 0; i < 46; i++) {
    const x = rnd() * size, y = rnd() * size, r = 8 + rnd() ** 2 * 26, warm = rnd() < .25;
    c.globalAlpha = .9; glow(x, y, r, [[0, 'rgba(255,255,255,.95)'], [.16, warm ? 'rgba(255,222,150,.6)' : 'rgba(140,238,255,.6)'], [1, 'rgba(40,140,255,0)']]);
    c.fillStyle = '#fff'; for (const [w, h] of [[r * 1.25, 1], [1, r * 1.25]]) { c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y, x, y - h); c.quadraticCurveTo(x, y, x + w, y); c.quadraticCurveTo(x, y, x, y + h); c.quadraticCurveTo(x, y, x - w, y); c.fill(); }
  }
  return canvas.toDataURL('image/webp', .84);
};
const resize = async (url, size) => { const image = new Image(); image.src = url; await image.decode(); const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(image, 0, 0, size, size); return canvas.toDataURL('image/webp', .86); };
// O redemoinho da arte do dono, recortado em círculo com a borda macia: gira por cima dela no botão (.portal-turn).
const spin = async url => {
  const image = new Image(); image.src = url; await image.decode();
  const size = 220, k = image.width / 1254, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(image, (628 - 255) * k, (690 - 255) * k, 510 * k, 510 * k, 0, 0, size, size);
  c.globalCompositeOperation = 'destination-in'; const g = c.createRadialGradient(size / 2, size / 2, size * .4, size / 2, size / 2, size / 2); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.fillRect(0, 0, size, size);
  return canvas.toDataURL('image/webp', .9);
};
try {
  let page;
  for (let i = 0; i < 80 && !page; i++) { await new Promise(done => setTimeout(done, 250)); try { page = (await (await fetch('http://127.0.0.1:9398/json')).json()).find(item => item.type === 'page'); } catch { /* abrindo */ } }
  const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise(done => { socket.onopen = done; });
  let id = 0; const wait = new Map(); socket.onmessage = event => { const data = JSON.parse(event.data); wait.get(data.id)?.(data.result); };
  const run = expression => new Promise(done => { wait.set(++id, done); socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
  const save = (name, answer) => { if (!answer?.result?.value) throw new Error(JSON.stringify(answer)); const bytes = Buffer.from(answer.result.value.split(',')[1], 'base64'); fs.writeFileSync(path.join(root, 'MonCards2/art/icones', name), bytes); console.log(name, Math.round(bytes.length / 1024), 'KB'); };
  const inside = await run(`(${paint})()`);
  save('portal-dentro.webp', inside);
  save('portal-disco.webp', await run(`(${resize})('${inside.result.value}', 640)`)); // o círculo do portal no 3D
  if (process.argv[2]) save('portal-grande.webp', await run(`(${resize})('data:image/png;base64,${fs.readFileSync(process.argv[2]).toString('base64')}', 1000)`));
  if (process.argv[2]) save('portal-giro.webp', await run(`(${spin})('data:image/png;base64,${fs.readFileSync(process.argv[2]).toString('base64')}')`));
  socket.close();
} finally { chrome.kill(); }
