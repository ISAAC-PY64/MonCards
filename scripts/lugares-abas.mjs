// Cenários, chãos e ícones das abas (visual "Manhã"), fotografados no próprio mundo em 3D do jogo.
// Uso: com o servidor local aberto (npm run mc2) e o Chrome instalado, rode "node scripts/lugares-abas.mjs cidade" e "node scripts/lugares-abas.mjs santuario".
// Grava em MonCards2/art/lugares/. Trocou a arte: aumente o ?v= dela em css/manha.css e js/app.js.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const part = process.argv[2] === 'santuario' ? 'santuario' : 'cidade';
const out = new URL('../MonCards2/art/lugares/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
const port = part === 'cidade' ? 9561 : 9562;
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', `--user-data-dir=${path.join(os.tmpdir(), `lugares-${part}`)}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const limit = setTimeout(() => { console.error('Demorou demais.'); chrome.kill(); process.exit(1); }, 58000);

// Tudo o que roda dentro da página do mundo.
const HELPERS = `
window.foto = (A, B, fov, W, H) => { ligado = false; heroi.visible = false; camera.clearViewOffset(); camera.aspect = W / H; camera.fov = fov; camera.position.copy(A); camera.lookAt(B); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  if (typeof verHeroi !== 'undefined') verHeroi.value.set(0, 0, -1000, 0); if (typeof seguirSol !== 'undefined') seguirSol(B.x, 0, B.z); sol.target.updateMatrixWorld(); Rz.setPixelRatio(1); Rz.setSize(W, H, false); Rz.shadowMap.needsUpdate = true; Rz.render(cena, camera); return Rz.domElement.toDataURL('image/webp', .86); };
window.lugar = (u, d, h) => { const q = lado(u, d); return V3(q.x, H(q.x, q.z) + h, q.z); };
window.icone = f => { const px = 192, g = new THREE.Scene(), l = new Lote(); f(l.em(null)); l.fechar(g, contMundo); const c = luzCeu.clone(), s = sol.clone(), al = new THREE.Object3D(); s.castShadow = false; s.position.copy(SOLDIR).multiplyScalar(50); s.target = al; g.add(c, s, al); g.updateMatrixWorld(true);
  const b = new THREE.Box3(); g.traverse(o => { if (o.isMesh) b.expandByObject(o); }); const ce = b.getCenter(V3()), t = b.getSize(V3()), R = Math.max(t.x, t.y) / 2 * 1.26, cam = new THREE.PerspectiveCamera(10, 1, .1, 200); cam.position.set(ce.x + 5, ce.y + 9, ce.z + 40); cam.lookAt(ce); cam.fov = 2 * Math.atan(R / 41) * 180 / Math.PI; cam.updateProjectionMatrix(); verHeroi.value.set(0, 0, -1000, 0);
  const alvo = new THREE.WebGLRenderTarget(px, px, { samples: 4, colorSpace: THREE.SRGBColorSpace }), cor0 = Rz.getClearColor(new THREE.Color()), al0 = Rz.getClearAlpha(); Rz.setClearColor(0, 0); Rz.setRenderTarget(alvo); Rz.clear(); Rz.render(g, cam); const d = new Uint8Array(px * px * 4); Rz.readRenderTargetPixels(alvo, 0, 0, px, px, d); Rz.setRenderTarget(null); Rz.setClearColor(cor0, al0); alvo.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const x = cv.getContext('2d'), im = x.createImageData(px, px); for (let j = 0; j < px; j++) im.data.set(d.subarray((px - 1 - j) * px * 4, (px - j) * px * 4), j * px * 4); x.putImageData(im, 0, 0); return cv.toDataURL('image/webp', .9); };
window.chao = (t, cor, luz = 0) => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.drawImage(t.image, 0, 0, 512, 512); x.globalCompositeOperation = 'multiply'; x.fillStyle = cor; x.fillRect(0, 0, 512, 512); x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(255,246,226,' + luz + ')'; x.fillRect(0, 0, 512, 512); return c.toDataURL('image/webp', .86); };`;

const SHOTS = {
  cidade: {
    feira: `foto(lugar(192.4, -8, 4.6), lugar(192.4, 7, 2.9), 40, 1600, 880)`,
    praca: `foto(lugar(192, 12, 7.5), lugar(192, -14, 4.6), 44, 1600, 880)`,
    'chao-madeira': `chao(TX.tabua, '#f0b878', .12)`,
    'chao-pedra': `chao(TX.calcada, '#fff6e4', .35)`,
    'aba-loja': `icone(p => { for (const x of [-1.4, 1.4]) for (const z of [-.8, .8]) p(M.tabua, cil(.1, .12, z > 0 ? 2.3 : 2.7, 8), x, z > 0 ? 1.15 : 1.35, z, '#7a4a2b'); for (let i = 0; i < 6; i++) p(M.liso, caixa(.56, .16, 2.5), -1.4 + i * .56, 2.75, .2, i % 2 ? '#fff6e6' : '#d9433c', [.42, 0, 0]); p(M.liso, caixa(3.1, 1.05, 1.2), 0, .55, .2, '#c07a3e'); p(M.liso, caixa(3.3, .16, 1.5), 0, 1.12, .2, '#e0a05c'); for (let i = 0; i < 5; i++) p(M.liso, bola(.27, 12), -1.1 + i * .55, 1.42, .5, ['#e8402f', '#f2a53a', '#7dbb3e'][i % 3]); })`,
    'aba-focar': `icone(p => { const r = [Math.PI / 2, 0, 0]; p(M.liso, cil(1.5, 1.5, .5, 32), 0, 0, 0, '#f2b53a', r); p(M.liso, cil(1.2, 1.2, .54, 32), 0, 0, .02, '#fff6e6', r); for (let i = 0; i < 4; i++) p(M.liso, caixa(i % 2 ? .3 : .12, i % 2 ? .12 : .3, .06), Math.sin(i * Math.PI / 2) * .95, Math.cos(i * Math.PI / 2) * .95, .3, '#7a4a2b'); p(M.liso, caixa(.17, .85, .1), 0, .36, .34, '#123f78'); p(M.liso, caixa(.62, .17, .1), .27, 0, .34, '#123f78'); p(M.liso, bola(.16, 12), 0, 0, .36, '#d9433c'); p(M.liso, cil(.2, .2, .42, 12), 0, 1.72, 0, '#c98a22'); p(M.liso, caixa(.7, .24, .4), 0, 1.98, 0, '#f2b53a'); })`,
    'aba-jornada': `icone(p => { p(M.liso, cil(.15, .18, 3.4, 10), 0, 1.7, 0, '#7a4a2b'); const seta = (y, s, cor) => { p(M.liso, caixa(1.9, .72, .24), s * .15, y, .2, cor); p(M.liso, new THREE.CylinderGeometry(.52, .52, .24, 3), s * 1.15, y, .2, cor, [Math.PI / 2, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]); }; seta(2.75, 1, '#e0a05c'); seta(1.75, -1, '#c98246'); p(M.liso, bola(.5, 10), -.45, .15, .1, '#7dbb3e'); p(M.liso, bola(.42, 10), .45, .12, .15, '#6aa832'); })`
  },
  santuario: {
    santuario: `foto(V3(4, 6.5, 21), V3(2.6, 3.4, 0), 40, 1600, 880)`,
    'chao-grama': `(() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#a4cf5c'; x.fillRect(0, 0, 512, 512); const m = (a, b, r, s) => { for (const [i, j] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { x.beginPath(); x.ellipse(a + i, b + j, r, r * s, 0, 0, 7); x.fill(); } }; x.fillStyle = '#abd564'; m(120, 110, 120, .5); m(400, 330, 140, .45); m(150, 440, 90, .5); x.strokeStyle = '#86b843'; x.lineWidth = 5; x.lineCap = 'round'; for (const [a, b] of [[70, 200], [250, 70], [420, 160], [300, 270], [110, 350], [460, 430], [250, 470]]) for (const k of [-1, 0, 1]) { x.beginPath(); x.moveTo(a + k * 6, b); x.quadraticCurveTo(a + k * 8, b - 10, a + k * 15, b - (k ? 14 : 20)); x.stroke(); } return c.toDataURL('image/webp', .86); })()`
  }
};

try {
  let page;
  for (let i = 0; i < 60 && !page; i++) { await sleep(250); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === 'page'); } catch { /* o Chrome ainda está abrindo */ } }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(resolve => { socket.onopen = resolve; });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = event => { const message = JSON.parse(event.data); waiting.get(message.id)?.(message.result || message); };
  const send = (method, params = {}) => new Promise(resolve => { waiting.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
  const run = async code => { const answer = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description); return answer.result?.value; };
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 880, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://localhost:8010/MonCards2/mundo/${part === 'cidade' ? 'index.html?h=Ela' : 'santuario.html'}` });
  for (let i = 0; i < 60; i++) { await sleep(300); if (await run('Boolean(window.MUNDO_ABERTO)').catch(() => false)) break; }
  if (part === 'cidade') await run(`(async () => { mundoApi.espaco(0, 0); const t = {}; for (let i = 0; i < 34; i++) t[i] = 'story'; await mundoApi.definir({ atual: 7, feitas: [], abertas: [], tipos: t, nomes: {}, falas: {}, guardas: {}, companheiro: null, heroi: 'Ela' }); mundoApi.ligar(); })()`);
  else await run(`document.getElementById('marcas').style.display = 'none'; (async () => { await mundoApi.espaco(0, 0); await mundoApi.definir({ heroi: 'Ele', lands: [], items: [], bichos: [], textos: { titulo: '', sair: '', portal: '' }, comodo: null }); mundoApi.arrumar(true); })()`);
  await sleep(4500);
  await run(HELPERS);
  if (part === 'cidade') await run('for (const id in marcos) marcos[id].placa.visible = false; 1');
  for (const [name, code] of Object.entries(SHOTS[part])) {
    const url = await run(code);
    fs.writeFileSync(new URL(`${name}.webp`, out), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, Math.round(url.length * .75 / 1024), 'KB');
  }
  socket.close();
} finally { clearTimeout(limit); chrome.kill(); }
